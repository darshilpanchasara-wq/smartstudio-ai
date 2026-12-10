import { NextFunction, Request, Response } from 'express';
import {
  buildEventQrPosterPdf,
  createEvent,
  deleteStudioEvent,
  duplicateEvent,
  getEventAnalytics,
  getStudioEvent,
  listStudioEvents,
  updateStudioEvent,
} from './event.service';
import { generateEventQrDataUrl } from '../../utils/qr';
import { env } from '../../config/env';

export async function listEventsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const events = await listStudioEvents(req.auth!.studioId!, {
      search: req.query.search as string,
      type: req.query.type as string,
      status: req.query.status as string,
    });
    res.json({ success: true, data: events });
  } catch (err) {
    next(err);
  }
}

export async function createEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await createEvent(req.auth!.studioId!, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: event });
  } catch (err) {
    next(err);
  }
}

export async function getEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await getStudioEvent(req.auth!.studioId!, String(req.params.id));
    res.json({ success: true, data: event });
  } catch (err) {
    next(err);
  }
}

export async function updateEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await updateStudioEvent(req.auth!.studioId!, String(req.params.id), req.body);
    res.json({ success: true, data: event });
  } catch (err) {
    next(err);
  }
}

export async function duplicateEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const copy = await duplicateEvent(req.auth!.studioId!, String(req.params.id), req.auth!.userId);
    res.status(201).json({ success: true, data: copy });
  } catch (err) {
    next(err);
  }
}

export async function deleteEventHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteStudioEvent(req.auth!.studioId!, String(req.params.id), req.auth!.userId);
    res.json({ success: true, message: 'Event deleted' });
  } catch (err) {
    next(err);
  }
}

export async function generateQrHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await getStudioEvent(req.auth!.studioId!, String(req.params.id));
    const portalUrl = `${env.CLIENT_URL}/portal?code=${event.eventCode}`;
    const qrDataUrl = await generateEventQrDataUrl(portalUrl);
    event.qrDataUrl = qrDataUrl;
    await event.save();
    res.json({ success: true, data: { eventCode: event.eventCode, portalUrl, qrDataUrl } });
  } catch (err) {
    next(err);
  }
}

export async function downloadQrPosterHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const pdf = await buildEventQrPosterPdf(req.auth!.studioId!, String(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="event-qr-poster-${req.params.id}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}

export async function eventStatsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getEventAnalytics(req.auth!.studioId!, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
