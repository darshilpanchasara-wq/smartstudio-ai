from fastapi import APIRouter
from app.core.config import settings
from app.services.face_engine import face_engine

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "smartstudio-ai-service",
        "engine": face_engine.engine_name,
        "modelVersion": settings.AI_MODEL_VERSION,
        "defaultThreshold": settings.AI_DEFAULT_MATCH_THRESHOLD,
    }
