import { NextFunction, Request, Response, Router } from 'express';
import { authenticate, signSessionJwt } from '../../middleware/auth';
import { requireRole } from '../../middleware/role';
import { Studio } from '../studios/studio.model';
import { User } from '../users/user.model';
import { Event } from '../events/event.model';
import { Photo } from '../photos/photo.model';
import { Payment } from '../payments/payment.model';
import { Plan } from '../subscriptions/plan.model';
import { AuditLog, recordAudit } from '../audit/audit.model';
import { TakedownRequest } from '../clients/takedown.model';
import { GlobalSettings } from './globalSettings.model';
import { NotFoundError } from '../../utils/errors';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get('/analytics', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [
      totalStudios,
      activeStudios,
      totalEvents,
      totalPhotos,
      totalUsers,
      storageAgg,
      revenueAgg,
      pendingTakedowns,
    ] = await Promise.all([
      Studio.countDocuments(),
      Studio.countDocuments({ status: 'active' }),
      Event.countDocuments(),
      Photo.countDocuments(),
      User.countDocuments(),
      Studio.aggregate([{ $group: { _id: null, total: { $sum: '$storageUsedBytes' } } }]),
      Payment.aggregate([
        { $match: { status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$amountInr' } } },
      ]),
      TakedownRequest.countDocuments({ status: 'pending' }),
    ]);

    res.json({
      success: true,
      data: {
        totalStudios,
        activeStudios,
        totalEvents,
        totalPhotos,
        totalUsers,
        storageUsedBytes: storageAgg[0]?.total || 0,
        totalRevenueInr: revenueAgg[0]?.total || 0,
        pendingTakedowns,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/studios', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const studios = await Studio.find().sort({ createdAt: -1 });
    res.json({ success: true, data: studios });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/studios/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status } = req.body as { status: 'active' | 'suspended' | 'pending' };
    const studio = await Studio.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!studio) throw new NotFoundError('Studio not found');
    await recordAudit({
      actorUserId: req.auth!.userId,
      actorRole: 'admin',
      studioId: String(studio._id),
      action: `ADMIN_STUDIO_${status.toUpperCase()}`,
      resourceType: 'Studio',
      resourceId: String(studio._id),
    });
    res.json({ success: true, data: studio });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/studios/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studio = await Studio.findByIdAndDelete(req.params.id);
    if (!studio) throw new NotFoundError('Studio not found');
    await Promise.all([
      Event.deleteMany({ studioId: studio._id }),
      Photo.deleteMany({ studioId: studio._id }),
      User.deleteMany({ studioId: studio._id, role: 'studio' }),
    ]);
    await recordAudit({
      actorUserId: req.auth!.userId,
      actorRole: 'admin',
      action: 'ADMIN_STUDIO_DELETED',
      resourceType: 'Studio',
      resourceId: String(studio._id),
    });
    res.json({ success: true, message: 'Studio deleted' });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/studios/:id/impersonate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studio = await Studio.findById(req.params.id);
    if (!studio) throw new NotFoundError('Studio not found');
    const owner = await User.findById(studio.ownerId);
    if (!owner) throw new NotFoundError('Studio owner not found');

    const token = signSessionJwt({
      userId: String(owner._id),
      uid: owner.uid,
      role: 'studio',
      studioId: String(studio._id),
      impersonatedBy: req.auth!.userId,
    });

    await recordAudit({
      actorUserId: req.auth!.userId,
      actorRole: 'admin',
      studioId: String(studio._id),
      action: 'ADMIN_IMPERSONATE_STUDIO',
      resourceType: 'Studio',
      resourceId: String(studio._id),
    });

    res.json({ success: true, data: { token, studio, user: owner } });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/plans', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await Plan.find().sort({ priceMonthlyInr: 1 });
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/plans', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = await Plan.findOneAndUpdate(
      { code: req.body.code },
      req.body,
      { upsert: true, new: true },
    );
    res.status(201).json({ success: true, data: plan });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/logs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actorUserId', 'name email role')
      .lean();
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await User.find().select('-passwordHash').sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/takedowns', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await TakedownRequest.find()
      .sort({ createdAt: -1 })
      .populate('eventId', 'title eventCode')
      .populate('studioId', 'name')
      .lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/settings', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    let settings = await GlobalSettings.findOne({ key: 'platform' });
    if (!settings) settings = await GlobalSettings.create({ key: 'platform' });
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/settings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await GlobalSettings.findOneAndUpdate(
      { key: 'platform' },
      { $set: req.body },
      { upsert: true, new: true },
    );
    await recordAudit({
      actorUserId: req.auth!.userId,
      actorRole: 'admin',
      action: 'ADMIN_SETTINGS_UPDATED',
      resourceType: 'GlobalSettings',
    });
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
});
