from fastapi import APIRouter
from app.schemas.ai_schemas import ClusterRequest, ClusterResponse
from app.services.clustering import cluster_event_faces

router = APIRouter(tags=["Clustering"])


@router.post("/cluster", response_model=ClusterResponse)
async def cluster_faces(payload: ClusterRequest):
    clusters = cluster_event_faces(
        payload.faces, eps=payload.eps, min_samples=payload.minSamples
    )
    return ClusterResponse(eventId=payload.eventId, clusters=clusters)
