import json
import os
import threading
from typing import Dict, List, Tuple
import faiss
import numpy as np

from app.core.config import settings


class EventVectorIndexManager:
    """
    Per-event FAISS IndexFlatIP (cosine similarity on L2-normalized 512-d vectors).
    Persists index + metadata to disk under AI_STORAGE_DIR.
    """

    def __init__(self, dimension: int = 512) -> None:
        self.dim = dimension
        self._lock = threading.RLock()
        self._indices: Dict[str, faiss.IndexFlatIP] = {}
        self._meta: Dict[str, List[Tuple[str, str]]] = {}  # event_id -> [(faceId, photoId)]
        os.makedirs(settings.AI_STORAGE_DIR, exist_ok=True)

    def _index_path(self, event_id: str) -> str:
        safe = "".join(c for c in event_id if c.isalnum() or c in "-_")
        return os.path.join(settings.AI_STORAGE_DIR, f"{safe}.faiss")

    def _meta_path(self, event_id: str) -> str:
        safe = "".join(c for c in event_id if c.isalnum() or c in "-_")
        return os.path.join(settings.AI_STORAGE_DIR, f"{safe}_meta.json")

    def _load_or_create(self, event_id: str) -> Tuple[faiss.IndexFlatIP, List[Tuple[str, str]]]:
        if event_id in self._indices:
            return self._indices[event_id], self._meta[event_id]

        idx_path = self._index_path(event_id)
        meta_path = self._meta_path(event_id)
        if os.path.exists(idx_path) and os.path.exists(meta_path):
            index = faiss.read_index(idx_path)
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = [tuple(item) for item in json.load(f)]
        else:
            index = faiss.IndexFlatIP(self.dim)
            meta = []

        self._indices[event_id] = index
        self._meta[event_id] = meta
        return index, meta

    def _save(self, event_id: str) -> None:
        if event_id not in self._indices:
            return
        faiss.write_index(self._indices[event_id], self._index_path(event_id))
        with open(self._meta_path(event_id), "w", encoding="utf-8") as f:
            json.dump(self._meta[event_id], f)

    @staticmethod
    def _normalize(vectors: np.ndarray) -> np.ndarray:
        norms = np.linalg.norm(vectors, axis=1, keepdims=True)
        norms = np.where(norms < 1e-8, 1.0, norms)
        return (vectors / norms).astype(np.float32)

    def add_faces(self, event_id: str, items: List[Tuple[str, str, List[float]]]) -> int:
        if not items:
            return 0
        with self._lock:
            index, meta = self._load_or_create(event_id)
            vecs = np.array([emb for _, _, emb in items], dtype=np.float32)
            vecs = self._normalize(vecs)
            index.add(vecs)
            for face_id, photo_id, _ in items:
                meta.append((face_id, photo_id))
            self._save(event_id)
            return index.ntotal

    def rebuild_index(self, event_id: str, items: List[Tuple[str, str, List[float]]]) -> int:
        with self._lock:
            index = faiss.IndexFlatIP(self.dim)
            meta: List[Tuple[str, str]] = []
            if items:
                vecs = np.array([emb for _, _, emb in items], dtype=np.float32)
                vecs = self._normalize(vecs)
                index.add(vecs)
                meta = [(face_id, photo_id) for face_id, photo_id, _ in items]
            self._indices[event_id] = index
            self._meta[event_id] = meta
            self._save(event_id)
            return index.ntotal

    def search(
        self, event_id: str, query_embedding: List[float], threshold: float, top_k: int = 200
    ) -> List[Dict[str, object]]:
        with self._lock:
            index, meta = self._load_or_create(event_id)
            if index.ntotal == 0:
                return []
            q = self._normalize(np.array([query_embedding], dtype=np.float32))
            k = min(top_k, index.ntotal)
            scores, indices = index.search(q, k)

            best_by_photo: Dict[str, Dict[str, object]] = {}
            for score, idx in zip(scores[0], indices[0]):
                if idx < 0 or idx >= len(meta):
                    continue
                conf = float(score)
                if conf < threshold:
                    continue
                face_id, photo_id = meta[idx]
                prev = best_by_photo.get(photo_id)
                if prev is None or conf > float(prev["confidence"]):
                    best_by_photo[photo_id] = {
                        "photoId": photo_id,
                        "faceId": face_id,
                        "confidence": round(conf, 4),
                    }

            return sorted(
                best_by_photo.values(), key=lambda x: float(x["confidence"]), reverse=True
            )

    def delete_event_index(self, event_id: str) -> None:
        with self._lock:
            self._indices.pop(event_id, None)
            self._meta.pop(event_id, None)
            for p in (self._index_path(event_id), self._meta_path(event_id)):
                if os.path.exists(p):
                    os.remove(p)


vector_index_manager = EventVectorIndexManager()
