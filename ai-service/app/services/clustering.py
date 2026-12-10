from typing import Dict, List
import numpy as np
from sklearn.cluster import DBSCAN

from app.schemas.ai_schemas import ClusterFaceInput, PersonClusterOut


def cluster_event_faces(
    faces: List[ClusterFaceInput], eps: float = 0.42, min_samples: int = 1
) -> List[PersonClusterOut]:
    if not faces:
        return []

    vecs = np.array([f.embedding for f in faces], dtype=np.float32)
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    norms = np.where(norms < 1e-8, 1.0, norms)
    vecs = vecs / norms

    clustering = DBSCAN(eps=eps, min_samples=min_samples, metric="cosine").fit(vecs)
    labels = clustering.labels_

    grouped: Dict[int, List[ClusterFaceInput]] = {}
    singleton_idx = 10000
    for face, label in zip(faces, labels):
        key = int(label)
        if key == -1:
            key = singleton_idx
            singleton_idx += 1
        grouped.setdefault(key, []).append(face)

    output: List[PersonClusterOut] = []
    for idx, (_, group_faces) in enumerate(
        sorted(grouped.items(), key=lambda kv: len(kv[1]), reverse=True), start=1
    ):
        rep = max(group_faces, key=lambda f: f.quality)
        photo_ids = list(dict.fromkeys(f.photoId for f in group_faces))
        output.append(
            PersonClusterOut(
                clusterKey=f"person_{idx}",
                representativeFaceId=rep.faceId,
                faceIds=[f.faceId for f in group_faces],
                photoIds=photo_ids,
            )
        )
    return output
