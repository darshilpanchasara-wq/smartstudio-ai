You are a principal full-stack engineer and AI architect. Build a production-grade web application called "<APP_NAME>" in this workspace, following the structure, design, and build plan below exactly. Tagline: "<TAGLINE>"

# 1. PRODUCT
<ONE_TO_THREE_SENTENCES_DESCRIBING_THE_PRODUCT_USERS_AND_CORE_VALUE>

# 2. TECH STACK (use exactly)
- Frontend: <FRONTEND_FRAMEWORK_STATE_STYLING_ANIMATION>
- Backend: <BACKEND_RUNTIME_FRAMEWORK_REALTIME>
- Database: <PRIMARY_DATABASE_AND_ODM_OR_ORM>
- Queue: <BACKGROUND_JOB_QUEUE_AND_BROKER>
- AI / Worker Service: <AI_OR_ML_STACK_IF_APPLICABLE>
- Storage: <OBJECT_STORAGE_AND_LOCAL_DEV_ADAPTER>
- Auth: <AUTH_PROVIDER_AND_RBAC_ROLES>
- Payments: <PAYMENT_GATEWAYS_AND_TEST_MODE>
- Notifications: <EMAIL_SMS_WHATSAPP_PUSH_ADAPTERS>
- DevOps: <CONTAINERS_CI_LINTING_TESTING_TOOLS>

# 3. PROJECT STRUCTURE (create exactly this)
```text
<project-slug>/
├── README.md
├── docker-compose.yml
├── .env.example
├── .github/workflows/ci.yml
├── docs/
│   ├── architecture.md
│   ├── api.md / openapi.yaml
│   ├── privacy-and-compliance.md
│   └── deployment.md
├── client/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── features/
│       ├── hooks/
│       ├── services/
│       ├── lib/ and types/
│       └── pages/
├── server/
│   └── src/
│       ├── config/
│       ├── modules/
│       ├── middleware/
│       ├── jobs/
│       ├── utils/
│       └── scripts/seed.ts
└── <optional-ai-or-worker-service>/
```

# 4. DATA MODELS (<ORM_OR_ODM>, with indexes)
- <Entity1>: <fields, relationships, TTL/encryption notes>
- <Entity2>: <fields, relationships, indexes>
- <Additional supporting entities>

# 5. CORE PIPELINE
- <Primary Ingestion / Processing Flow>: <step-by-step from client -> API -> queue -> worker/AI -> DB -> realtime update>
- <Primary User Query / Match Flow>: <step-by-step input -> processing -> threshold/ranking -> cleanup -> output>
- <Secondary / Batch / Reindex Flows>: <clustering, reindexing, etc.>

# 6. API MAP (REST, versioned /api/v1)
- <Resource Group 1>: <endpoints>
- <Resource Group 2>: <endpoints>
- <Internal / Service-to-Service>: <endpoints>
Include request validation (<validator>), pagination, consistent error format, and OpenAPI/Swagger docs.

# 7. FEATURES
- Admin: <platform controls, analytics, moderation, feature flags>
- Tenant / Creator: <core workspace workflows, exports, team, billing>
- End-User / Client: <main consumer flow, offline/PWA, i18n>
- AI / Automation: <intelligent features>
- Business / Monetization: <plans, limits, coupons, invoices, metering>

# 8. PRIVACY AND SECURITY (mandatory)
<Consent flows, data minimization/TTL, encryption at rest, tenant isolation, signed URLs, brute-force/rate limiting, validation, audit logs, retention auto-delete, right to erasure, legal pages, secrets only in .env.>

# 9. UI/UX
<Design tone, mobile-first, theme modes, motion, loading/empty/error states, accessibility standard (WCAG AA), marketing pages, primary user step flow.>

# 10. BUILD PLAN (follow strictly; verify before moving on)
- Phase 0 - Setup: <scaffold, tooling, docker-compose. Check: ...>
- Phase 1 - Foundation: <server skeleton, DB, auth, RBAC. Check: ...>
- Phase 2 - Core Service / AI: <service endpoints + unit tests. Check: ...>
- Phase 3 - Ingestion Pipeline: <storage, upload, queue worker, realtime progress. Check: ...>
- Phase 4 - Tenant Dashboard: <primary management UI. Check: ...>
- Phase 5 - End-User Portal: <primary consumer flow. Check: ...>
- Phase 6 - Admin Panel: <platform management UI>
- Phase 7 - Billing & Notifications: <plans, webhooks, adapters>
- Phase 8 - Advanced Capabilities: <clustering, smart tools, live modes>
- Phase 9 - Hardening: <rate limits, retention, encryption, audit logs, a11y, PWA>
- Phase 10 - Quality: <unit tests, E2E tests, seed data, OpenAPI docs, README>

# 11. RULES
- Start with an implementation plan and task list, then proceed without waiting for approval.
- After each phase: run the app and tests, fix errors, then continue.
- Use the browser to verify the full flow and capture screenshots.
- If an external key is missing, build a clean adapter with a mock and document how to switch to the real one.
- Keep code modular, typed, commented where non-obvious; no placeholder code or TODOs in core features.
- Make decisions yourself instead of asking questions.
- Finish with a summary: completed features, mocked parts, known limitations, next steps, and exact commands to run everything.
