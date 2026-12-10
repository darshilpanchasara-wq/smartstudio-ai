from typing import List
import cv2
import numpy as np


def classify_moment_tags(bgr: np.ndarray, face_count: int) -> List[str]:
    """Lightweight visual moment classifier (portrait, group, stage, dance, decor, food, outdoor)."""
    tags: List[str] = []

    if face_count == 1:
        tags.append("portrait")
    elif face_count >= 3:
        tags.append("group")
    elif face_count == 0:
        tags.append("candid-scene")

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    mean_s = float(np.mean(hsv[:, :, 1])) / 255.0
    mean_v = float(np.mean(hsv[:, :, 2])) / 255.0
    mean_h = float(np.mean(hsv[:, :, 0]))

    # High saturation + darker moody lighting often indicates stage / dance reception
    if mean_s > 0.42 and mean_v < 0.45:
        tags.append("stage")
        if face_count >= 2:
            tags.append("dance")

    # Warm golden hues with low face count often indicate decor or food spreads
    if 10 <= mean_h <= 32 and mean_s > 0.32 and face_count == 0:
        tags.append("decor")
        tags.append("food")

    # Bright natural upper-frame luminance suggests outdoor ceremony
    top_third_v = float(np.mean(hsv[: max(1, hsv.shape[0] // 3), :, 2])) / 255.0
    if top_third_v > 0.65 and mean_v > 0.55:
        tags.append("outdoor")

    return list(dict.fromkeys(tags)) or ["ceremony"]
