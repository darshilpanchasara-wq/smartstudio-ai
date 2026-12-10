import { NextFunction, Request, Response, Router } from 'express';
import mongoose from 'mongoose';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { PersonCluster } from './personCluster.model';
import { Face } from './face.model';
import { Photo } from '../photos/photo.model';
import { storage } from '../../config/storage';
import { handleClusterEventJob } from '../../jobs/queue';
import { NotFoundError, ValidationError } from '../../utils/errors';

export const peopleRouter = Router({ mergeParams: true });

peopleRouter.use(authenticate, requireStudioAccess);

peopleRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clusters = await PersonCluster.find({
      eventId: req.params.eventId,
      studioId: req.auth!.studioId,
    })
      .populate('representativePhotoId', 'thumbKey previewKey')
      .sort({ 'photoIds.length': -1, createdAt: 1 })
      .lean();

    const mapped = clusters.map((c: any) => ({
      ...c,
      photoCount: c.photoIds?.length || 0,
      avatarUrl: c.representativePhotoId?.thumbKey
        ? storage.getSignedUrl(c.representativePhotoId.thumbKey, 3600)
        : undefined,
    }));

    res.json({ success: true, data: mapped });
  } catch (err) {
    next(err);
  }
});

peopleRouter.post('/cluster', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await handleClusterEventJob({
      eventId: String(req.params.eventId),
      studioId: req.auth!.studioId!,
    });
    res.json({ success: true, data: { clustersCreated: count } });
  } catch (err) {
    next(err);
  }
});

peopleRouter.patch('/:clusterId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { label } = req.body;
    if (!label || typeof label !== 'string') {
      throw new ValidationError('Cluster label is required');
    }
    const updated = await PersonCluster.findOneAndUpdate(
      { _id: req.params.clusterId, eventId: req.params.eventId, studioId: req.auth!.studioId },
      { $set: { label: label.trim() } },
      { new: true },
    );
    if (!updated) throw new NotFoundError('Person cluster not found');
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

peopleRouter.post('/merge', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clusterIds, targetLabel } = req.body as { clusterIds: string[]; targetLabel?: string };
    if (!Array.isArray(clusterIds) || clusterIds.length < 2) {
      throw new ValidationError('At least two clusterIds are required to merge');
    }

    const clusters = await PersonCluster.find({
      _id: { $in: clusterIds },
      eventId: req.params.eventId,
      studioId: req.auth!.studioId,
    });
    if (clusters.length < 2) throw new NotFoundError('Clusters not found');

    const primary = clusters[0];
    const allFaces = Array.from(new Set(clusters.flatMap((c) => c.faceIds)));
    const allPhotos = Array.from(
      new Set(clusters.flatMap((c) => c.photoIds.map((p) => String(p)))),
    ).map((id) => new mongoose.Types.ObjectId(id));

    primary.label = targetLabel?.trim() || primary.label;
    primary.faceIds = allFaces;
    primary.photoIds = allPhotos;
    await primary.save();

    const removeIds = clusters.slice(1).map((c) => c._id);
    await Promise.all([
      Face.updateMany({ clusterId: { $in: removeIds } }, { $set: { clusterId: primary._id } }),
      PersonCluster.deleteMany({ _id: { $in: removeIds } }),
    ]);

    res.json({ success: true, data: primary });
  } catch (err) {
    next(err);
  }
});

peopleRouter.post('/:clusterId/split', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { faceIds, newLabel } = req.body as { faceIds: string[]; newLabel?: string };
    if (!Array.isArray(faceIds) || faceIds.length === 0) {
      throw new ValidationError('faceIds are required to split a cluster');
    }

    const source = await PersonCluster.findOne({
      _id: req.params.clusterId,
      eventId: req.params.eventId,
      studioId: req.auth!.studioId,
    });
    if (!source) throw new NotFoundError('Source cluster not found');

    const splitSet = new Set(faceIds);
    const remainingFaces = source.faceIds.filter((fid) => !splitSet.has(fid));
    const movedFaces = await Face.find({ faceId: { $in: faceIds }, eventId: req.params.eventId });
    if (movedFaces.length === 0) throw new NotFoundError('No matching faces found');

    const movedPhotoIds = Array.from(
      new Set(movedFaces.map((f) => String(f.photoId))),
    ).map((id) => new mongoose.Types.ObjectId(id));

    const newCluster = await PersonCluster.create({
      eventId: source.eventId,
      studioId: source.studioId,
      label: newLabel?.trim() || `${source.label} (Split)`,
      representativeFaceId: movedFaces[0].faceId,
      representativePhotoId: movedFaces[0].photoId,
      faceIds: movedFaces.map((f) => f.faceId),
      photoIds: movedPhotoIds,
    });

    await Face.updateMany({ faceId: { $in: faceIds } }, { $set: { clusterId: newCluster._id } });

    if (remainingFaces.length === 0) {
      await source.deleteOne();
    } else {
      const remFaceDocs = await Face.find({ faceId: { $in: remainingFaces } });
      source.faceIds = remainingFaces;
      source.photoIds = Array.from(new Set(remFaceDocs.map((f) => String(f.photoId)))).map(
        (id) => new mongoose.Types.ObjectId(id),
      );
      await source.save();
    }

    res.status(201).json({ success: true, data: newCluster });
  } catch (err) {
    next(err);
  }
});

peopleRouter.get('/:clusterId/photos', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cluster = await PersonCluster.findOne({
      _id: req.params.clusterId,
      eventId: req.params.eventId,
      studioId: req.auth!.studioId,
    });
    if (!cluster) throw new NotFoundError('Cluster not found');

    const photos = await Photo.find({ _id: { $in: cluster.photoIds } });
    res.json({
      success: true,
      data: photos.map((p) => ({
        ...p.toObject(),
        thumbUrl: storage.getSignedUrl(p.thumbKey, 3600),
        previewUrl: storage.getSignedUrl(p.previewKey, 3600),
      })),
    });
  } catch (err) {
    next(err);
  }
});
