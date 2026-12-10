import crypto from 'crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';

function getKeyBuffer(): Buffer {
  return Buffer.from(env.EMBEDDING_ENCRYPTION_KEY, 'hex');
}

/**
 * Encrypts a 512-d float embedding vector at rest using AES-256-GCM.
 * Returns "iv:authTag:ciphertext" in base64.
 */
export function encryptEmbedding(vector: number[]): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKeyBuffer(), iv);
  const payload = Buffer.from(JSON.stringify(vector), 'utf8');
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts an AES-256-GCM encrypted embedding payload back into number[].
 */
export function decryptEmbedding(encoded: string): number[] {
  const [ivB64, tagB64, dataB64] = encoded.split(':');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Malformed encrypted embedding payload');
  }
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKeyBuffer(),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as number[];
}

export function hashIp(ip: string): string {
  return crypto.createHmac('sha256', env.JWT_SECRET).update(ip || 'unknown').digest('hex');
}

export function signUrlToken(storageKey: string, expiresAtMs: number): string {
  const payload = `${storageKey}:${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', env.SIGNED_URL_SECRET).update(payload).digest('hex');
  return `${expiresAtMs}.${sig}`;
}

export function verifyUrlToken(storageKey: string, token: string): boolean {
  const [expStr, sig] = token.split('.');
  if (!expStr || !sig) return false;
  const expiresAtMs = Number(expStr);
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) return false;
  const expected = crypto
    .createHmac('sha256', env.SIGNED_URL_SECRET)
    .update(`${storageKey}:${expiresAtMs}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
