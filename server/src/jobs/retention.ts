import { Event } from '../modules/events/event.model';
import { Photo } from '../modules/photos/photo.model';
import { Face } from '../modules/faces/face.model';
import { Studio } from '../modules/studios/studio.model';
import { storage } from '../config/storage';
import { logger } from '../utils/logger';

export async function runRetentionCleanup(): Promise<number> {
  const now = new Date();
  const expiredEvents = await Event.find({
    expiresAt: { $lt: now },
    status: { $ne: 'archived' },
  }).lean();

  let cleaned = 0;
  for (const evt of expiredEvents) {
    const studio = await Studio.findById(evt.studioId).lean();
    const retentionDays = studio?.settings?.retentionDays ?? 90;
    const graceCutoff = new Date(evt.expiresAt!.getTime() + retentionDays * 86400 * 1000);

    if (now > graceCutoff) {
      const photos = await Photo.find({ eventId: evt._id });
      for (const p of photos) {
        await Promise.all([
          storage.deleteObject(p.storageKey),
          storage.deleteObject(p.thumbKey),
          storage.deleteObject(p.previewKey),
        ]);
      }
      await Promise.all([
        Photo.deleteMany({ eventId: evt._id }),
        Face.deleteMany({ eventId: evt._id }),
        Event.findByIdAndUpdate(evt._id, { status: 'archived' }),
      ]);
      cleaned++;
    }
  }

  if (cleaned > 0) {
    logger.info({ cleaned }, 'Retention cleanup archived expired events');
  }
  return cleaned;
}

export function startRetentionScheduler(): NodeJS.Timeout {
  return setInterval(() => {
    void runRetentionCleanup().catch((err) => logger.error({ err }, 'Retention sweep failed'));
  }, 6 * 3600 * 1000);
}
