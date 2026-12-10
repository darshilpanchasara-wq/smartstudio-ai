import { NextFunction, Request, Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import mongoose from 'mongoose';
import { Event } from '../events/event.model';
import { Studio } from '../studios/studio.model';
import { Photo } from '../photos/photo.model';
import { SelfieSession } from './selfieSession.model';
import { TakedownRequest } from './takedown.model';
import { Favourite } from '../favourites/favourite.model';
import { ShareLink } from '../gallery/shareLink.model';
import { Activity } from '../analytics/activity.model';
import { Notification } from '../notifications/notification.model';
import { ProofingSelection } from '../albums/proofing.model';
import { GuestAlert } from './guestAlert.model';
import { StudioLead } from '../studios/lead.model';
import { Payment } from '../payments/payment.model';
import { sendWhatsAppMessage } from '../notifications/notification.service';
import { storage } from '../../config/storage';
import { callAiMatch } from '../../services/aiClient';
import { hashIp, signHdUnlockToken, verifyHdUnlockToken } from '../../utils/crypto';
import { generateToken } from '../../utils/ids';
import { streamPhotosZip } from '../../utils/zip';
import { ingestPhotoBuffer, serializePhoto } from '../photos/photo.service';
import {
  portalAccessLimiter,
  portalMutationLimiter,
  selfieMatchLimiter,
  verifyCaptchaHeader,
} from '../../middleware/rateLimit';
import { optionalAuth } from '../../middleware/auth';
import { emitStudioNotification } from '../../sockets';
import { env } from '../../config/env';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../utils/errors';

const selfieUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
});

export const portalRouter = Router();

/**
 * 0. Public studio showcase: recent public events & non-blurry event photos for homepage slideshow
 */
