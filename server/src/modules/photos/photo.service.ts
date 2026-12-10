import fs from 'fs/promises';
import path from 'path';
import unzipper from 'unzipper';
import mongoose from 'mongoose';
import { Photo } from './photo.model';
import { Face } from '../faces/face.model';
import { Event } from '../events/event.model';
import { Studio } from '../studios/studio.model';
import { generateImageVariants, storage } from '../../config/storage';
import { env } from '../../config/env';
import { enqueuePhotoProcess } from '../../jobs/queue';
import { callAiReindex } from '../../services/aiClient';
import { decryptEmbedding } from '../../utils/crypto';
import { generateToken } from '../../utils/ids';
import { NotFoundError, ValidationError } from '../../utils/errors';

const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

export function serializePhoto(photo: any, options?: { watermarkPreviewOnly?: boolean }) {
  const obj = typeof photo.toObject === 'function' ? photo.toObject() : { ...photo };
  const previewKey = options?.watermarkPreviewOnly ? obj.previewKey : obj.previewKey;
  return {
    ...obj,
    thumbUrl: storage.getSignedUrl(obj.thumbKey, 3600),
    previewUrl: storage.getSignedUrl(previewKey, 3600),
    originalUrl: options?.watermarkPreviewOnly
      ? storage.getSignedUrl(obj.previewKey, 3600)
      : storage.getSignedUrl(obj.storageKey, 3600),
  };
}

export async function ingestPhotoBuffer(params: {
  eventId: string;
  studioId: string;
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  source?: 'studio' | 'guest';
  subEvent?: string;
  uploadedByName?: string;
}) {
  const studio = await Studio.findById(params.studioId);
  const event = await Event.findOne({ _id: params.eventId, studioId: params.studioId });
  if (!event) throw new NotFoundError('Event not found');

  const variants = await generateImageVariants(params.buffer, {
    watermarkEnabled: studio?.branding.watermarkEnabled ?? true,
    watermarkText: studio?.branding.watermarkText || studio?.name || 'SmartStudio AI',
    watermarkOpacity: studio?.branding.watermarkOpacity ?? 0.35,
  });

  const fileId = generateToken(10);
  const origKey = `events/${params.eventId}/orig/${fileId}.jpg`;
  const thumbKey = `events/${params.eventId}/thumb/${fileId}.jpg`;
  const previewKey = `events/${params.eventId}/preview/${fileId}.jpg`;

  await Promise.all([
    storage.putObject(origKey, variants.original, 'image/jpeg'),
    storage.putObject(thumbKey, variants.thumb, 'image/jpeg'),
    storage.putObject(previewKey, variants.preview, 'image/jpeg'),
  ]);

  const totalBytes = variants.original.length + variants.thumb.length + variants.preview.length;

  const photo = await Photo.create({
    eventId: params.eventId,
    studioId: params.studioId,
    originalName: params.originalName,
    storageKey: origKey,
    thumbKey,
    previewKey,
    mimeType: 'image/jpeg',
    sizeBytes: totalBytes,
    width: variants.width,
    height: variants.height,
    source: params.source || 'studio',
    subEvent: params.subEvent,
    uploadedByName: params.uploadedByName,
    processingStatus: 'queued',
  });

  await Promise.all([
    Studio.findByIdAndUpdate(params.studioId, { $inc: { storageUsedBytes: totalBytes } }),
    Event.findByIdAndUpdate(params.eventId, {
      $inc: { 'stats.photoCount': 1 },
      ...(event.coverUrl ? {} : { coverUrl: storage.getSignedUrl(thumbKey, 86400 * 7) }),
    }),
  ]);

  await enqueuePhotoProcess({
    photoId: String(photo._id),
    eventId: params.eventId,
    studioId: params.studioId,
  });

  return serializePhoto(photo);
}

