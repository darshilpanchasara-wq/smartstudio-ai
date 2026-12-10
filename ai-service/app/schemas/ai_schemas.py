from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class FaceDetection(BaseModel):
    faceId: str
    bbox: List[float] = Field(..., description="[x, y, width, height] normalized 0..1")
    embedding: List[float]
    quality: float
    eyesOpen: bool
    eyeScore: float


class EnhancementSuggestion(BaseModel):
    needed: bool
    brightnessDelta: float
    contrastMultiplier: float
    reason: str


class DetectResponse(BaseModel):
    eventId: str
    photoId: str
    width: int
    height: int
    faceCount: int
    faces: List[FaceDetection]
    phash: str
    blurScore: float
    isBlurry: bool
    exposureScore: float
    exposureStatus: str
    closedEyesDetected: bool
    tags: List[str]
    enhancement: EnhancementSuggestion
    modelVersion: str


class IndexFaceItem(BaseModel):
    faceId: str
    photoId: str
    embedding: List[float]


class ReindexRequest(BaseModel):
    eventId: str
    faces: List[IndexFaceItem]


class MatchCandidate(BaseModel):
    photoId: str
    faceId: str
    confidence: float


class SelfieMatchResult(BaseModel):
    selfieIndex: int
    qualityOk: bool
    livenessOk: bool
    livenessScore: float
    warning: Optional[str] = None
    matches: List[MatchCandidate]


class MatchResponse(BaseModel):
    eventId: str
    threshold: float
    results: List[SelfieMatchResult]
    unionPhotoIds: List[str]
    togetherPhotoIds: List[str]
    confidenceByPhotoId: Dict[str, float]


class ClusterFaceInput(BaseModel):
    faceId: str
    photoId: str
    embedding: List[float]
    quality: float = 0.8


class ClusterRequest(BaseModel):
    eventId: str
    faces: List[ClusterFaceInput]
    eps: float = 0.42
    minSamples: int = 1


class PersonClusterOut(BaseModel):
    clusterKey: str
    representativeFaceId: str
    faceIds: List[str]
    photoIds: List[str]


class ClusterResponse(BaseModel):
    eventId: str
    clusters: List[PersonClusterOut]


class DuplicateCheckItem(BaseModel):
    photoId: str
    phash: str
    blurScore: float = 0.0
    exposureScore: float = 0.5
    faceCount: int = 0
    eyesOpen: bool = True


class DuplicateCheckRequest(BaseModel):
    items: List[DuplicateCheckItem]
    maxHammingDistance: int = 8


class DuplicateGroup(BaseModel):
    groupKey: str
    bestPhotoId: str
    photoIds: List[str]


class DuplicateCheckResponse(BaseModel):
    groups: List[DuplicateGroup]
    duplicatePhotoIds: List[str]
