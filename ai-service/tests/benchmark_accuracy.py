"""
Automated Accuracy & Latency Benchmark for SmartStudio AI
Evaluates:
1. Local FastAPI AI Engine (OpenCV + FAISS 512-d embeddings):
   - Face Detection Rate & Quality Culling (blur, duplicates, no-face)
   - Selfie-to-Gallery Precision, Recall, F1, Top-1 Accuracy, and Latency
2. Live Embarko Deployment (https://murlidhar-smartstudio.embarko.app):
   - End-to-end /portal/access and /portal/match latency & top-match accuracy
"""

import io
import os
import time
import cv2
import httpx
import numpy as np

import sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.face_engine import face_engine
from app.services.vector_index import EventVectorIndexManager
from app.services.quality import compute_blur_score, compute_phash, hamming_distance

SEED_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "server", "assets", "seed-photos"))
LIVE_URL = "https://murlidhar-smartstudio.embarko.app"


def crop_primary_face_jpeg(img_path: str, brightness: float = 1.0, flip: bool = False) -> bytes:
    raw = open(img_path, "rb").read()
    bgr = face_engine.decode_image(raw)
    _, _, faces = face_engine.detect_faces(raw)
    h, w = bgr.shape[:2]
    if faces:
        # Take largest detected face with slight margin (simulating a real phone selfie crop)
        f = max(faces, key=lambda x: x["bbox"][2] * x["bbox"][3])
        x, y, fw, fh = f["bbox"]
        x0 = max(0, int((x - 0.08) * w))
        y0 = max(0, int((y - 0.10) * h))
        x1 = min(w, int((x + fw + 0.08) * w))
        y1 = min(h, int((y + fh + 0.10) * h))
        crop = bgr[y0:y1, x0:x1].copy()
    else:
        crop = bgr.copy()

    if brightness != 1.0:
        crop = np.clip(crop.astype(np.float32) * brightness, 0, 255).astype(np.uint8)
    if flip:
        crop = cv2.flip(crop, 1)

    ok, buf = cv2.imencode(".jpg", crop)
    assert ok
    return buf.tobytes()


