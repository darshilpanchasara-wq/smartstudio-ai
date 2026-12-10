You are a principal full-stack engineer and AI architect. Build a production-grade web application called "SmartStudio AI" in this workspace, following the structure, design, and build plan below exactly. Tagline: "Every Memory, Automatically Found."

# 1. PRODUCT
A multi-tenant SaaS where photography studios upload event photos and clients find every photo of themselves via selfie, QR code, or event code.

# 2. TECH STACK (use exactly)
- Frontend: React (Vite) + TypeScript + Tailwind CSS + React Router + TanStack Query + Zustand + Framer Motion
- Backend: Node.js + Express + TypeScript, REST API + Socket.IO
- Database: MongoDB (Mongoose)
- Queue: BullMQ + Redis
- AI service: Python FastAPI + InsightFace + OpenCV + FAISS
- Storage: Cloudinary or AWS S3 (signed URLs, thumbnails, watermarked previews); local-disk adapter for dev
- Auth: Firebase Authentication + role-based access (admin, studio, client)
- Payments: Razorpay and Stripe (test mode)
- Notifications: email (Nodemailer), WhatsApp (adapter, mock if no keys), in-app/web push
- DevOps: Docker, docker-compose, GitHub Actions CI, ESLint, Prettier, Vitest/Jest, Playwright

# 3. PROJECT STRUCTURE (create exactly this)
```text
smartstudio-ai/
├── README.md
├── docker-compose.yml
├── .env.example
├── .github/workflows/ci.yml
├── docs/
│   ├── architecture.md          (diagram + data flow)
│   ├── api.md / openapi.yaml
│   ├── privacy-and-compliance.md
│   └── deployment.md
├── client/                      (React app)
│   ├── public/ (manifest.json, service-worker, icons)
│   └── src/
│       ├── app/                 (router, providers, store)
│       ├── components/          (ui/, layout/, gallery/, upload/, charts/)
│       ├── features/
│       │   ├── auth/
│       │   ├── admin/           (studios, plans, analytics, logs, settings)
│       │   ├── studio/          (dashboard, events, upload, photos, people, albums, team, billing, analytics)
│       │   └── client-portal/   (event-access, selfie, gallery, favourites, share)
│       ├── hooks/
│       ├── services/            (api client, socket, firebase)
│       ├── i18n/                (en, hi, gu)
│       ├── lib/ and types/
│       └── pages/               (Landing, Pricing, Login, NotFound, Privacy, Terms)
├── server/                      (Express API)
│   └── src/
│       ├── config/              (env, db, redis, firebase, storage, payments)
│       ├── modules/
│       │   ├── auth/ users/ studios/ events/ photos/ faces/ clients/
│       │   ├── gallery/ downloads/ favourites/ albums/ analytics/
│       │   ├── subscriptions/ payments/ notifications/ admin/ audit/
│       │   (each module: model, controller, service, routes, validation, tests)
│       ├── middleware/          (auth, role, rateLimit, planLimits, validate, error, upload)
│       ├── jobs/                (queues, workers: processPhoto, clusterFaces, thumbnails, cleanup, retention)
│       ├── sockets/
│       ├── utils/ (qr, zip, signedUrl, logger, ids)
│       ├── app.ts and server.ts
│       └── scripts/seed.ts
└── ai-service/                  (FastAPI)
    ├── app/
    │   ├── main.py
    │   ├── routers/ (detect.py, match.py, cluster.py, quality.py, health.py)
    │   ├── services/ (face_engine.py, vector_index.py, clustering.py, quality.py, phash.py, tagging.py)
    │   ├── schemas/ and core/config.py
    ├── tests/
    ├── requirements.txt
    └── Dockerfile
```

# 4. DATA MODELS (Mongoose, with indexes)
- Studio: name, ownerUid, branding (logo, colors, subdomain), plan, storageUsed, status, settings
- User: uid, role, studioId, email, phone, permissions
- Event: studioId, title, type, date, eventCode (unique), qrUrl, privacy (public/password), passwordHash, expiresAt, downloadPolicy (resolution, limits), status, stats
- Photo: eventId, studioId, url, thumbUrl, previewUrl, width, height, hash (pHash), blurScore, exposureScore, flags (duplicate, blurry, noFace, closedEyes), faceCount, tags, featured, hidden, processingStatus
- Face: photoId, eventId, bbox, embedding (512-d, encrypted), embeddingVersion, clusterId, quality
- PersonCluster: eventId, label, representativeFaceId, faceIds
- Selfie session: eventId, tempEmbedding (TTL 10 min, never persisted long-term), consentAt, ip hash
- Download, View, Favourite, Album, Subscription, Plan, Payment, Invoice, Notification, AuditLog, TakedownRequest

# 5. CORE FACE PIPELINE
- Upload: client sends chunked/resumable upload -> server stores original and generates thumbnails + watermarked preview -> pushes job to BullMQ -> worker calls ai-service `/detect` -> ai-service returns faces (bbox, embedding, quality), blur/exposure scores, pHash -> server saves Face docs, flags duplicates/blurry -> ai-service adds embeddings to the per-event FAISS index -> Socket.IO emits progress to the studio dashboard.
- Match: client enters code/QR -> selfie captured (liveness hint + quality check) -> server forwards to ai-service `/match` -> embedding computed in memory, top-K cosine search in event index, threshold configurable (default 0.40, per-event override) -> returns photoIds + confidence -> selfie and embedding deleted immediately -> gallery shown.
- Multi-person: allow several selfies; return the union, plus an "together" filter (photos where all selected people appear).
- Clustering: after upload completes, run clustering (DBSCAN/agglomerative) to build the People view; studio can name, merge, split.
- Reindex: versioned embeddings; background job to rebuild the index if the model changes.

