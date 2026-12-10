import io
from typing import Tuple, Dict, Any
import cv2
import numpy as np
from PIL import Image
import imagehash


def compute_phash(image_bytes: bytes) -> str:
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    return str(imagehash.phash(img))


def hamming_distance(hash_a: str, hash_b: str) -> int:
    try:
        return imagehash.hex_to_hash(hash_a) - imagehash.hex_to_hash(hash_b)
    except Exception:
        return 64


def compute_blur_score(bgr: np.ndarray) -> Tuple[float, bool]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    # Normalized 0..100 score; < 45 Laplacian variance is considered blurry
    is_blurry = variance < 45.0
    return round(variance, 2), is_blurry


def compute_exposure_and_enhancement(bgr: np.ndarray) -> Tuple[float, str, Dict[str, Any]]:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    v = hsv[:, :, 2].astype(np.float32) / 255.0
    mean_v = float(np.mean(v))
    std_v = float(np.std(v))

    dark_ratio = float(np.mean(v < 0.12))
    bright_ratio = float(np.mean(v > 0.92))

    if mean_v < 0.25 or dark_ratio > 0.55:
        status = "underexposed"
        brightness_delta = round(min(0.28, 0.48 - mean_v), 2)
        contrast_mult = 1.15 if std_v < 0.2 else 1.05
        enhancement = {
            "needed": True,
            "brightnessDelta": brightness_delta,
            "contrastMultiplier": contrast_mult,
            "reason": "Low-light frame; lifting shadows improves face clarity.",
        }
    elif mean_v > 0.82 or bright_ratio > 0.45:
        status = "overexposed"
        brightness_delta = round(max(-0.25, 0.55 - mean_v), 2)
        contrast_mult = 1.1
        enhancement = {
            "needed": True,
            "brightnessDelta": brightness_delta,
            "contrastMultiplier": contrast_mult,
            "reason": "Highlights are bright; slight exposure reduction preserves detail.",
        }
    elif std_v < 0.14:
        status = "balanced"
        enhancement = {
            "needed": True,
            "brightnessDelta": 0.02,
            "contrastMultiplier": 1.18,
            "reason": "Flat contrast; mild contrast boost adds editorial depth.",
        }
    else:
        status = "balanced"
        enhancement = {
            "needed": False,
            "brightnessDelta": 0.0,
            "contrastMultiplier": 1.0,
            "reason": "Balanced exposure and dynamic range.",
        }

    # Score closer to 1.0 means ideal exposure (~0.5 mean luminance & good contrast)
    exposure_score = max(0.0, min(1.0, 1.0 - abs(mean_v - 0.52) * 1.4))
    return round(exposure_score, 3), status, enhancement


def compute_best_shot_score(blur_score: float, exposure_score: float, face_count: int, eyes_open: bool) -> float:
    blur_norm = min(1.0, blur_score / 250.0)
    eye_bonus = 0.25 if eyes_open else -0.25
    face_bonus = min(0.15, face_count * 0.05)
    return round(blur_norm * 0.45 + exposure_score * 0.30 + eye_bonus + face_bonus, 4)
