import { NextFunction, Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { Notification } from './notification.model';
import { sendEmail, sendWhatsAppMessage } from './notification.service';

export const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = req.auth!.studioId
      ? { $or: [{ studioId: req.auth!.studioId }, { userId: req.auth!.userId }] }
      : { userId: req.auth!.userId };
    const items = await Notification.find(query).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await Notification.findByIdAndUpdate(req.params.id, { read: true }, { new: true });
    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/mark-all-read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await Notification.updateMany(
      req.auth!.studioId ? { studioId: req.auth!.studioId } : { userId: req.auth!.userId },
      { read: true },
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/send-test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { channel, to, message } = req.body;
    if (channel === 'whatsapp') {
      const r = await sendWhatsAppMessage(to || '+919999999999', message || 'SmartStudio AI gallery ready!');
      res.json({ success: true, data: r });
      return;
    }
    const r = await sendEmail(
      to || req.auth!.email || 'studio@smartstudio.ai',
      'SmartStudio AI Test Notification',
      `<p>${message || 'Your SmartStudio AI notification pipeline is active.'}</p>`,
    );
    res.json({ success: true, data: r });
  } catch (err) {
    next(err);
  }
});
