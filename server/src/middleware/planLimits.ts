import { NextFunction, Request, Response } from 'express';
import { Studio } from '../modules/studios/studio.model';
import { Event } from '../modules/events/event.model';
import { Plan } from '../modules/subscriptions/plan.model';
import { PlanLimitError } from '../utils/errors';

export async function enforceEventLimit(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const studioId = req.auth?.studioId;
    if (!studioId) return next();

    const studio = await Studio.findById(studioId);
    if (!studio) return next();

    const plan = await Plan.findOne({ code: studio.plan });
    if (!plan || plan.maxEvents < 0) return next();

    const count = await Event.countDocuments({ studioId, status: { $ne: 'archived' } });
    if (count >= plan.maxEvents) {
      throw new PlanLimitError(
        `Your ${plan.name} plan allows up to ${plan.maxEvents} active events. Upgrade to create more.`,
        { current: count, limit: plan.maxEvents, plan: plan.code },
      );
    }
    next();
  } catch (err) {
    next(err);
  }
}

export async function enforceStorageLimit(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const studioId = req.auth?.studioId;
    if (!studioId) return next();

    const studio = await Studio.findById(studioId);
    if (!studio) return next();

    if (studio.storageUsedBytes >= studio.storageLimitBytes) {
      throw new PlanLimitError(
        'Studio storage quota reached. Upgrade your plan or delete unused photos.',
        {
          usedBytes: studio.storageUsedBytes,
          limitBytes: studio.storageLimitBytes,
          plan: studio.plan,
        },
      );
    }
    next();
  } catch (err) {
    next(err);
  }
}
