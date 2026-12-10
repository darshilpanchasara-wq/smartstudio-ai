# Privacy, Security & Compliance (GDPR / India DPDP Act)

1. **Biometric Consent**: The Client Portal blocks selfie matching unless `consentAccepted=true` is explicitly checked by the user.
2. **Ephemeral Selfies**: Client selfie images and extracted embeddings live strictly in RAM during `/portal/match` and `/match`, and are zeroed/discarded immediately after matching. `SelfieSession` stores only non-biometric metadata with a 10-minute MongoDB TTL index.
3. **Encrypted Embeddings at Rest**: Stored event `Face` 512-d vectors are encrypted using AES-256-GCM (`EMBEDDING_ENCRYPTION_KEY`) and isolated strictly by `studioId` and `eventId`.
4. **Signed Expiring Media URLs**: Photo previews, thumbnails, and HD originals are served via HMAC-signed URLs (`/api/v1/storage/file?key=...&token=...`) with configurable expiry.
5. **Brute-force & Abuse Protection**: Rate limits on `/auth` and `/portal/match`, CAPTCHA verification header on `/portal/match`, 5-attempt lockout on password-protected event codes, Helmet headers, CORS allowlist, and Zod validation.
6. **Right to Erasure & Retention**: Clients can submit takedown requests (`POST /portal/takedown`); studios can approve & hide photos immediately; scheduled retention cleanup archives and deletes expired events.
