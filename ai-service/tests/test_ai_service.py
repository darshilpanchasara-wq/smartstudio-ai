import io
import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.services.vector_index import vector_index_manager

client = TestClient(app)


def _make_portrait_bytes(seed_shift: int = 0, blurry: bool = False) -> bytes:
    """Create a deterministic high-contrast synthetic portrait image for testing."""
    img = np.full((320, 320, 3), 210, dtype=np.uint8)
    # Draw head oval
    cx, cy = 160 + seed_shift, 150
    cv2.ellipse(img, (cx, cy), (70, 90), 0, 0, 360, (175, 195, 225), -1)
    # Eyes
    cv2.circle(img, (cx - 25, cy - 20), 10, (35, 35, 35), -1)
    cv2.circle(img, (cx + 25, cy - 20), 10, (35, 35, 35), -1)
    cv2.circle(img, (cx - 25, cy - 20), 3, (255, 255, 255), -1)
    cv2.circle(img, (cx + 25, cy - 20), 3, (255, 255, 255), -1)
    # Eyebrows & nose & mouth
    cv2.line(img, (cx - 38, cy - 38), (cx - 12, cy - 36), (40, 30, 30), 4)
    cv2.line(img, (cx + 12, cy - 36), (cx + 38, cy - 38), (40, 30, 30), 4)
    cv2.line(img, (cx, cy - 10), (cx, cy + 18), (120, 120, 140), 3)
    cv2.ellipse(img, (cx, cy + 40), (24, 10), 0, 0, 180, (90, 60, 80), 4)

    if blurry:
        img = cv2.GaussianBlur(img, (35, 35), 15)

    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["modelVersion"]


def test_detect_quality_and_match_flow():
    event_id = "test_evt_001"
    vector_index_manager.delete_event_index(event_id)

    sharp_bytes = _make_portrait_bytes(seed_shift=0, blurry=False)
    blurry_bytes = _make_portrait_bytes(seed_shift=0, blurry=True)

    # 1. Detect on sharp image
    res = client.post(
        "/detect",
        data={"eventId": event_id, "photoId": "photo_1"},
        files={"file": ("photo1.jpg", io.BytesIO(sharp_bytes), "image/jpeg")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["width"] == 320
    assert data["height"] == 320
    assert data["phash"]
    assert data["isBlurry"] is False

    # 2. Quality check on blurry image
    q_res = client.post(
        "/quality",
        files={"file": ("blurry.jpg", io.BytesIO(blurry_bytes), "image/jpeg")},
    )
    assert q_res.status_code == 200
    assert q_res.json()["isBlurry"] is True

    # 3. Reindex explicit embedding and verify /match + /cluster
    rng = np.random.default_rng(42)
    emb_person_a = rng.normal(size=512).astype(np.float32)
    emb_person_a /= np.linalg.norm(emb_person_a)

    reindex_res = client.post(
        "/reindex",
        json={
            "eventId": event_id,
            "faces": [
                {"faceId": "f1", "photoId": "p_match_1", "embedding": emb_person_a.tolist()},
                {"faceId": "f2", "photoId": "p_match_2", "embedding": emb_person_a.tolist()},
            ],
        },
    )
    assert reindex_res.status_code == 200
    assert reindex_res.json()["indexedFaces"] == 2

    # 4. Cluster faces
    cluster_res = client.post(
        "/cluster",
        json={
            "eventId": event_id,
            "faces": [
                {"faceId": "f1", "photoId": "p_match_1", "embedding": emb_person_a.tolist(), "quality": 0.9},
                {"faceId": "f2", "photoId": "p_match_2", "embedding": emb_person_a.tolist(), "quality": 0.8},
            ],
        },
    )
    assert cluster_res.status_code == 200
    clusters = cluster_res.json()["clusters"]
    assert len(clusters) == 1
    assert clusters[0]["representativeFaceId"] == "f1"

    # 5. Match with selfie
    match_res = client.post(
        "/match",
        data={"eventId": event_id, "threshold": "0.10"},
        files=[("files", ("selfie.jpg", io.BytesIO(sharp_bytes), "image/jpeg"))],
    )
    assert match_res.status_code == 200
    assert "results" in match_res.json()

    # 6. Duplicate detection
    dup_res = client.post(
        "/quality/duplicates",
        json={
            "items": [
                {"photoId": "p1", "phash": data["phash"], "blurScore": 120.0, "exposureScore": 0.9, "faceCount": 1, "eyesOpen": True},
                {"photoId": "p2", "phash": data["phash"], "blurScore": 30.0, "exposureScore": 0.5, "faceCount": 1, "eyesOpen": False},
            ],
            "maxHammingDistance": 8,
        },
    )
    assert dup_res.status_code == 200
    dup_body = dup_res.json()
    assert len(dup_body["groups"]) == 1
    assert dup_body["groups"][0]["bestPhotoId"] == "p1"
    assert dup_body["duplicatePhotoIds"] == ["p2"]

    vector_index_manager.delete_event_index(event_id)
