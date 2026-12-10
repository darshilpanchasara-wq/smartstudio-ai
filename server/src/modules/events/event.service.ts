import bcrypt from 'bcryptjs';
import { Event } from './event.model';
import { Studio } from '../studios/studio.model';
import { Photo } from '../photos/photo.model';
import { Face } from '../faces/face.model';
import { PersonCluster } from '../faces/personCluster.model';
import { Activity } from '../analytics/activity.model';
import { env } from '../../config/env';
import { NotFoundError } from '../../utils/errors';
import { generateEventCode } from '../../utils/ids';
import { generateEventQrDataUrl, generateQrPosterPdf } from '../../utils/qr';
import { recordAudit } from '../audit/audit.model';

async function uniqueEventCode(): Promise<string> {
  let code = generateEventCode('SS');
  while (await Event.exists({ eventCode: code })) {
    code = generateEventCode('SS');
  }
  return code;
}

export async function listStudioEvents(
  studioId: string,
  filters: { search?: string; type?: string; status?: string },
) {
  const query: Record<string, unknown> = { studioId };
  if (filters.type && filters.type !== 'all') query.type = filters.type;
  if (filters.status && filters.status !== 'all') query.status = filters.status;
  if (filters.search) {
    query.$or = [
      { title: { $regex: filters.search, $options: 'i' } },
      { eventCode: { $regex: filters.search, $options: 'i' } },
      { location: { $regex: filters.search, $options: 'i' } },
    ];
  }
  return Event.find(query).sort({ date: -1, createdAt: -1 });
}

export async function createEvent(studioId: string, actorUserId: string, input: any) {
  const studio = await Studio.findById(studioId);
  if (!studio) throw new NotFoundError('Studio not found');

  const eventCode = await uniqueEventCode();
  const portalUrl = `${env.CLIENT_URL}/portal?code=${eventCode}`;
  const qrDataUrl = await generateEventQrDataUrl(portalUrl);
  const passwordHash =
    input.privacy === 'password' && input.password
      ? await bcrypt.hash(input.password, 10)
      : undefined;

  const event = await Event.create({
    studioId,
    title: input.title,
    type: input.type || 'wedding',
    date: new Date(input.date),
    location: input.location,
    description: input.description,
    eventCode,
    qrDataUrl,
    privacy: input.privacy || 'public',
    accessScope: input.accessScope || 'full',
    allowGuestUploads: input.allowGuestUploads ?? true,
    subEvents: input.subEvents?.length ? input.subEvents : ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
    proofingLimit: input.proofingLimit ?? 60,
    passwordHash,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
    matchThreshold: input.matchThreshold ?? studio.settings.defaultMatchThreshold,
    liveEventMode: input.liveEventMode ?? studio.settings.liveEventMode,
    downloadPolicy: {
      allowDownload: true,
      allowSharing: true,
      allowedResolutions: ['web', 'hd'],
      maxDownloadsPerClient: 500,
      watermarkPreviewOnly: false,
      paidHdEnabled: false,
      hdPriceInr: 99,
      ...(input.downloadPolicy || {}),
    },
    status: 'active',
  });

  await recordAudit({
    actorUserId,
    actorRole: 'studio',
    studioId,
    action: 'EVENT_CREATED',
    resourceType: 'Event',
    resourceId: String(event._id),
    metadata: { title: event.title, eventCode: event.eventCode },
  });

  return event;
}

export async function getStudioEvent(studioId: string, eventId: string) {
  const event = await Event.findOne({ _id: eventId, studioId });
  if (!event) throw new NotFoundError('Event not found');
  return event;
}

