# Deployment & Switching Mock Adapters to Production Keys

## Docker Compose (Full Production Stack)
```bash
cp .env.example .env
# Edit .env secrets (JWT_SECRET, EMBEDDING_ENCRYPTION_KEY, SIGNED_URL_SECRET)
docker compose up --build -d
```

## Switching Adapters via `.env`
- **MongoDB & Redis**: Set `DEV_IN_MEMORY_DB=false`, `DEV_IN_MEMORY_QUEUE=false`, and configure `MONGODB_URI` & `REDIS_URL`.
- **Firebase Auth**: Set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, and `VITE_FIREBASE_*` keys.
- **Storage**: Set `STORAGE_PROVIDER=s3` or `cloudinary` with credentials (`AWS_*` or `CLOUDINARY_*`).
- **Payments**: Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`.
- **Email & WhatsApp**: Set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` for Nodemailer, and `WHATSAPP_PROVIDER=meta` with `WHATSAPP_API_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`.
- **InsightFace**: Set `USE_INSIGHTFACE=true` in `ai-service` (installs `insightface` + `buffalo_l` weights).
