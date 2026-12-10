import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { storage } from '../config/storage';
import { Photo } from '../modules/photos/photo.model';
import { Face } from '../modules/faces/face.model';
import { Event } from '../modules/events/event.model';
import { PersonCluster } from '../modules/faces/personCluster.model';
import { callAiCluster, callAiDetect, callAiFindDuplicates } from '../services/aiClient';
import { decryptEmbedding, encryptEmbedding } from '../utils/crypto';
import { emitEventProgress, emitLiveEventPhoto } from '../sockets';
import { GuestAlert } from '../modules/clients/guestAlert.model';
import { sendWhatsAppMessage } from '../modules/notifications/notification.service';
import { logger } from '../utils/logger';

export interface ProcessPhotoJobData {
  photoId: string;
  eventId: string;
  studioId: string;
}

export interface ClusterEventJobData {
  eventId: string;
  studioId: string;
}

let photoQueue: Queue<ProcessPhotoJobData> | null = null;
let clusterQueue: Queue<ClusterEventJobData> | null = null;
let redisConn: IORedis | null = null;

async function handleProcessPhotoJob(data: ProcessPhotoJobData): Promise<void> {
  const { photoId, eventId, studioId } = data;
  const photo = await Photo.findById(photoId);
  if (!photo) return;

  try {
    photo.processingStatus = 'processing';
    await photo.save();
    emitEventProgress(eventId, studioId, { photoId, status: 'processing' });

    const buffer = await storage.getBuffer(photo.storageKey);
    const aiResult = await callAiDetect(eventId, photoId, buffer, photo.originalName);

    // Save encrypted face embeddings (AES-256-GCM at rest)
    if (aiResult.faces.length > 0) {
      const faceDocs = aiResult.faces.map((f) => ({
        faceId: f.faceId,
        photoId: photo._id,
        eventId: photo.eventId,
        studioId: photo.studioId,
        bbox: f.bbox,
        encryptedEmbedding: encryptEmbedding(f.embedding),
        embeddingVersion: aiResult.modelVersion,
        quality: f.quality,
        eyesOpen: f.eyesOpen,
        eyeScore: f.eyeScore,
      }));
      await Face.insertMany(faceDocs);
    }

    // Check perceptual hash duplicates within the same event
    let isDuplicate = false;
    let duplicateOfId: mongoose.Types.ObjectId | undefined;
    if (aiResult.phash) {
      const existingPhotos = await Photo.find({
        eventId: photo.eventId,
        _id: { $ne: photo._id },
        phash: { $exists: true, $ne: null },
      })
        .select('_id phash blurScore exposureScore faceCount flags')
        .limit(250)
        .lean();

      if (existingPhotos.length > 0) {
        try {
          const dupCheck = await callAiFindDuplicates([
            {
              photoId: String(photo._id),
              phash: aiResult.phash,
              blurScore: aiResult.blurScore,
              exposureScore: aiResult.exposureScore,
              faceCount: aiResult.faceCount,
              eyesOpen: !aiResult.closedEyesDetected,
            },
            ...existingPhotos.map((p) => ({
              photoId: String(p._id),
              phash: p.phash!,
              blurScore: p.blurScore,
              exposureScore: p.exposureScore,
              faceCount: p.faceCount,
              eyesOpen: !p.flags?.closedEyes,
            })),
          ]);
          if (dupCheck.duplicatePhotoIds.includes(String(photo._id))) {
            isDuplicate = true;
            const grp = dupCheck.groups.find((g) => g.photoIds.includes(String(photo._id)));
            if (grp && grp.bestPhotoId !== String(photo._id)) {
              duplicateOfId = new mongoose.Types.ObjectId(grp.bestPhotoId);
            }
          }
        } catch {
          // Non-fatal if duplicate batch endpoint fails
        }
      }
    }

    const eyesPenalty = aiResult.closedEyesDetected ? -0.2 : 0.2;
    const bestShotScore = Math.max(
      0,
      Math.min(
        1,
        Math.min(1, aiResult.blurScore / 250) * 0.45 +
          aiResult.exposureScore * 0.35 +
          eyesPenalty +
          Math.min(0.2, aiResult.faceCount * 0.05),
      ),
    );

    photo.width = aiResult.width || photo.width;
    photo.height = aiResult.height || photo.height;
    photo.phash = aiResult.phash;
    photo.blurScore = aiResult.blurScore;
    photo.exposureScore = aiResult.exposureScore;
    photo.exposureStatus = aiResult.exposureStatus;
    photo.enhancement = aiResult.enhancement;
    photo.faceCount = aiResult.faceCount;
    photo.tags = aiResult.tags;
    photo.bestShotScore = Number(bestShotScore.toFixed(4));
    photo.flags = {
      duplicate: isDuplicate,
      blurry: aiResult.isBlurry,
      noFace: aiResult.faceCount === 0,
      closedEyes: aiResult.closedEyesDetected,
    };
    if (duplicateOfId) photo.duplicateOfPhotoId = duplicateOfId;
    photo.processingStatus = 'done';
    await photo.save();

    const event = await Event.findByIdAndUpdate(
      eventId,
      {
        $inc: {
          'stats.processedCount': 1,
          'stats.faceCount': aiResult.faceCount,
        },
      },
      { new: true },
    );

    emitEventProgress(eventId, studioId, {
      photoId,
      status: 'done',
      faceCount: aiResult.faceCount,
      tags: aiResult.tags,
      flags: photo.flags,
    });

    if (event?.liveEventMode && !photo.hidden) {
      emitLiveEventPhoto(eventId, {
        photoId: String(photo._id),
        thumbUrl: storage.getSignedUrl(photo.thumbKey, 3600),
        faceCount: photo.faceCount,
        tags: photo.tags,
      });

      const alerts = await GuestAlert.find({ eventId }).limit(20).lean();
      for (const al of alerts) {
        void sendWhatsAppMessage(
          al.phone,
          `New photo added to ${event.title}! Check your matches: ${env.CLIENT_URL}/portal?code=${event.eventCode}`,
        );
      }
    }
  } catch (err) {
    logger.error({ err, photoId, eventId }, 'Photo AI processing failed');
    photo.processingStatus = 'failed';
    photo.processingError = (err as Error).message;
    await photo.save();
    emitEventProgress(eventId, studioId, {
      photoId,
      status: 'failed',
      error: photo.processingError,
    });
  }
}

