from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import health, detect, match, cluster, quality

app = FastAPI(
    title="SmartStudio AI — Face & Vision Service",
    version="1.0.0",
    description="Face detection, 512-d embeddings, FAISS per-event search, clustering, and quality analysis.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(detect.router)
app.include_router(match.router)
app.include_router(cluster.router)
app.include_router(quality.router)