export async function updateStudioEvent(studioId: string, eventId: string, input: any) {
  const event = await Event.findOne({ _id: eventId, studioId });
  if (!event) throw new NotFoundError('Event not found');

  if (input.title) event.title = input.title;
  if (input.type) event.type = input.type;
  if (input.date) event.date = new Date(input.date);
  if (input.location !== undefined) event.location = input.location;
  if (input.description !== undefined) event.description = input.description;
  if (input.coverUrl !== undefined) event.coverUrl = input.coverUrl;
  if (input.privacy) event.privacy = input.privacy;
  if (input.accessScope) event.accessScope = input.accessScope;
  if (input.allowGuestUploads !== undefined) event.allowGuestUploads = input.allowGuestUploads;
  if (Array.isArray(input.subEvents)) event.subEvents = input.subEvents;
  if (input.proofingLimit !== undefined) event.proofingLimit = input.proofingLimit;
  if (input.password) event.passwordHash = await bcrypt.hash(input.password, 10);
  if (input.expiresAt !== undefined) {
    event.expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
  }
  if (input.matchThreshold !== undefined) event.matchThreshold = input.matchThreshold;
  if (input.liveEventMode !== undefined) event.liveEventMode = input.liveEventMode;
  if (input.status) event.status = input.status;
  if (input.downloadPolicy) {
    event.downloadPolicy = { ...event.downloadPolicy, ...input.downloadPolicy };
  }

  await event.save();
  return event;
}

export async function duplicateEvent(studioId: string, eventId: string, actorUserId: string) {
  const source = await getStudioEvent(studioId, eventId);
  const eventCode = await uniqueEventCode();
  const portalUrl = `${env.CLIENT_URL}/portal?code=${eventCode}`;
  const qrDataUrl = await generateEventQrDataUrl(portalUrl);

  const copy = await Event.create({
    studioId,
    title: `${source.title} (Copy)`,
    type: source.type,
    date: source.date,
    location: source.location,
    description: source.description,
    eventCode,
    qrDataUrl,
    privacy: source.privacy,
    downloadPolicy: source.downloadPolicy,
    matchThreshold: source.matchThreshold,
    liveEventMode: source.liveEventMode,
    status: 'draft',
  });

  await recordAudit({
    actorUserId,
    actorRole: 'studio',
    studioId,
    action: 'EVENT_DUPLICATED',
    resourceType: 'Event',
    resourceId: String(copy._id),
    metadata: { sourceEventId: eventId },
  });

  return copy;
}

export async function deleteStudioEvent(studioId: string, eventId: string, actorUserId: string) {
  const event = await Event.findOneAndDelete({ _id: eventId, studioId });
  if (!event) throw new NotFoundError('Event not found');

  await Promise.all([
    Photo.deleteMany({ eventId }),
    Face.deleteMany({ eventId }),
    PersonCluster.deleteMany({ eventId }),
  ]);

  await recordAudit({
    actorUserId,
    actorRole: 'studio',
    studioId,
    action: 'EVENT_DELETED',
    resourceType: 'Event',
    resourceId: eventId,
  });
}

export async function buildEventQrPosterPdf(studioId: string, eventId: string): Promise<Buffer> {
  const event = await getStudioEvent(studioId, eventId);
  const studio = await Studio.findById(studioId);
  const portalUrl = `${env.CLIENT_URL}/portal?code=${event.eventCode}`;
  const qrDataUrl = event.qrDataUrl || (await generateEventQrDataUrl(portalUrl));

  return generateQrPosterPdf({
    studioName: studio?.name || 'SmartStudio AI',
    eventTitle: event.title,
    eventDate: event.date.toDateString(),
    eventCode: event.eventCode,
    portalUrl,
    qrDataUrl,
  });
}

export async function getEventAnalytics(studioId: string, eventId: string) {
  const event = await getStudioEvent(studioId, eventId);
  const recentActivity = await Activity.find({ eventId }).sort({ createdAt: -1 }).limit(30).lean();
  const topLiked = await Photo.find({ eventId, hidden: false })
    .sort({ likesCount: -1 })
    .limit(6)
    .select('originalName thumbKey likesCount faceCount tags')
    .lean();

  const hourly = await Activity.aggregate([
    { $match: { eventId: event._id } },
    { $group: { _id: { $hour: '$createdAt' }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return {
    event,
    recentActivity,
    topLiked,
    hourlyActivity: hourly.map((h) => ({ hour: `${h._id}:00`, count: h.count })),
  };
}
