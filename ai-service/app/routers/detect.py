from fastapi import APIRouter, File, Form, UploadFile, HTTPException
from app.core.config import settings
from app.schemas.ai_schemas import DetectResponse, FaceDetection, EnhancementSuggestion, ReindexRequest
from app.services.face_engine import face_engine
from app.services.vector_index import vector_index_manager
from app.services.quality import compute_phash, compute_blur_score, compute_exposure_and_enhancement
from app.services.tagging import classify_moment_tags

router = APIRouter(tags=["Detection"])


@router.post("/detect", response_model=DetectResponse)
async def detect_photo(
    eventId: str = Form(...),
    photoId: str = Form(...),
    file: UploadFile = File(...),
):
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image upload")

    try:
        bgr = face_engine.decode_image(image_bytes)
        width, height, faces_raw = face_engine.detect_faces(image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    phash = compute_phash(image_bytes)
    blur_score, is_blurry = compute_blur_score(bgr)
    exposure_score, exposure_status, enh = compute_exposure_and_enhancement(bgr)
    tags = classify_moment_tags(bgr, len(faces_raw))

    faces = [FaceDetection(**f) for f in faces_raw]
    closed_eyes = any(not f.eyesOpen for f in faces)

    # Index detected faces into the per-event FAISS index immediately
    if faces:
        vector_index_manager.add_faces(
            eventId, [(f.faceId, photoId, f.embedding) for f in faces]
        )

    return DetectResponse(
        eventId=eventId,
        photoId=photoId,
        width=width,
        height=height,
        faceCount=len(faces),
        faces=faces,
        phash=phash,
        blurScore=blur_score,
        isBlurry=is_blurry,
        exposureScore=exposure_score,
        exposureStatus=exposure_status,
        closedEyesDetected=closed_eyes,
        tags=tags,
        enhancement=EnhancementSuggestion(**enh),
        modelVersion=settings.AI_MODEL_VERSION,
    )


@router.post("/reindex")
async def reindex_event(payload: ReindexRequest):
    total = vector_index_manager.rebuild_index(
        payload.eventId,
        [(f.faceId, f.photoId, f.embedding) for f in payload.faces],
    )
    return {"eventId": payload.eventId, "indexedFaces": total}


@router.delete("/index/{event_id}")
async def delete_event_index(event_id: str):
    vector_index_manager.delete_event_index(event_id)
    return {"eventId": event_id, "deleted": True}
