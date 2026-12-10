import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { env } from './env';
import { signUrlToken } from '../utils/crypto';

export interface StorageAdapter {
  putObject(key: string, buffer: Buffer, contentType?: string): Promise<string>;
  getBuffer(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  getSignedUrl(key: string, ttlSeconds?: number): string;
}

class LocalDiskStorageAdapter implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(process.cwd(), baseDir);
  }

  private resolveSafePath(key: string): string {
    const cleaned = key.replace(/^\/+/, '').replace(/\.\./g, '');
    return path.join(this.baseDir, cleaned);
  }

  async putObject(key: string, buffer: Buffer): Promise<string> {
    const fullPath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return key;
  }

  async getBuffer(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    return fs.readFile(fullPath);
  }

  async deleteObject(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fs.unlink(fullPath).catch(() => undefined);
  }

  getSignedUrl(key: string, ttlSeconds = 3600): string {
    const exp = Date.now() + ttlSeconds * 1000;
    const token = signUrlToken(key, exp);
    const encodedKey = encodeURIComponent(key);
    return `/api/v1/storage/file?key=${encodedKey}&token=${encodeURIComponent(token)}`;
  }
}

export const storage: StorageAdapter = new LocalDiskStorageAdapter(env.LOCAL_STORAGE_DIR);

export async function generateImageVariants(
  inputBuffer: Buffer,
  options: { watermarkEnabled?: boolean; watermarkText?: string; watermarkOpacity?: number },
): Promise<{ original: Buffer; thumb: Buffer; preview: Buffer; width: number; height: number }> {
  const image = sharp(inputBuffer).rotate();
  const meta = await image.metadata();
  const width = meta.width || 1200;
  const height = meta.height || 800;

  const original = await image.jpeg({ quality: 92 }).toBuffer();
  const thumb = await sharp(original)
    .resize({ width: 480, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  let previewPipeline = sharp(original).resize({ width: 1400, withoutEnlargement: true });

  if (options.watermarkEnabled && options.watermarkText) {
    const safeText = options.watermarkText.replace(/[<>&"']/g, '');
    const opacity = options.watermarkOpacity ?? 0.35;
    const previewW = Math.min(width, 1400);
    const previewH = Math.round((height / width) * previewW);
    const wmW = Math.max(120, Math.min(600, Math.floor(previewW * 0.85)));
    const wmH = Math.max(48, Math.min(160, Math.floor(previewH * 0.45)));
    const fontSize = Math.max(12, Math.min(28, Math.floor(wmW / 18)));
    const svgOverlay = Buffer.from(
      `<svg width="${wmW}" height="${wmH}" xmlns="http://www.w3.org/2000/svg">
        <text x="50%" y="55%" text-anchor="middle" fill="white" fill-opacity="${opacity}"
          font-family="Arial, sans-serif" font-size="${fontSize}" font-weight="700"
          transform="rotate(-12 ${wmW / 2} ${wmH / 2})">${safeText}</text>
      </svg>`,
    );
    previewPipeline = previewPipeline.composite([{ input: svgOverlay, gravity: 'center' }]);
  }

  const preview = await previewPipeline.jpeg({ quality: 84 }).toBuffer();

  return { original, thumb, preview, width, height };
}
