# SmartStudio AI — *Every Memory, Automatically Found.*

A production-grade, multi-tenant AI photography management SaaS where studios upload event photographs and clients instantly find every photo of themselves via selfie, QR code, or event code.

## Tech Stack
- **Frontend**: React 18 (Vite) + TypeScript + Tailwind CSS + React Router + TanStack Query + Zustand + Framer Motion + Recharts + i18next (`en`, `hi`, `gu`) + PWA
- **Backend**: Node.js + Express + TypeScript + Socket.IO + Mongoose + BullMQ/Redis + Sharp + PDFKit + Archiver + Swagger
- **AI Service**: Python FastAPI + OpenCV + FAISS (`IndexFlatIP`) + scikit-learn (DBSCAN) + imagehash (pHash) + InsightFace adapter

## Quick Start (Local Dev)
1. Copy `.env.example` to `.env`: `cp .env.example .env`
2. Install Node & Python dependencies:
   - Root/workspaces: `npm install`
   - AI service: `cd ai-service && python -m venv .venv && .\.venv\Scripts\python -m pip install -r requirements.txt`
3. Start all 3 services:
   - AI Service (`http://localhost:8000`): `cd ai-service && .\.venv\Scripts\uvicorn app.main:app --port 8000`
   - Backend API (`http://localhost:5000`): `npm run dev:server`
   - Frontend (`http://localhost:5173`): `npm run dev:client`

## Demo Credentials (Pre-seeded)
- **Studio Owner (`MURLIDHAR STUDIO` / `PARMAR GIRISHBHAI`)**: `studio@murlidharstudio.in` / `Password@123`
- **Platform Admin**: `admin@smartstudio.ai` / `Password@123`
- **Client**: `client@example.com` / `Password@123`
- **Demo Event Codes**: `AARAV26`, `SANGEET26`

## Docker Compose
```bash
docker compose up --build
```

## Camera Tethering / Venue Watch-Folder Sync
```powershell
node scripts/tether-sync.mjs --folder "D:\TetherShoot" --event <EVENT_ID> --url http://localhost:5000 --email studio@murlidharstudio.in --password Password@123
```
