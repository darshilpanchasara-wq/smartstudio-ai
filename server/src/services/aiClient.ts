import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface AiDetectedFace {
  faceId: string;
  bbox: number[];
  embedding: number[];
  quality: number;
  eyesOpen: boolean;
  eyeScore: number;
}

export interface AiDetectResponse {
  eventId: string;
  photoId: string;
  width: number;
  height: number;
  faceCount: number;
  faces: AiDetectedFace[];
  phash: string;
  blurScore: number;
  isBlurry: boolean;
  exposureScore: number;
  exposureStatus: 'balanced' | 'underexposed' | 'overexposed';
  closedEyesDetected: boolean;
  tags: string[];
  enhancement: {
    needed: boolean;
    brightnessDelta: number;
    contrastMultiplier: number;
    reason: string;
  };
  modelVersion: string;
}

export interface AiMatchResponse {
  eventId: string;
  threshold: number;
  results: Array<{
    selfieIndex: number;
    qualityOk: boolean;
    livenessOk: boolean;
    livenessScore: number;
    warning?: string;
    matches: Array<{ photoId: string; faceId: string; confidence: number }>;
  }>;
  unionPhotoIds: string[];
  togetherPhotoIds: string[];
  confidenceByPhotoId: Record<string, number>;
}

const headers = { 'x-ai-secret': env.AI_INTERNAL_SECRET };

export async function callAiDetect(
  eventId: string,
  photoId: string,
  imageBuffer: Buffer,
  filename = 'photo.jpg',
): Promise<AiDetectResponse> {
  const form = new FormData();
  form.append('eventId', eventId);
  form.append('photoId', photoId);
  form.append('file', new Blob([imageBuffer], { type: 'image/jpeg' }), filename);

  const res = await fetch(`${env.AI_SERVICE_URL}/detect`, {
    method: 'POST',
    headers,
    body: form,
  });
  if (!res.ok) {
    throw new Error(`AI detect failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as AiDetectResponse;
}

export async function callAiMatch(
  eventId: string,
  threshold: number,
  selfieBuffers: Array<{ buffer: Buffer; filename: string }>,
): Promise<AiMatchResponse> {
  const form = new FormData();
  form.append('eventId', eventId);
  form.append('threshold', String(threshold));
  for (const s of selfieBuffers) {
    form.append('files', new Blob([s.buffer], { type: 'image/jpeg' }), s.filename);
  }

  const res = await fetch(`${env.AI_SERVICE_URL}/match`, {
    method: 'POST',
    headers,
    body: form,
  });
  if (!res.ok) {
    throw new Error(`AI match failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as AiMatchResponse;
}

export async function callAiCluster(
  eventId: string,
  faces: Array<{ faceId: string; photoId: string; embedding: number[]; quality: number }>,
) {
  const res = await fetch(`${env.AI_SERVICE_URL}/cluster`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, faces, eps: 0.42, minSamples: 1 }),
  });
  if (!res.ok) {
    throw new Error(`AI cluster failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as {
    eventId: string;
    clusters: Array<{
      clusterKey: string;
      representativeFaceId: string;
      faceIds: string[];
      photoIds: string[];
    }>;
  };
}

export async function callAiReindex(
  eventId: string,
  faces: Array<{ faceId: string; photoId: string; embedding: number[] }>,
) {
  const res = await fetch(`${env.AI_SERVICE_URL}/reindex`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, faces }),
  });
  if (!res.ok) {
    throw new Error(`AI reindex failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

export async function callAiFindDuplicates(
  items: Array<{
    photoId: string;
    phash: string;
    blurScore: number;
    exposureScore: number;
    faceCount: number;
    eyesOpen: boolean;
  }>,
) {
  const res = await fetch(`${env.AI_SERVICE_URL}/quality/duplicates`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, maxHammingDistance: 8 }),
  });
  if (!res.ok) {
    throw new Error(`AI duplicate check failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as {
    groups: Array<{ groupKey: string; bestPhotoId: string; photoIds: string[] }>;
    duplicatePhotoIds: string[];
  };
}

export async function callAiHealth(): Promise<{ ok: boolean; details?: unknown }> {
  try {
    const res = await fetch(`${env.AI_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { ok: false };
    return { ok: true, details: await res.json() };
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'AI service healthcheck failed');
    return { ok: false };
  }
}
