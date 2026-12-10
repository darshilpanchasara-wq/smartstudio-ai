from typing import List, Dict, Set
from fastapi import APIRouter, File, Form, UploadFile, HTTPException
from app.core.config import settings
from app.schemas.ai_schemas import MatchResponse, SelfieMatchResult, MatchCandidate
from app.services.face_engine import face_engine
from app.services.vector_index import vector_index_manager

router = APIRouter(tags=["Matching"])


@router.post("/match", response_model=MatchResponse)
async def match_selfies(
    eventId: str = Form(...),
    threshold: float = Form(default=settings.AI_DEFAULT_MATCH_THRESHOLD),
    files: List[UploadFile] = File(...),
):
    if not files:
        raise HTTPException(status_code=400, detail="At least one selfie image is required")

    results: List[SelfieMatchResult] = []
    union_photos: Set[str] = set()
    per_selfie_sets: List[Set[str]] = []
    confidence_by_photo: Dict[str, float] = {}

    for idx, upload in enumerate(files):
        # Selfie bytes live strictly in memory and are discarded when loop finishes
        image_bytes = await upload.read()
        if not image_bytes:
            continue

        quality_ok, liveness_ok, liveness_score, warning, embedding = face_engine.analyze_selfie(
            image_bytes
        )
        del image_bytes

        matches_raw = (
            vector_index_manager.search(eventId, embedding, threshold=threshold, top_k=250)
            if embedding is not None
            else []
        )
        # Discard embedding reference immediately
        embedding = None

        candidates = [MatchCandidate(**m) for m in matches_raw]
        photo_set = {c.photoId for c in candidates}
        per_selfie_sets.append(photo_set)
        union_photos.update(photo_set)

        for c in candidates:
            prev = confidence_by_photo.get(c.photoId, 0.0)
            if c.confidence > prev:
                confidence_by_photo[c.photoId] = c.confidence

        results.append(
            SelfieMatchResult(
                selfieIndex=idx,
                qualityOk=quality_ok,
                livenessOk=liveness_ok,
                livenessScore=liveness_score,
                warning=warning,
                matches=candidates,
            )
        )

    together_photos = (
        sorted(set.intersection(*per_selfie_sets)) if len(per_selfie_sets) > 1 else sorted(union_photos)
    )
    ordered_union = sorted(
        union_photos, key=lambda pid: confidence_by_photo.get(pid, 0.0), reverse=True
    )

    return MatchResponse(
        eventId=eventId,
        threshold=threshold,
        results=results,
        unionPhotoIds=ordered_union,
        togetherPhotoIds=together_photos,
        confidenceByPhotoId=confidence_by_photo,
    )
