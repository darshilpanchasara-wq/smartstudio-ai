---
name: smartstudio-ai-builder
description: >-
  Use this skill when the user asks to build, scaffold, continue, or review the
  SmartStudio AI multi-tenant SaaS application, or when creating a new full-stack
  project using the 11-section architecture and phased build prompt structure.
---

# SmartStudio AI Builder

Follow this skill to build **SmartStudio AI** ("Every Memory, Automatically Found.") or to structure a new full-stack AI application using the 11-section specification.

## Reference Files

- Full SmartStudio AI specification and prompt: [smartstudio-ai-prompt.md](./references/smartstudio-ai-prompt.md)
- Reusable 11-section prompt template for other apps: [prompt-structure-template.md](./resources/prompt-structure-template.md)

## Execution Workflow

1. **Read the full spec first**: Load [smartstudio-ai-prompt.md](./references/smartstudio-ai-prompt.md) before scaffolding or implementing any phase.
2. **Create an implementation plan and task list**: Outline the 11 phases (Phase 0 through Phase 10) and begin immediately without waiting for approval.
3. **Execute strictly phase by phase**:
   - **Phase 0 – Setup**: Monorepo scaffold, ESLint/Prettier, `.env.example`, `docker-compose.yml` (`mongo`, `redis`, `server`, `client`, `ai-service`). Verify all containers boot.
   - **Phase 1 – Foundation**: Express + TypeScript skeleton, MongoDB/Mongoose connection, error middleware, logger, Firebase auth + mock adapter, role middleware (`admin`, `studio`, `client`), `User`/`Studio` models. Verify login and role-protected route.
   - **Phase 2 – AI Service**: FastAPI with `/detect`, `/match`, `/cluster`, `/quality`, `/health`, InsightFace + OpenCV + FAISS + pHash, plus pytest unit tests with sample images. Verify face detection and selfie matching.
   - **Phase 3 – Upload Pipeline**: Storage adapter (local-disk dev + S3/Cloudinary), chunked upload, BullMQ worker, thumbnails/watermarked previews, Socket.IO live progress.
   - **Phase 4 – Studio Dashboard**: Events, QR/code generation, photo manager with filters, People view, analytics. Verify full studio flow in browser.
   - **Phase 5 – Client Portal**: 3-step flow (Enter code -> Selfie -> Your photos), consent gate, immediate selfie/embedding deletion, gallery, favourites, ZIP downloads, share links, takedown requests. Verify end-to-end in browser.
   - **Phase 6 – Admin Panel**: Studios approval/suspension, plans, audit logs, platform analytics, feature flags.
   - **Phase 7 – Billing & Notifications**: Plan limit middleware, Razorpay/Stripe test-mode checkout + webhooks, Nodemailer + WhatsApp mock/real adapters.
   - **Phase 8 – Advanced AI**: DBSCAN/agglomerative clustering, multi-person union + "together" filter, duplicate/blur/closed-eyes/best-shot tools, auto-tagging, album PDF export, live event mode.
   - **Phase 9 – Hardening**: Rate limits, CAPTCHA on selfie endpoint, retention/cleanup jobs, embedding encryption at rest, audit logs, WCAG AA accessibility, PWA + i18n (`en`, `hi`, `gu`).
   - **Phase 10 – Quality**: Unit tests, Playwright E2E (`create event -> upload -> selfie -> match -> download`), seed script, OpenAPI/Swagger docs, `README.md`.
4. **Verify after every phase**: Run the app, tests, and browser checks with screenshots; fix any errors before advancing to the next phase.
5. **External keys rule**: If any third-party credentials (Firebase, S3/Cloudinary, Razorpay, Stripe, WhatsApp, SMTP) are absent, implement a clean adapter with a mock and document how to switch via `.env`.
6. **Final summary**: Report completed features, mocked parts, known limitations, next steps, and exact commands to run everything.
