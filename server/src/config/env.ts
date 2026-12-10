import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  SERVER_URL: z.string().default('http://localhost:5000'),
  AI_SERVICE_URL: z.string().default('http://localhost:8000'),
  AI_INTERNAL_SECRET: z.string().default('dev-ai-internal-secret-change-me'),

  MONGODB_URI: z.string().default('mongodb://localhost:27017/smartstudio_ai'),
  DEV_IN_MEMORY_DB: z.string().default('true'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  DEV_IN_MEMORY_QUEUE: z.string().default('true'),

  JWT_SECRET: z.string().min(16).default('dev-jwt-secret-min-32-chars-change-in-production'),
  EMBEDDING_ENCRYPTION_KEY: z
    .string()
    .length(64)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  SIGNED_URL_SECRET: z.string().default('dev-signed-url-secret-change-in-production'),
  CAPTCHA_SECRET: z.string().default('dev-captcha-secret'),
  CAPTCHA_BYPASS_TOKEN: z.string().default('dev-human-verified'),
  SEED_ADMIN_PASSWORD: z.string().default('SysAdmin#Shield$2026!Kp9'),
  SEED_STUDIO_PASSWORD: z.string().default('Murlidhar#Vault98795!Qx2'),
  SEED_CLIENT_PASSWORD: z.string().default('Meera#Gallery$2026!Vn7'),

  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),

  STORAGE_PROVIDER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  LOCAL_STORAGE_DIR: z.string().default('./storage'),
  AWS_REGION: z.string().optional().default('ap-south-1'),
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  AWS_S3_BUCKET: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),

  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('SmartStudio AI <noreply@smartstudio.ai>'),
  WHATSAPP_PROVIDER: z.enum(['mock', 'twilio', 'meta']).default('mock'),
  WHATSAPP_API_TOKEN: z.string().optional().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),

  AI_MODEL_VERSION: z.string().default('insightface-buffalo_l-v1'),
  AI_DEFAULT_MATCH_THRESHOLD: z.coerce.number().default(0.40),
  AI_SELFIE_TTL_SECONDS: z.coerce.number().default(600),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  useInMemoryDb: parsed.data.DEV_IN_MEMORY_DB === 'true',
  useInMemoryQueue: parsed.data.DEV_IN_MEMORY_QUEUE === 'true',
  hasFirebaseConfig: Boolean(
    parsed.data.FIREBASE_PROJECT_ID &&
      parsed.data.FIREBASE_CLIENT_EMAIL &&
      parsed.data.FIREBASE_PRIVATE_KEY,
  ),
};