export async function ingestPhotoZip(params: {
  eventId: string;
  studioId: string;
  zipBuffer: Buffer;
}) {
  let dir;
  try {
    dir = await unzipper.Open.buffer(params.zipBuffer);
  } catch {
    throw new ValidationError('Invalid or corrupted ZIP archive');
  }
  const created = [];
  for (const entry of dir.files) {
    if (entry.type !== 'File') continue;
    const baseName = path.basename(entry.path);
    if (baseName.startsWith('.') || !ALLOWED_EXT.test(baseName)) continue;
    const buf = await entry.buffer();
    const photo = await ingestPhotoBuffer({
      eventId: params.eventId,
      studioId: params.studioId,
      buffer: buf,
      originalName: baseName,
      mimeType: 'image/jpeg',
    });
    created.push(photo);
  }
  return created;
}

export async function handleChunkUpload(params: {
  eventId: string;
  studioId: string;
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  originalName: string;
  chunkBuffer: Buffer;
}) {
  const chunkDir = path.resolve(
    process.cwd(),
    env.LOCAL_STORAGE_DIR,
    'chunks',
    params.uploadId.replace(/[^a-zA-Z0-9_-]/g, ''),
  );
  await fs.mkdir(chunkDir, { recursive: true });
  await fs.writeFile(path.join(chunkDir, `${params.chunkIndex}.part`), params.chunkBuffer);

  if (params.chunkIndex < params.totalChunks - 1) {
    return { complete: false, chunkIndex: params.chunkIndex, totalChunks: params.totalChunks };
  }

  const parts: Buffer[] = [];
  for (let i = 0; i < params.totalChunks; i++) {
    const p = path.join(chunkDir, `${i}.part`);
    parts.push(await fs.readFile(p));
  }
  const merged = Buffer.concat(parts);
  await fs.rm(chunkDir, { recursive: true, force: true });

  const photo = await ingestPhotoBuffer({
    eventId: params.eventId,
    studioId: params.studioId,
    buffer: merged,
    originalName: params.originalName,
    mimeType: 'image/jpeg',
  });

  return { complete: true, photo };
}