# 6. API MAP (REST, versioned /api/v1)
- Auth: `POST /auth/session`, `GET /auth/me`
- Studios: CRUD, branding, team invites
- Events: CRUD, duplicate, archive, `POST /events/:id/qr`, `GET /events/:id/stats`
- Photos: `POST /events/:id/photos/upload` (chunked), `GET /events/:id/photos` (filters), `PATCH`/`DELETE` bulk
- People: `GET /events/:id/people`, `PATCH` rename/merge/split
- Client portal: `POST /portal/access` (code/password), `POST /portal/match` (selfie), `GET /portal/gallery`, `POST /portal/favourites`, `GET /portal/download`, `POST /portal/share`, `POST /portal/takedown`
- Albums: CRUD, auto-suggest, export PDF
- Billing: plans, checkout, webhooks, invoices
- Admin: studios, plans, analytics, logs, settings, abuse reports
- AI service (internal only): `/detect`, `/match`, `/cluster`, `/quality`, `/health`
Include request validation (zod), pagination, consistent error format, and Swagger docs.

# 7. FEATURES
- Admin: platform analytics, approve/suspend studios, plan builder, audit logs, impersonation, global settings and feature flags.
- Studio: branding and watermark, event management, QR poster PDF, bulk/resumable/ZIP upload, real-time processing status, photo manager with filters, People view, smart tools (duplicates, blur, closed-eyes, best-shot), album builder, live event mode, team roles, analytics, billing.
- Client: event code/QR scanner, guided selfie capture, consent screen, instant gallery (masonry, lightbox, infinite scroll), group/solo/favourites filters, find friends/family, favourites, download single/multiple (ZIP) with resolution choice, share links with expiry, remove-my-photo request, PWA with push, multi-language (en/hi/gu).
- AI: detection, matching, clustering, quality scoring, auto-tagging (moments), enhancement suggestions, reindexing.
- Business: Free/Pro/Studio+ tiers enforced by middleware, pay-per-event/download, coupons, invoices, usage metering.

# 8. PRIVACY AND SECURITY (mandatory)
Biometric consent before selfie use; delete selfies/embeddings right after matching; encrypt embeddings at rest; embeddings never shared across studios; signed expiring image URLs; event code expiry and brute-force protection; rate limiting and CAPTCHA on selfie endpoint; Helmet, CORS, zod validation, file-type/size checks; audit logs; retention auto-delete; right to erasure; privacy policy and terms pages; secrets only in `.env`.

# 9. UI/UX
Premium, mobile-first, dark/light mode, Framer Motion animations, skeleton loaders, empty states, toasts, WCAG AA, landing page with pricing, FAQ, demo. Client portal is a 3-step flow: Enter code -> Selfie -> Your photos.

# 10. BUILD PLAN (follow strictly; verify before moving on)
- Phase 0 - Setup: scaffold monorepo, tooling, lint, env config, docker-compose (mongo, redis, server, client, ai-service). Check: all containers boot.
- Phase 1 - Foundation: server skeleton, DB, error handling, logging, Firebase auth, role middleware, user/studio models. Check: login and role-protected route works.
- Phase 2 - AI service: FastAPI with detect, match, quality, pHash, FAISS index; unit tests with sample images. Check: detects faces and matches a selfie correctly.
- Phase 3 - Upload pipeline: storage adapter, chunked upload, BullMQ worker, thumbnails, Socket.IO progress. Check: 100 photos process with live status.
- Phase 4 - Studio dashboard: events, QR/code, photo manager, filters, People view, analytics. Check: full studio flow in browser.
- Phase 5 - Client portal: access, selfie capture, match, gallery, favourites, downloads, share, takedown. Check: selfie -> correct gallery.
- Phase 6 - Admin panel: studios, plans, logs, analytics, settings.
- Phase 7 - Billing and notifications: plans, limits, Razorpay/Stripe test checkout, webhooks, email/WhatsApp adapters.
- Phase 8 - Advanced AI: clustering, together-search, duplicates/blur/closed-eyes, best-shot, tagging, albums, live event mode.
- Phase 9 - Hardening: rate limits, CAPTCHA, retention jobs, encryption, audit logs, accessibility, PWA.
- Phase 10 - Quality: unit tests, Playwright E2E (create event -> upload -> selfie -> match -> download), seed data, OpenAPI docs, README.

# 11. RULES
- Start with an implementation plan and task list, then proceed without waiting for approval.
- After each phase: run the app and tests, fix errors, then continue.
- Use the browser to verify the full flow and capture screenshots.
- If an external key is missing, build a clean adapter with a mock and document how to switch to the real one.
- Keep code modular, typed, commented where non-obvious; no placeholder code or TODOs in core features.
- Make decisions yourself instead of asking questions.
- Finish with a summary: completed features, mocked parts, known limitations, next steps, and exact commands to run everything.