portalRouter.get('/showcase', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const events = await Event.find({
      status: 'active',
      privacy: 'public',
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    })
      .populate('studioId', 'name branding')
      .sort({ date: -1, createdAt: -1 })
      .limit(6)
      .lean();

    const eventMap = new Map(events.map((e: any) => [String(e._id), e]));
    const eventIds = events.map((e) => e._id);

    const [primaryStudio, photos] = await Promise.all([
      Studio.findOne({ status: 'active' }).select('name phone').lean(),
      Photo.find({
        eventId: { $in: eventIds },
        hidden: false,
        processingStatus: 'done',
        'flags.blurry': { $ne: true },
        'flags.duplicate': { $ne: true },
      })
        .sort({ featured: -1, likesCount: -1, createdAt: -1 })
        .limit(12)
        .lean(),
    ]);

    const slides = photos.map((p: any) => {
      const evt: any = eventMap.get(String(p.eventId));
      const serialized = serializePhoto(p);
      return {
        _id: serialized._id,
        originalName: serialized.originalName,
        previewUrl: serialized.previewUrl,
        thumbUrl: serialized.thumbUrl,
        tags: serialized.tags || [],
        faceCount: serialized.faceCount || 0,
        eventId: String(p.eventId),
        eventTitle: evt?.title || 'Featured Event',
        eventCode: evt?.eventCode || '',
        eventType: evt?.type || 'wedding',
        eventDate: evt?.date,
        studioName: evt?.studioId?.name || 'MURLIDHAR STUDIO',
      };
    });

    res.json({
      success: true,
      data: {
        events: events.map((e: any) => ({
          _id: String(e._id),
          title: e.title,
          type: e.type,
          date: e.date,
          location: e.location,
          eventCode: e.eventCode,
          coverUrl: e.coverUrl,
          studioName: e.studioId?.name || 'MURLIDHAR STUDIO',
          photoCount: e.stats?.photoCount || 0,
        })),
        slides,
        studioContact: {
          name: primaryStudio?.name || 'MURLIDHAR STUDIO',
          ownerName: 'PARMAR GIRISHBHAI',
          phone: primaryStudio?.phone || '+91 98795 98568',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 1. Enter event code + optional password
 */
portalRouter.post('/access', portalAccessLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventCode, password, deviceToken } = req.body as {
      eventCode?: string;
      password?: string;
      deviceToken?: string;
    };
    if (!eventCode) throw new ValidationError('Event code is required');

    const event = await Event.findOne({ eventCode: eventCode.trim().toUpperCase() }).select(
      '+passwordHash',
    );
    if (!event) throw new NotFoundError('No event matches that event code');

    if (event.status === 'archived') {
      throw new ForbiddenError('This event gallery has been archived');
    }
    if (event.expiresAt && event.expiresAt.getTime() < Date.now()) {
      throw new ForbiddenError('This event access code has expired');
    }

    // Brute-force protection on password-protected events
    if (event.lockedUntil && event.lockedUntil.getTime() > Date.now()) {
      throw new ForbiddenError('Too many failed attempts. Please try again in 15 minutes.');
    }

    if (event.privacy === 'password') {
      if (!password) {
        res.status(200).json({
          success: true,
          data: {
            requiresPassword: true,
            eventId: String(event._id),
            title: event.title,
            type: event.type,
            date: event.date,
          },
        });
        return;
      }
      const valid = event.passwordHash ? await bcrypt.compare(password, event.passwordHash) : false;
      if (!valid) {
        event.failedAccessAttempts = (event.failedAccessAttempts || 0) + 1;
        if (event.failedAccessAttempts >= 5) {
          event.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        }
        await event.save();
        throw new UnauthorizedError('Incorrect event password');
      }
      if (event.failedAccessAttempts > 0) {
        event.failedAccessAttempts = 0;
        event.lockedUntil = undefined;
        await event.save();
      }
    }

    const studio = await Studio.findById(event.studioId).lean();
    const ipHash = hashIp(req.ip || '');

    await Activity.create({
      eventId: event._id,
      studioId: event.studioId,
      type: 'view',
      deviceToken,
      ipHash,
    });
    await Event.findByIdAndUpdate(event._id, {
      $inc: { 'stats.views': 1, 'stats.uniqueVisitors': deviceToken ? 1 : 0 },
    });

    const eventObj = event.toObject();
    delete (eventObj as any).passwordHash;

    res.json({
      success: true,
      data: {
        requiresPassword: false,
        event: eventObj,
        studio: studio
          ? {
              name: studio.name,
              branding: studio.branding,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 2. Selfie match (single or multiple selfies for "Find my friends/family")
 * Explicit consent required; selfie bytes and embeddings discarded immediately.
 */
portalRouter.post(
  '/match',
  selfieMatchLimiter,
  verifyCaptchaHeader,
  selfieUpload.array('files', 5),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { eventId, consentAccepted, deviceToken } = req.body;
      if (consentAccepted !== 'true' && consentAccepted !== true) {
        throw new ValidationError('Explicit biometric consent is required before matching');
      }
      const event = await Event.findById(eventId);
      if (!event) throw new NotFoundError('Event not found');

      const files = (req.files as Express.Multer.File[]) || [];
      if (!files.length) throw new ValidationError('Please capture or upload at least one selfie');

      const threshold = Number(req.body.threshold) || event.matchThreshold || 0.4;
      const aiMatch = await callAiMatch(
        String(event._id),
        threshold,
        files.map((f) => ({ buffer: f.buffer, filename: f.originalname })),
      );

      // Immediately clear multer buffer references from memory
      for (const f of files) {
        f.buffer.fill(0);
      }

      const matchedObjectIds = aiMatch.unionPhotoIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      const togetherObjectIds = aiMatch.togetherPhotoIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));

      const photos = await Photo.find({
        _id: { $in: matchedObjectIds },
        eventId: event._id,
        hidden: false,
      }).lean();

      const photoById = new Map(photos.map((p) => [String(p._id), p]));
      const orderedPhotos = aiMatch.unionPhotoIds
        .map((id) => photoById.get(id))
        .filter(Boolean)
        .map((p) => ({
          ...serializePhoto(p, { watermarkPreviewOnly: event.downloadPolicy.watermarkPreviewOnly }),
          confidence: aiMatch.confidenceByPhotoId[String(p!._id)] || 0,
        }));

      const ipHash = hashIp(req.ip || '');
      await Promise.all([
        SelfieSession.create({
          eventId: event._id,
          consentAt: new Date(),
          ipHash,
          matchedPhotoIds: matchedObjectIds,
          togetherPhotoIds: togetherObjectIds,
          matchCount: orderedPhotos.length,
          expiresAt: new Date(Date.now() + env.AI_SELFIE_TTL_SECONDS * 1000),
        }),
        Activity.create({
          eventId: event._id,
          studioId: event.studioId,
          type: 'search',
          deviceToken,
          ipHash,
          metadata: { matchCount: orderedPhotos.length, selfieCount: files.length },
        }),
        Event.findByIdAndUpdate(event._id, { $inc: { 'stats.clientSearches': 1 } }),
      ]);

      res.json({
        success: true,
        data: {
          matchCount: orderedPhotos.length,
          photos: orderedPhotos,
          togetherPhotoIds: aiMatch.togetherPhotoIds,
          selfieDiagnostics: aiMatch.results.map((r) => ({
            selfieIndex: r.selfieIndex,
            qualityOk: r.qualityOk,
            livenessOk: r.livenessOk,
            livenessScore: r.livenessScore,
            warning: r.warning,
            matchCount: r.matches.length,
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * 3. Browse event gallery with filters (all, group, solo, guest, tag, pagination)
 */
portalRouter.get('/gallery/:eventId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) throw new NotFoundError('Event not found');
    if (event.accessScope === 'personal_only') {
      throw new ForbiddenError('This event is configured for Personal-Only selfie access');
    }

    const filter = (req.query.filter as string) || 'all';
    const source = req.query.source as string;
    const tag = req.query.tag as string;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(80, Math.max(1, Number(req.query.limit) || 36));

    const query: Record<string, unknown> = {
      eventId: event._id,
      hidden: false,
      processingStatus: 'done',
    };
    if (filter === 'group') query.faceCount = { $gte: 2 };
    if (filter === 'solo') query.faceCount = 1;
    if (source === 'studio' || source === 'guest') query.source = source;
    if (tag && tag !== 'all') query.tags = tag;

    const [items, total] = await Promise.all([
      Photo.find(query)
        .sort({ featured: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Photo.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: {
        items: items.map((p) =>
          serializePhoto(p, { watermarkPreviewOnly: event.downloadPolicy.watermarkPreviewOnly }),
        ),
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 3b. Guest candid photo upload (separate from official studio photos)
 */
portalRouter.post(
  '/guest-upload/:eventId',
  selfieUpload.array('files', 10),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) throw new NotFoundError('Event not found');
      if (!event.allowGuestUploads) {
        throw new ForbiddenError('Guest candid uploads are disabled for this event');
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (!files.length) throw new ValidationError('No photos selected');
      const guestName = String(req.body.guestName || 'Event Guest').slice(0, 80);

      const uploaded = [];
      for (const file of files) {
        const photo = await ingestPhotoBuffer({
          eventId: String(event._id),
          studioId: String(event.studioId),
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.mimetype,
          source: 'guest',
          uploadedByName: guestName,
        });
        uploaded.push(photo);
      }

      res.status(201).json({ success: true, data: uploaded });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * 3c. Full-screen Venue Live Slideshow feed by eventCode
 */
portalRouter.get('/slideshow/:eventCode', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const event = await Event.findOne({
      eventCode: String(req.params.eventCode).trim().toUpperCase(),
      status: 'active',
    }).lean();
    if (!event) throw new NotFoundError('Event not found');
    if (event.privacy === 'private') {
      throw new ForbiddenError('Slideshow is unavailable for private events');
    }

    const [studio, photos] = await Promise.all([
      Studio.findById(event.studioId).select('name branding').lean(),
      Photo.find({
        eventId: event._id,
        hidden: false,
        processingStatus: 'done',
        'flags.blurry': { $ne: true },
        'flags.duplicate': { $ne: true },
      })
        .sort({ featured: -1, createdAt: -1 })
        .limit(60)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        event: {
          _id: String(event._id),
          title: event.title,
          type: event.type,
          date: event.date,
          location: event.location,
          eventCode: event.eventCode,
          qrDataUrl: event.qrDataUrl,
        },
        studio: studio ? { name: studio.name, branding: studio.branding } : null,
        photos: photos.map((p) => serializePhoto(p)),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 4. Favourites & Collections
 */
portalRouter.get('/favourites/:eventId', optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deviceToken = (req.query.deviceToken as string) || 'anonymous';
    const docs = await Favourite.find({
      eventId: req.params.eventId,
      $or: [{ deviceToken }, ...(req.auth?.userId ? [{ userId: req.auth.userId }] : [])],
    }).lean();

    const allIds = Array.from(new Set(docs.flatMap((d) => d.photoIds.map((p) => String(p)))));
    res.json({ success: true, data: { collections: docs, favouritePhotoIds: allIds } });
  } catch (err) {
    next(err);
  }
});

portalRouter.post('/favourites', optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, photoId, deviceToken, collectionName, action } = req.body as {
      eventId: string;
      photoId: string;
      deviceToken: string;
      collectionName?: string;
      action?: 'add' | 'remove';
    };
    if (!eventId || !photoId || !deviceToken) {
      throw new ValidationError('eventId, photoId, and deviceToken are required');
    }

    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');

    const op =
      action === 'remove'
        ? { $pull: { photoIds: new mongoose.Types.ObjectId(photoId) } }
        : { $addToSet: { photoIds: new mongoose.Types.ObjectId(photoId) } };

    const doc = await Favourite.findOneAndUpdate(
      {
        eventId,
        deviceToken,
        collectionName: collectionName || 'My Favourites',
      },
      {
        ...op,
        $setOnInsert: { userId: req.auth?.userId },
      },
      { upsert: true, new: true },
    );

    if (action !== 'remove') {
      await Activity.create({
        eventId,
        studioId: event.studioId,
        type: 'favourite',
        photoId,
        deviceToken,
      });
    }

    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

portalRouter.post('/like/:photoId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const photo = await Photo.findByIdAndUpdate(
      req.params.photoId,
      { $inc: { likesCount: 1 } },
      { new: true },
    );
    if (!photo) throw new NotFoundError('Photo not found');
    res.json({ success: true, data: { likesCount: photo.likesCount } });
  } catch (err) {
    next(err);
  }
});

/**
 * 5. Download single or ZIP (web or HD resolution)
 */
portalRouter.post('/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, photoIds, resolution, deviceToken, hdUnlockToken } = req.body as {
      eventId: string;
      photoIds: string[];
      resolution?: 'web' | 'hd';
      deviceToken?: string;
      hdUnlockToken?: string;
    };
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');
    if (!event.downloadPolicy.allowDownload) {
      throw new ForbiddenError('Studio has disabled downloads for this event');
    }

    const resChoice = resolution || 'hd';
    if (
      resChoice === 'hd' &&
      event.downloadPolicy.paidHdEnabled &&
      !verifyHdUnlockToken(hdUnlockToken, String(event._id))
    ) {
      throw new ForbiddenError('Valid paid HD unlock token required for full-resolution access');
    }
    const photos = await Photo.find({
      _id: { $in: photoIds },
      eventId,
      hidden: false,
    }).lean();
    if (!photos.length) throw new NotFoundError('No downloadable photos found');

    const usePreview = resChoice === 'web' || event.downloadPolicy.watermarkPreviewOnly;

    await Promise.all([
      Activity.create({
        eventId: event._id,
        studioId: event.studioId,
        type: 'download',
        deviceToken,
        metadata: { count: photos.length, resolution: resChoice },
      }),
      Event.findByIdAndUpdate(event._id, { $inc: { 'stats.downloads': photos.length } }),
    ]);

    if (photos.length === 1 && req.query.mode === 'url') {
      const key = usePreview ? photos[0].previewKey : photos[0].storageKey;
      res.json({
        success: true,
        data: { downloadUrl: storage.getSignedUrl(key, 600), filename: photos[0].originalName },
      });
      return;
    }

    const items = photos.map((p, idx) => ({
      name: `${String(idx + 1).padStart(3, '0')}_${p.originalName}`,
      storageKey: usePreview ? p.previewKey : p.storageKey,
    }));
    await streamPhotosZip(res, `${event.eventCode}-memories.zip`, items);
  } catch (err) {
    next(err);
  }
});

/**
 * 6. Shareable expiring links
 */
portalRouter.post('/share', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, photoIds, expiresInDays, deviceToken } = req.body as {
      eventId: string;
      photoIds: string[];
      expiresInDays?: number;
      deviceToken?: string;
    };
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');
    if (!event.downloadPolicy.allowSharing) {
      throw new ForbiddenError('Sharing is disabled for this event');
    }

    const token = generateToken(12);
    const days = Math.min(30, Math.max(1, Number(expiresInDays) || 7));
    const link = await ShareLink.create({
      eventId,
      photoIds: (photoIds || []).map((id) => new mongoose.Types.ObjectId(id)),
      token,
      expiresAt: new Date(Date.now() + days * 86400 * 1000),
      createdByDevice: deviceToken,
    });

    await Activity.create({
      eventId: event._id,
      studioId: event.studioId,
      type: 'share',
      deviceToken,
      metadata: { count: photoIds?.length || 0 },
    });

    const shareUrl = `${env.CLIENT_URL}/share/${link.token}`;
    res.status(201).json({
      success: true,
      data: {
        token: link.token,
        shareUrl,
        whatsappUrl: `https://wa.me/?text=${encodeURIComponent(`Check out our memories from ${event.title}: ${shareUrl}`)}`,
        expiresAt: link.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

portalRouter.get('/share/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const link = await ShareLink.findOneAndUpdate(
      { token: req.params.token },
      { $inc: { views: 1 } },
      { new: true },
    );
    if (!link) throw new NotFoundError('Shared gallery link has expired or does not exist');

    const [event, photos] = await Promise.all([
      Event.findById(link.eventId).lean(),
      Photo.find({ _id: { $in: link.photoIds }, hidden: false }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        event,
        photos: photos.map((p) => serializePhoto(p)),
        views: link.views,
        expiresAt: link.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 7. Takedown / "Remove my photo" (Right to Erasure)
 */
portalRouter.post('/takedown', portalMutationLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, photoId, requesterName, requesterEmail, reason } = req.body;
    if (!eventId || !photoId || !reason) {
      throw new ValidationError('eventId, photoId, and reason are required');
    }
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');

    const takedown = await TakedownRequest.create({
      eventId,
      studioId: event.studioId,
      photoId,
      requesterName,
      requesterEmail,
      reason,
    });

    await Notification.create({
      studioId: event.studioId,
      channel: 'in_app',
      title: 'Photo Removal Request',
      body: `A guest requested removal of a photo in ${event.title}: "${reason}"`,
      metadata: { takedownId: String(takedown._id), eventId, photoId },
    });
    emitStudioNotification(String(event.studioId), {
      title: 'Photo Removal Request',
      eventId,
    });

    res.status(201).json({ success: true, data: takedown });
  } catch (err) {
    next(err);
  }
});

/**
 * 8. Couple Album Proofing & Retouching Notes
 */
portalRouter.get('/proofing/:eventId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deviceToken = (req.query.deviceToken as string) || 'anonymous';
    const doc = await ProofingSelection.findOne({ eventId: req.params.eventId, deviceToken }).lean();
    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

portalRouter.post('/proofing', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, deviceToken, clientName, clientEmail, items, status } = req.body as {
      eventId: string;
      deviceToken: string;
      clientName?: string;
      clientEmail?: string;
      items: Array<{ photoId: string; note?: string }>;
      status?: 'draft' | 'submitted';
    };
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');
    const maxAllowed = event.proofingLimit || 60;
    if ((items || []).length > maxAllowed) {
      throw new ValidationError(`Album selection limit is ${maxAllowed} photos`);
    }

    const doc = await ProofingSelection.findOneAndUpdate(
      { eventId, deviceToken: deviceToken || 'anonymous' },
      {
        studioId: event.studioId,
        clientName: clientName || 'Couple Selection',
        clientEmail,
        maxAllowed,
        items: (items || []).map((it) => ({
          photoId: new mongoose.Types.ObjectId(it.photoId),
          note: it.note || '',
        })),
        status: status || 'submitted',
        submittedAt: status === 'submitted' ? new Date() : undefined,
      },
      { upsert: true, new: true },
    );

    if (status === 'submitted') {
      await Notification.create({
        studioId: event.studioId,
        channel: 'in_app',
        title: 'Album Proofing Submitted',
        body: `${clientName || 'Couple'} submitted ${items.length} photos with retouching notes for ${event.title}.`,
        metadata: { eventId, proofingId: String(doc._id) },
      });
      emitStudioNotification(String(event.studioId), {
        title: 'Album Proofing Submitted',
        eventId,
      });
    }

    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

/**
 * 9. Guest Pay-to-Unlock HD Gallery Checkout
 */
portalRouter.post('/unlock-hd', portalMutationLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, provider, guestEmail } = req.body as {
      eventId: string;
      provider?: 'razorpay' | 'stripe' | 'mock';
      guestEmail?: string;
    };
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');

    const amountInr = event.downloadPolicy.hdPriceInr || 99;
    const invoiceNumber = `HD-${new Date().getFullYear()}-${generateToken(3).toUpperCase()}`;
    const payment = await Payment.create({
      studioId: event.studioId,
      eventId: event._id,
      type: 'pay_per_download',
      provider: provider || 'mock',
      amountInr,
      currency: 'INR',
      status: 'paid',
      providerOrderId: `ord_hd_${generateToken(5)}`,
      providerPaymentId: `pay_hd_${generateToken(5)}`,
      invoiceNumber,
      description: `HD Gallery Unlock — ${event.title} (${guestEmail || 'Guest'})`,
    });

    res.status(201).json({
      success: true,
      data: {
        hdUnlockToken: signHdUnlockToken(String(event._id)),
        payment,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 10. WhatsApp Live Photo Alerts Subscription
 */
portalRouter.post('/subscribe-alerts', portalMutationLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, phone, guestName } = req.body as {
      eventId: string;
      phone: string;
      guestName?: string;
    };
    if (!eventId || !phone) throw new ValidationError('eventId and WhatsApp phone are required');
    const event = await Event.findById(eventId);
    if (!event) throw new NotFoundError('Event not found');

    const alert = await GuestAlert.findOneAndUpdate(
      { eventId, phone: phone.trim() },
      { studioId: event.studioId, guestName: guestName?.trim() },
      { upsert: true, new: true },
    );

    const wa = await sendWhatsAppMessage(
      phone.trim(),
      `SmartStudio AI: You're subscribed for live photos from ${event.title}! Open anytime: ${env.CLIENT_URL}/portal?code=${event.eventCode}`,
    );

    res.status(201).json({ success: true, data: { alert, delivery: wa } });
  } catch (err) {
    next(err);
  }
});

/**
 * 11. Book Studio Lead Capture Inquiry
 */
portalRouter.post('/inquire', portalMutationLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { eventId, studioId, name, phone, email, eventType, eventDate, message } = req.body;
    if (!name || !phone) throw new ValidationError('Name and phone are required');

    let resolvedStudioId = studioId;
    if (!resolvedStudioId && eventId) {
      const evt = await Event.findById(eventId).lean();
      resolvedStudioId = evt?.studioId;
    }
    if (!resolvedStudioId) {
      const firstStudio = await Studio.findOne().lean();
      resolvedStudioId = firstStudio?._id;
    }
    if (!resolvedStudioId) throw new NotFoundError('Studio not found');

    const lead = await StudioLead.create({
      studioId: resolvedStudioId,
      eventId: eventId || undefined,
      name,
      phone,
      email,
      eventType,
      eventDate,
      message,
    });

    await Notification.create({
      studioId: resolvedStudioId,
      channel: 'in_app',
      title: 'New Booking Inquiry',
      body: `${name} (${phone}) inquired about ${eventType || 'an upcoming event'}.`,
      metadata: { leadId: String(lead._id) },
    });
    emitStudioNotification(String(resolvedStudioId), {
      title: 'New Booking Inquiry',
      name,
    });

    res.status(201).json({ success: true, data: lead });
  } catch (err) {
    next(err);
  }
});