export async function handleClusterEventJob(data: ClusterEventJobData): Promise<number> {
  const { eventId, studioId } = data;
  const faces = await Face.find({ eventId }).select('+encryptedEmbedding').lean();
  if (faces.length === 0) return 0;

  const payload = faces.map((f) => ({
    faceId: f.faceId,
    photoId: String(f.photoId),
    embedding: decryptEmbedding(f.encryptedEmbedding),
    quality: f.quality,
  }));

  const clusterRes = await callAiCluster(eventId, payload);

  // Preserve existing custom names where representativeFaceId matches
  const existing = await PersonCluster.find({ eventId }).lean();
  const labelByRep = new Map(existing.map((c) => [c.representativeFaceId, c.label]));

  await PersonCluster.deleteMany({ eventId });

  let createdCount = 0;
  for (let i = 0; i < clusterRes.clusters.length; i++) {
    const c = clusterRes.clusters[i];
    const customLabel = labelByRep.get(c.representativeFaceId);
    const repFace = faces.find((f) => f.faceId === c.representativeFaceId);
    const clusterDoc = await PersonCluster.create({
      eventId,
      studioId,
      label: customLabel || `Person ${i + 1}`,
      representativeFaceId: c.representativeFaceId,
      representativePhotoId: repFace?.photoId,
      faceIds: c.faceIds,
      photoIds: c.photoIds.map((pid) => new mongoose.Types.ObjectId(pid)),
    });
    await Face.updateMany({ faceId: { $in: c.faceIds } }, { clusterId: clusterDoc._id });
    createdCount++;
  }

  emitEventProgress(eventId, studioId, { type: 'clusters:updated', count: createdCount });
  return createdCount;
}

export async function initQueues(): Promise<void> {
  if (env.useInMemoryQueue) {
    logger.info('Using in-process async job runner (DEV_IN_MEMORY_QUEUE=true)');
    return;
  }

  try {
    redisConn = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: true });
    await redisConn.connect();

    photoQueue = new Queue<ProcessPhotoJobData>('photo-processing', { connection: redisConn });
    clusterQueue = new Queue<ClusterEventJobData>('face-clustering', { connection: redisConn });

    new Worker<ProcessPhotoJobData>(
      'photo-processing',
      async (job) => {
        await handleProcessPhotoJob(job.data);
      },
      { connection: redisConn, concurrency: 4 },
    );

    new Worker<ClusterEventJobData>(
      'face-clustering',
      async (job) => {
        await handleClusterEventJob(job.data);
      },
      { connection: redisConn, concurrency: 2 },
    );

    logger.info('BullMQ queues and workers connected to Redis');
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Redis unreachable; falling back to in-process queue');
    photoQueue = null;
    clusterQueue = null;
  }
}

export async function enqueuePhotoProcess(data: ProcessPhotoJobData): Promise<void> {
  if (photoQueue) {
    await photoQueue.add('process-photo', data, {
      attempts: 2,
      removeOnComplete: 100,
      removeOnFail: 50,
    });
    return;
  }
  // Run asynchronously in-process without blocking HTTP response
  setImmediate(() => {
    void handleProcessPhotoJob(data);
  });
}

export async function enqueueClusterFaces(data: ClusterEventJobData): Promise<void> {
  if (clusterQueue) {
    await clusterQueue.add('cluster-faces', data, { removeOnComplete: 50 });
    return;
  }
  setImmediate(() => {
    void handleClusterEventJob(data);
  });
}
