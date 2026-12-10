import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  applyPermanentEnhancement,
  bulkUpdatePhotos,
  handleChunkUpload,
  ingestPhotoBuffer,
  ingestPhotoZip,
  listEventPhotos,
  reindexEventFaces,
} from './photo.service';
import { ValidationError } from '../../utils/errors';

const bulkSchema = z.object({
  photoIds: z.array(z.string().min(1)).min(1),
  action: z.enum(['hide', 'unhide', 'feature', 'unfeature', 'delete', 'move']),
  targetEventId: z.string().optional(),
});

export async function uploadPhotosHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
    if (!files.length) throw new ValidationError('No image files uploaded');

    const uploaded = [];
    for (const file of files) {
      const photo = await ingestPhotoBuffer({
        eventId: String(req.params.eventId),
        studioId: req.auth!.studioId!,
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        subEvent: req.body?.subEvent ? String(req.body.subEvent) : undefined,
      });
      uploaded.push(photo);
    }

    res.status(201).json({ success: true, data: uploaded });
  } catch (err) {
    next(err);
  }
}

export async function uploadZipHandler(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new ValidationError('ZIP file required');
    const created = await ingestPhotoZip({
      eventId: String(req.params.eventId),
      studioId: req.auth!.studioId!,
      zipBuffer: req.file.buffer,
    });
    res.status(201).json({ success: true, data: { count: created.length, photos: created } });
  } catch (err) {
    next(err);
  }
}

export async function uploadChunkHandler(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw new ValidationError('Chunk binary required');
    const { uploadId, chunkIndex, totalChunks, originalName } = req.body;
    const result = await handleChunkUpload({
      eventId: String(req.params.eventId),
      studioId: req.auth!.studioId!,
      uploadId: String(uploadId),
      chunkIndex: Number(chunkIndex),
      totalChunks: Number(totalChunks),
      originalName: String(originalName || 'upload.jpg'),
      chunkBuffer: req.file.buffer,
    });
    res.status(result.complete ? 201 : 200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listPhotosHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await listEventPhotos(req.auth!.studioId!, String(req.params.eventId), {
      filter: req.query.filter as string,
      tag: req.query.tag as string,
      search: req.query.search as string,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 48,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function bulkPhotosHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = bulkSchema.parse(req.body);
    const data = await bulkUpdatePhotos(
      req.auth!.studioId!,
      String(req.params.eventId),
      parsed.photoIds,
      parsed.action,
      parsed.targetEventId,
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reindexEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await reindexEventFaces(req.auth!.studioId!, String(req.params.eventId));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function enhancePhotoHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await applyPermanentEnhancement(
      req.auth!.studioId!,
      String(req.params.eventId),
      String(req.params.photoId),
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
