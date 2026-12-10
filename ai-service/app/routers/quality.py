from typing import List, Set
from fastapi import APIRouter, File, UploadFile, HTTPException
from app.schemas.ai_schemas import DuplicateCheckRequest, DuplicateCheckResponse, DuplicateGroup
from app.services.face_engine import face_engine
from app.services.quality import (
    compute_blur_score,
    compute_exposure_and_enhancement,
    compute_phash,
    hamming_distance,
    compute_best_shot_score,
)

router = APIRouter(tags=["Quality"])


@router.post("/quality")
async def analyze_quality(file: UploadFile = File(...)):
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty file")
    bgr = face_engine.decode_image(image_bytes)
    blur_score, is_blurry = compute_blur_score(bgr)
    exposure_score, exposure_status, enhancement = compute_exposure_and_enhancement(bgr)
    phash = compute_phash(image_bytes)
    return {
        "phash": phash,
        "blurScore": blur_score,
        "isBlurry": is_blurry,
        "exposureScore": exposure_score,
        "exposureStatus": exposure_status,
        "enhancement": enhancement,
    }


@router.post("/quality/duplicates", response_model=DuplicateCheckResponse)
async def find_duplicates(payload: DuplicateCheckRequest):
    items = payload.items
    visited: Set[str] = set()
    groups: List[DuplicateGroup] = []
    duplicate_ids: Set[str] = set()

    for i, a in enumerate(items):
        if a.photoId in visited:
            continue
        cluster = [a]
        for b in items[i + 1 :]:
            if b.photoId in visited:
                continue
            if hamming_distance(a.phash, b.phash) <= payload.maxHammingDistance:
                cluster.append(b)

        if len(cluster) > 1:
            for item in cluster:
                visited.add(item.photoId)
            best = max(
                cluster,
                key=lambda x: compute_best_shot_score(
                    x.blurScore, x.exposureScore, x.faceCount, x.eyesOpen
                ),
            )
            for item in cluster:
                if item.photoId != best.photoId:
                    duplicate_ids.add(item.photoId)
            groups.append(
                DuplicateGroup(
                    groupKey=f"dup_{len(groups) + 1}",
                    bestPhotoId=best.photoId,
                    photoIds=[x.photoId for x in cluster],
                )
            )

    return DuplicateCheckResponse(
        groups=groups, duplicatePhotoIds=sorted(duplicate_ids)
    )
