# SmartStudio AI — System Architecture

## High-Level Topology

```
[Client Browser / PWA] <---> [React + Vite + Tailwind + Socket.IO Client]
                                      |
                                      | REST (/api/v1) & WebSockets
                                      v
                        [Node.js + Express + TypeScript]
                         |       |             |       |
                         v       v             v       v
                    [MongoDB] [Redis/BullMQ] [Storage] [FastAPI AI Service]
                                             (Local/S3) (OpenCV/InsightFace + FAISS)
```

## Core Face Recognition & Delivery Pipeline

1. **Upload**: Studio uploads photos (multi-file, chunked resumable, or ZIP) -> `server` generates thumbnail + watermarked preview via `sharp`, stores objects, and pushes a job to BullMQ (`photo-processing`).
2. **AI Indexing**: Worker calls `ai-service /detect` -> detects faces, computes 512-d normalized embeddings, Laplacian blur score, exposure score, pHash, and moment tags -> embeds faces in per-event FAISS `IndexFlatIP` -> `server` encrypts embeddings at rest using AES-256-GCM in `Face` docs and emits live status via Socket.IO.
3. **Selfie Matching**: Client enters event code / scans QR -> accepts explicit biometric consent -> uploads/captures 1–5 selfies -> `server` forwards bytes in-memory to `ai-service /match` -> FAISS top-K cosine similarity returns matching `photoIds` + confidence + `togetherPhotoIds` -> selfie bytes & embeddings are wiped immediately.
4. **People Clustering**: Studio runs `/people/cluster` -> `server` decrypts event embeddings -> `ai-service /cluster` runs DBSCAN (cosine metric) -> creates `PersonCluster` cards ("Bride", "Groom") with rename/merge/split.
