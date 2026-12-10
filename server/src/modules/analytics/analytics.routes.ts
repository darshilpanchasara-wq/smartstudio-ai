import { NextFunction, Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { Event } from '../events/event.model';
import { Photo } from '../photos/photo.model';
import { Activity } from './activity.model';
import { Studio } from '../studios/studio.model';
import { SelfieSession } from '../clients/selfieSession.model';
import { TakedownRequest } from '../clients/takedown.model';
import { serializePhoto } from '../photos/photo.service';

export const analyticsRouter = Router();

analyticsRouter.use(authenticate, requireStudioAccess);

analyticsRouter.get('/studio/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studioId = req.auth!.studioId!;

    const [studio, events, recentPhotos, recentActivity, searchCount, pendingTakedowns] =
      await Promise.all([
        Studio.findById(studioId).lean(),
        Event.find({ studioId }).sort({ createdAt: -1 }).lean(),
        Photo.find({ studioId }).sort({ createdAt: -1 }).limit(12),
        Activity.find({ studioId }).sort({ createdAt: -1 }).limit(20).populate('eventId', 'title eventCode').lean(),
        Activity.countDocuments({ studioId, type: 'search' }),
        TakedownRequest.find({ studioId, status: 'pending' })
          .populate('photoId', 'originalName thumbKey')
          .populate('eventId', 'title')
          .lean(),
      ]);

    const totalEvents = events.length;
    const totalPhotos = events.reduce((acc, e) => acc + (e.stats?.photoCount || 0), 0);
    const aiProcessedPhotos = events.reduce((acc, e) => acc + (e.stats?.processedCount || 0), 0);
    const totalDownloads = events.reduce((acc, e) => acc + (e.stats?.downloads || 0), 0);
    const totalFaces = events.reduce((acc, e) => acc + (e.stats?.faceCount || 0), 0);
    const totalViews = events.reduce((acc, e) => acc + (e.stats?.views || 0), 0);

    // Group activity over last 7 days for chart
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400 * 1000);
    const dailyRaw = await Activity.aggregate([
      { $match: { studioId: studio?._id, createdAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            type: '$type',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.day': 1 } },
    ]);

    const byDay: Record<string, { date: string; views: number; searches: number; downloads: number }> = {};
    for (const row of dailyRaw) {
      const d = row._id.day;
      if (!byDay[d]) byDay[d] = { date: d, views: 0, searches: 0, downloads: 0 };
      if (row._id.type === 'view') byDay[d].views += row.count;
      if (row._id.type === 'search') byDay[d].searches += row.count;
      if (row._id.type === 'download') byDay[d].downloads += row.count;
    }

    const recentSessions = await SelfieSession.find({
      eventId: { $in: events.map((e) => e._id) },
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('eventId', 'title eventCode')
      .lean();

    res.json({
      success: true,
      data: {
        stats: {
          totalEvents,
          totalPhotos,
          totalClients: searchCount,
          aiProcessedPhotos,
          totalDownloads,
          totalFaces,
          totalViews,
          storageUsedBytes: studio?.storageUsedBytes || 0,
          storageLimitBytes: studio?.storageLimitBytes || 5 * 1024 * 1024 * 1024,
        },
        recentEvents: events.slice(0, 6),
        recentUploads: recentPhotos.map((p) => serializePhoto(p)),
        recentActivity,
        recentClientSearches: recentSessions,
        pendingTakedowns,
        chartSeries: Object.values(byDay),
      },
    });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.patch('/takedowns/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status } = req.body as { status: 'approved' | 'rejected' };
    const doc = await TakedownRequest.findOne({ _id: req.params.id, studioId: req.auth!.studioId });
    if (!doc) {
      res.status(404).json({ success: false, error: { message: 'Takedown request not found' } });
      return;
    }
    doc.status = status;
    doc.resolvedAt = new Date();
    doc.resolvedBy = req.auth!.userId as any;
    await doc.save();

    if (status === 'approved') {
      await Photo.findByIdAndUpdate(doc.photoId, { hidden: true });
    }
    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});