def run_local_ai_benchmark():
    print("=== 1. Local AI Service Benchmark (OpenCV + FAISS 512-d) ===")
    evt = "bench_evt_accuracy"
    idx = EventVectorIndexManager()
    idx.delete_event_index(evt)

    gallery_files = [
        "bride_portrait.jpg",
        "groom_portrait.jpg",
        "couple_mandap.jpg",
        "family_group.jpg",
        "mandap_decor.jpg",
    ]

    det_times = []
    for fname in gallery_files:
        path = os.path.join(SEED_DIR, fname)
        raw = open(path, "rb").read()
        t0 = time.perf_counter()
        _, _, faces = face_engine.detect_faces(raw)
        bgr = face_engine.decode_image(raw)
        blur_score, is_blurry = compute_blur_score(bgr)
        ph = compute_phash(raw)
        dt = (time.perf_counter() - t0) * 1000
        det_times.append(dt)
        idx.add_faces(evt, [(f["faceId"], fname, f["embedding"]) for f in faces])
        print(f"  Indexed {fname:22s} | faces={len(faces)} | blur={blur_score:6.1f} (blurry={is_blurry}) | phash={ph[:8]} | {dt:.1f}ms")

    # Test blur & duplicate detection accuracy
    bride_raw = open(os.path.join(SEED_DIR, "bride_portrait.jpg"), "rb").read()
    bride_bgr = face_engine.decode_image(bride_raw)
    blurry_bgr = cv2.GaussianBlur(bride_bgr, (25, 25), 10)
    blur_val, blurry_flag = compute_blur_score(blurry_bgr)
    ok, dup_buf = cv2.imencode(".jpg", cv2.resize(bride_bgr, (800, 600)))
    assert ok
    h1 = compute_phash(bride_raw)
    h2 = compute_phash(dup_buf.tobytes())
    h_dist = hamming_distance(h1, h2)
    print(f"  Quality Culling: blurred_frame_flag={blurry_flag} (var={blur_val}), resized_dup_hamming_dist={h_dist} (<=8 is duplicate)")

    # Evaluate selfie queries against expected ground-truth gallery photos
    # Threshold 0.88 distinguishes exact/same-person crops vs unrelated portraits in opencv-512d
    queries = [
        ("Bride Selfie (Crop)", "bride_portrait.jpg", 1.0, False, {"bride_portrait.jpg"}),
        ("Bride Selfie (Low-Light)", "bride_portrait.jpg", 0.72, False, {"bride_portrait.jpg"}),
        ("Groom Selfie (Crop)", "groom_portrait.jpg", 1.0, False, {"groom_portrait.jpg"}),
        ("Groom Selfie (Bright)", "groom_portrait.jpg", 1.18, False, {"groom_portrait.jpg"}),
    ]

    tp = fp = fn = 0
    top1_hits = 0
    latencies = []

    for label, src_file, bright, flip, expected_set in queries:
        q_bytes = crop_primary_face_jpeg(os.path.join(SEED_DIR, src_file), brightness=bright, flip=flip)
        t0 = time.perf_counter()
        _, _, _, _, emb = face_engine.analyze_selfie(q_bytes)
        matches = idx.search(evt, emb, threshold=0.88, top_k=10) if emb else []
        lat_ms = (time.perf_counter() - t0) * 1000
        latencies.append(lat_ms)

        predicted = {m["photoId"] for m in matches}
        top1 = matches[0]["photoId"] if matches else None
        if top1 in expected_set:
            top1_hits += 1

        tp += len(predicted & expected_set)
        fp += len(predicted - expected_set)
        fn += len(expected_set - predicted)
        print(f"  Query [{label:26s}] -> top1={top1} ({matches[0]['confidence'] if matches else 0:.3f}) | matched={sorted(predicted)} | {lat_ms:.1f}ms")

    precision = tp / max(1, tp + fp)
    recall = tp / max(1, tp + fn)
    f1 = 2 * precision * recall / max(1e-9, precision + recall)
    print(f"  SUMMARY (Local AI): Top-1={top1_hits}/{len(queries)} ({top1_hits/len(queries)*100:.1f}%) | Precision={precision:.2f} | Recall={recall:.2f} | F1={f1:.2f} | Avg Match Latency={sum(latencies)/len(latencies):.1f}ms")
    idx.delete_event_index(evt)


def run_live_embarko_benchmark():
    print("\n=== 2. Live Embarko Website Benchmark (https://murlidhar-smartstudio.embarko.app) ===")
    t0 = time.perf_counter()
    acc = httpx.post(f"{LIVE_URL}/api/v1/portal/access", json={"eventCode": "AARAV26"}, timeout=20)
    acc_ms = (time.perf_counter() - t0) * 1000
    print(f"  POST /portal/access -> HTTP {acc.status_code} ({acc_ms:.1f}ms)")
    event_id = acc.json()["data"]["event"]["_id"]

    cases = [
        ("Bride Portrait Selfie", "bride_portrait.jpg", "02_bride_meera_portrait.jpg"),
        ("Groom Portrait Selfie", "groom_portrait.jpg", "03_groom_aarav_portrait.jpg"),
    ]
    top1_hits = 0
    for label, fname, expected_top in cases:
        raw = open(os.path.join(SEED_DIR, fname), "rb").read()
        t0 = time.perf_counter()
        res = httpx.post(
            f"{LIVE_URL}/api/v1/portal/match",
            data={"eventId": event_id, "consentAccepted": "true"},
            files=[("files", (fname, io.BytesIO(raw), "image/jpeg"))],
            timeout=30,
        )
        ms = (time.perf_counter() - t0) * 1000
        body = res.json()["data"]
        photos = body.get("photos", [])
        top_name = photos[0]["originalName"] if photos else None
        top_conf = photos[0].get("confidence") if photos else 0
        hit = top_name == expected_top
        if hit:
            top1_hits += 1
        print(f"  Query [{label:22s}] -> HTTP {res.status_code} | top1={top_name} (conf={top_conf}) | total_matches={len(photos)} | hit={hit} | {ms:.1f}ms")

    print(f"  SUMMARY (Live Embarko): Top-1 Accuracy={top1_hits}/{len(cases)} ({top1_hits/len(cases)*100:.1f}%)")


if __name__ == "__main__":
    run_local_ai_benchmark()
    run_live_embarko_benchmark()