export async function listEventPhotos(
  studioId: string,
  eventId: string,
  filters: { filter?: string; tag?: string; search?: string; page?: number; limit?: number },
) {
  const query: Record<string, unknown> = { studioId, eventId };

  switch (filters.filter) {
    case 'blurry':
      query['flags.blurry'] = true;
      break;
    case 'duplicates':
      query['flags.duplicate'] = true;
      break;
    case 'noFaces':
      query['flags.noFace'] = true;
      break;
    case 'closedEyes':
      query['flags.closedEyes'] = true;
      break;
    case 'group':
      query.faceCount = { $gte: 3 };
      break;
    case 'featured':
      query.featured = true;
      break;
    case 'hidden':
      query.hidden = true;
      break;
    default:
      break;
  }

  if (filters.tag && filters.tag !== 'all') {
    query.tags = filters.tag;
  }
  if (filters.search) {
    query.originalName = { $regex: filters.search, $options: 'i' };
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 48));

  const [items, total] = await Promise.all([
    Photo.find(query)
      .sort({ featured: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Photo.countDocuments(query),
  ]);

  return {
    items: items.map((p) => serializePhoto(p)),
    total,
    page,
    pages: Math.ceil(total / limit),
  };
}

export async function bulkUpdatePhotos(
  studioId: string,
  eventId: string,
  photoIds: string[],
  action: 'hide' | 'unhide' | 'feature' | 'unfeature' | 'delete' | 'move',
  targetEventId?: string,
) {
  const ids = photoIds.map((id) => new mongoose.Types.ObjectId(id));
  if (action === 'delete') {
    const photos = await Photo.find({ _id: { $in: ids }, studioId, eventId });
    let freedBytes = 0;
    for (const p of photos) {
      freedBytes += p.sizeBytes;
      await Promise.all([
        storage.deleteObject(p.storageKey),
        storage.deleteObject(p.thumbKey),
        storage.deleteObject(p.previewKey),
      ]);
    }
    await Promise.all([
      Photo.deleteMany({ _id: { $in: ids }, studioId, eventId }),
      Face.deleteMany({ photoId: { $in: ids }, studioId, eventId }),
      Studio.findByIdAndUpdate(studioId, { $inc: { storageUsedBytes: -freedBytes } }),
      Event.findByIdAndUpdate(eventId, { $inc: { 'stats.photoCount': -photos.length } }),
    ]);
    return { affected: photos.length };
  }

  if (action === 'move') {
    if (!targetEventId) throw new ValidationError('targetEventId is required for move');
    const res = await Photo.updateMany(
      { _id: { $in: ids }, studioId, eventId },
      { $set: { eventId: new mongoose.Types.ObjectId(targetEventId) } },
    );
    await Face.updateMany(
      { photoId: { $in: ids }, studioId, eventId },
      { $set: { eventId: new mongoose.Types.ObjectId(targetEventId) } },
    );
    return { affected: res.modifiedCount };
  }

  const updateMap: Record<string, Record<string, unknown>> = {
    hide: { hidden: true },
    unhide: { hidden: false },
    feature: { featured: true },
    unfeature: { featured: false },
  };
  const res = await Photo.updateMany(
    { _id: { $in: ids }, studioId, eventId },
    { $set: updateMap[action] },
  );
  return { affected: res.modifiedCount };
}

export async function reindexEventFaces(studioId: string, eventId: string) {
  const event = await Event.findOne({ _id: eventId, studioId });
  if (!event) throw new NotFoundError('Event not found');

  const faces = await Face.find({ eventId, studioId }).select('+encryptedEmbedding').lean();
  const payload = faces.map((f) => ({
    faceId: f.faceId,
    photoId: String(f.photoId),
    embedding: decryptEmbedding(f.encryptedEmbedding),
  }));

  return callAiReindex(eventId, payload);
}

export async function applyPermanentEnhancement(
  studioId: string,
  eventId: string,
  photoId: string,
) {
  const [studio, photo] = await Promise.all([
    Studio.findById(studioId),
    Photo.findOne({ _id: photoId, eventId, studioId }),
  ]);
  if (!photo) throw new NotFoundError('Photo not found');

  const sharpMod = (await import('sharp')).default;
  const origBuf = await storage.getBuffer(photo.storageKey);
  const brightness = Math.max(0.6, Math.min(1.6, 1 + (photo.enhancement?.brightnessDelta || 0.14)));
  const contrast = Math.max(0.8, Math.min(1.5, photo.enhancement?.contrastMultiplier || 1.15));

  const enhancedBuf = await sharpMod(origBuf)
    .modulate({ brightness })
    .linear(contrast, -(128 * (contrast - 1)))
    .jpeg({ quality: 92 })
    .toBuffer();

  const variants = await generateImageVariants(enhancedBuf, {
    watermarkEnabled: studio?.branding.watermarkEnabled ?? true,
    watermarkText: studio?.branding.watermarkText || studio?.name || 'MURLIDHAR STUDIO',
    watermarkOpacity: studio?.branding.watermarkOpacity ?? 0.35,
  });

  await Promise.all([
    storage.putObject(photo.storageKey, variants.original, 'image/jpeg'),
    storage.putObject(photo.thumbKey, variants.thumb, 'image/jpeg'),
    storage.putObject(photo.previewKey, variants.preview, 'image/jpeg'),
  ]);

  photo.exposureStatus = 'balanced';
  photo.exposureScore = Math.max(0.85, photo.exposureScore);
  photo.enhancement = {
    needed: false,
    brightnessDelta: 0,
    contrastMultiplier: 1,
    reason: 'AI enhancement permanently applied by studio.',
  };
  await photo.save();
  return serializePhoto(photo);
}
