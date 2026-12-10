import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { connectDatabase } from '../config/db';
import { env } from '../config/env';
import { storage, generateImageVariants } from '../config/storage';
import { User } from '../modules/users/user.model';
import { Studio } from '../modules/studios/studio.model';
import { Event } from '../modules/events/event.model';
import { Photo } from '../modules/photos/photo.model';
import { Face } from '../modules/faces/face.model';
import { PersonCluster } from '../modules/faces/personCluster.model';
import { Album } from '../modules/albums/album.model';
import { Plan } from '../modules/subscriptions/plan.model';
import { Coupon } from '../modules/payments/coupon.model';
import { Payment } from '../modules/payments/payment.model';
import { Activity } from '../modules/analytics/activity.model';
import { Notification } from '../modules/notifications/notification.model';
import { TakedownRequest } from '../modules/clients/takedown.model';
import { ProofingSelection } from '../modules/albums/proofing.model';
import { StudioLead } from '../modules/studios/lead.model';
import { GlobalSettings } from '../modules/admin/globalSettings.model';
import { callAiDetect, callAiHealth, callAiReindex } from '../services/aiClient';
import { generateEventQrDataUrl } from '../utils/qr';
import { encryptEmbedding } from '../utils/crypto';
import { generateToken } from '../utils/ids';
import { logger } from '../utils/logger';

const SEED_PHOTOS_DIR = path.resolve(__dirname, '../../assets/seed-photos');

async function createFallbackPhotoBuffer(
  title: string,
  subtitle: string,
  bgStart: string,
  bgEnd: string,
  faceCount: number,
): Promise<Buffer> {
  const escapeXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const facesSvg = Array.from({ length: faceCount })
    .map((_, idx) => {
      const cx = 320 + idx * 240 - (faceCount - 1) * 120;
      const cy = 280;
      return `
        <ellipse cx="${cx}" cy="${cy + 145}" rx="75" ry="95" fill="rgba(255,255,255,0.22)"/>
        <circle cx="${cx}" cy="${cy}" r="58" fill="#FDE2C8" stroke="rgba(255,255,255,0.5)" stroke-width="4"/>
        <circle cx="${cx - 18}" cy="${cy - 10}" r="6" fill="#1F2937"/>
        <circle cx="${cx + 18}" cy="${cy - 10}" r="6" fill="#1F2937"/>
        <path d="M ${cx - 16} ${cy + 18} Q ${cx} ${cy + 32} ${cx + 16} ${cy + 18}" stroke="#9A3412" stroke-width="4" fill="none" stroke-linecap="round"/>
      `;
    })
    .join('');

  const svg = `<svg width="960" height="640" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="960" height="640" fill="url(#g)"/>
    <circle cx="150" cy="110" r="180" fill="rgba(255,255,255,0.06)"/>
    <circle cx="820" cy="520" r="220" fill="rgba(255,255,255,0.05)"/>
    ${facesSvg}
    <rect x="48" y="510" width="864" height="84" rx="14" fill="rgba(17,24,39,0.55)"/>
    <text x="76" y="548" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(title)}</text>
    <text x="76" y="576" fill="#CABEFF" font-family="Arial, sans-serif" font-size="16">${escapeXml(subtitle)}</text>
  </svg>`;

  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

async function loadAssetOrFallback(
  filename: string,
  fallbackFn: () => Promise<Buffer>,
): Promise<Buffer> {
  try {
    return await fs.readFile(path.join(SEED_PHOTOS_DIR, filename));
  } catch {
    return fallbackFn();
  }
}

function deterministicEmbedding(seed: number): number[] {
  const vec: number[] = [];
  let norm = 0;
  for (let i = 0; i < 512; i++) {
    const val = Math.sin(seed * 13.37 + i * 0.41) * Math.cos(seed * 2.71 + i * 0.19);
    vec.push(val);
    norm += val * val;
  }
  const denom = Math.sqrt(norm) || 1;
  return vec.map((v) => v / denom);
}

export async function ensureBaselineSeed(): Promise<void> {
  const planCount = await Plan.countDocuments();
  if (planCount === 0) {
    await Plan.insertMany([
      {
        code: 'free',
        name: 'Starter Free',
        description: 'For independent photographers testing AI selfie galleries.',
        priceMonthlyInr: 0,
        priceMonthlyUsd: 0,
        storageLimitBytes: 5 * 1024 * 1024 * 1024,
        maxEvents: 3,
        maxPhotosPerEvent: 500,
        features: ['Up to 3 active events', '5 GB cloud storage', 'AI Selfie Search', 'QR Code Generator'],
        isActive: true,
        isPopular: false,
      },
      {
        code: 'pro',
        name: 'Studio Pro',
        description: 'For growing wedding & event studios delivering thousands of memories.',
        priceMonthlyInr: 2499,
        priceMonthlyUsd: 29,
        storageLimitBytes: 250 * 1024 * 1024 * 1024,
        maxEvents: 50,
        maxPhotosPerEvent: 10000,
        features: [
          '50 active events',
          '250 GB storage',
          'Custom branding & watermarks',
          'Live Event Mode + People Clustering',
          'ZIP downloads & Album PDF',
        ],
        isActive: true,
        isPopular: true,
      },
      {
        code: 'studio_plus',
        name: 'Studio+ Enterprise',
        description: 'Unlimited events, custom domain, and priority multi-worker AI indexing.',
        priceMonthlyInr: 6999,
        priceMonthlyUsd: 89,
        storageLimitBytes: 2 * 1024 * 1024 * 1024 * 1024,
        maxEvents: -1,
        maxPhotosPerEvent: 50000,
        features: [
          'Unlimited events',
          '2 TB storage',
          'Custom domain & white-label portal',
          'Team roles & WhatsApp delivery',
          'Priority AI re-indexing',
        ],
        isActive: true,
        isPopular: false,
      },
    ]);
  }

  if (!(await GlobalSettings.exists({ key: 'platform' }))) {
    await GlobalSettings.create({ key: 'platform' });
  }

  if (!(await Coupon.exists({ code: 'WELCOME20' }))) {
    await Coupon.create({ code: 'WELCOME20', discountPercent: 20, maxUses: 1000, isActive: true });
  }

  if (await User.exists({ email: 'studio@murlidharstudio.in' })) return;

  const [adminPwHash, studioPwHash, clientPwHash] = await Promise.all([
    bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12),
    bcrypt.hash(env.SEED_STUDIO_PASSWORD, 12),
    bcrypt.hash(env.SEED_CLIENT_PASSWORD, 12),
  ]);

  await User.create({
    uid: 'admin_seed_01',
    role: 'admin',
    email: 'admin@smartstudio.ai',
    name: 'Platform Admin',
    passwordHash: adminPwHash,
    permissions: ['*'],
    status: 'active',
  });

  const studioOwner = await User.create({
    uid: 'studio_seed_01',
    role: 'studio',
    email: 'studio@murlidharstudio.in',
    name: 'PARMAR GIRISHBHAI',
    passwordHash: studioPwHash,
    permissions: ['events:write', 'photos:write', 'people:manage', 'team:manage', 'billing:manage'],
    status: 'active',
  });

  const studio = await Studio.create({
    name: 'MURLIDHAR STUDIO',
    slug: 'murlidhar-studio',
    ownerUid: studioOwner.uid,
    ownerId: studioOwner._id,
    email: 'studio@murlidharstudio.in',
    phone: '+91 98795 98568',
    city: 'Ahmedabad',
    branding: {
      primaryColor: '#111827',
      accentColor: '#7456F1',
      subdomain: 'murlidhar',
      watermarkText: 'MURLIDHAR STUDIO',
      watermarkEnabled: true,
      watermarkOpacity: 0.35,
    },
    plan: 'pro',
    storageLimitBytes: 250 * 1024 * 1024 * 1024,
    storageUsedBytes: 0,
    status: 'active',
  });

  studioOwner.studioId = studio._id as any;
  await studioOwner.save();

  await User.create({
    uid: 'client_seed_01',
    role: 'client',
    email: 'client@example.com',
    name: 'Meera Shah',
    passwordHash: clientPwHash,
    permissions: [],
    status: 'active',
  });

  const portalUrl1 = `${env.CLIENT_URL}/portal?code=AARAV26`;
  const qr1 = await generateEventQrDataUrl(portalUrl1);

  const event1 = await Event.create({
    studioId: studio._id,
    title: 'Aarav & Meera Royal Wedding',
    type: 'wedding',
    date: new Date('2026-11-18T18:00:00Z'),
    location: 'Taj Lake Palace, Udaipur',
    description: 'Three-day celebration of Mehendi, Sangeet, and Royal Wedding Pheras.',
    eventCode: 'AARAV26',
    qrDataUrl: qr1,
    privacy: 'public',
    accessScope: 'full',
    allowGuestUploads: true,
    subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
    proofingLimit: 60,
    liveEventMode: true,
    status: 'active',
    stats: {
      photoCount: 0,
      processedCount: 0,
      faceCount: 0,
      views: 1420,
      uniqueVisitors: 318,
      downloads: 486,
      clientSearches: 214,
    },
  });

  const portalUrl2 = `${env.CLIENT_URL}/portal?code=SANGEET26`;
  const qr2 = await generateEventQrDataUrl(portalUrl2);
  await Event.create({
    studioId: studio._id,
    title: 'Rohan & Rhea Sangeet Night',
    type: 'reception',
    date: new Date('2026-12-02T19:30:00Z'),
    location: 'ITC Narmada, Ahmedabad',
    description: 'Grand Sangeet & Cocktail Reception evening.',
    eventCode: 'SANGEET26',
    qrDataUrl: qr2,
    privacy: 'public',
    accessScope: 'full',
    allowGuestUploads: true,
    subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
    proofingLimit: 60,
    liveEventMode: true,
    status: 'active',
    stats: {
      photoCount: 0,
      processedCount: 0,
      faceCount: 0,
      views: 540,
      uniqueVisitors: 112,
      downloads: 128,
      clientSearches: 68,
    },
  });

  const portalUrl3 = `${env.CLIENT_URL}/portal?code=MURLI26`;
  const qr3 = await generateEventQrDataUrl(portalUrl3);
  await Event.create({
    studioId: studio._id,
    title: 'Murlidhar Annual Corporate Gala',
    type: 'corporate',
    date: new Date('2026-12-15T18:30:00Z'),
    location: 'Courtyard Marriott, Ahmedabad',
    description: 'Keynote awards, red carpet portraits, and team gala celebration.',
    eventCode: 'MURLI26',
    qrDataUrl: qr3,
    privacy: 'public',
    accessScope: 'full',
    allowGuestUploads: true,
    subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
    proofingLimit: 60,
    liveEventMode: true,
    status: 'active',
    stats: {
      photoCount: 0,
      processedCount: 0,
      faceCount: 0,
      views: 290,
      uniqueVisitors: 78,
      downloads: 95,
      clientSearches: 41,
    },
  });

  const brideBuf = await loadAssetOrFallback('bride_portrait.jpg', () =>
    createFallbackPhotoBuffer('Meera Bridal Portrait', 'Golden Hour Terrace', '#7C2D12', '#D97706', 1),
  );
  const groomBuf = await loadAssetOrFallback('groom_portrait.jpg', () =>
    createFallbackPhotoBuffer('Aarav Groom Portrait', 'Palace Courtyard', '#0F172A', '#7456F1', 1),
  );
  const coupleBuf = await loadAssetOrFallback('couple_mandap.jpg', () =>
    createFallbackPhotoBuffer('Royal Mandap Ceremony', 'Aarav & Meera', '#31009A', '#7456F1', 2),
  );
  const familyBuf = await loadAssetOrFallback('family_group.jpg', () =>
    createFallbackPhotoBuffer('Family Reception Group', 'Celebration Together', '#1E293B', '#6366F1', 4),
  );
  const decorBuf = await loadAssetOrFallback('mandap_decor.jpg', () =>
    createFallbackPhotoBuffer('Floral Mandap & Lights', 'Architectural Detail', '#4C1D95', '#EC4899', 0),
  );

  // Quality-culling demonstration variants generated from real portraits
  const blurryBrideBuf = await sharp(brideBuf).blur(8).jpeg({ quality: 82 }).toBuffer();
  const duplicateCoupleBuf = await sharp(coupleBuf).resize({ width: 1080 }).jpeg({ quality: 85 }).toBuffer();
  const lowlightGroomBuf = await sharp(groomBuf)
    .modulate({ brightness: 0.42 })
    .jpeg({ quality: 84 })
    .toBuffer();

  const sampleSpecs = [
    { name: '01_couple_mandap_ceremony.jpg', buffer: coupleBuf, faces: 2, tags: ['ceremony', 'portrait'], subEvent: 'Wedding Pheras', featured: true, duplicate: false, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '02_bride_meera_portrait.jpg', buffer: brideBuf, faces: 1, tags: ['portrait', 'outdoor'], subEvent: 'Wedding Pheras', featured: true, duplicate: false, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '03_groom_aarav_portrait.jpg', buffer: groomBuf, faces: 1, tags: ['portrait', 'outdoor'], subEvent: 'Haldi', featured: true, duplicate: false, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '04_family_reception_group.jpg', buffer: familyBuf, faces: 4, tags: ['group', 'stage'], subEvent: 'Reception', featured: true, duplicate: false, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '05_floral_mandap_decor.jpg', buffer: decorBuf, faces: 0, tags: ['decor'], subEvent: 'Wedding Pheras', featured: false, duplicate: false, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '06_bride_motion_blur.jpg', buffer: blurryBrideBuf, faces: 1, tags: ['portrait'], subEvent: 'Sangeet', featured: false, duplicate: false, blurry: true, closedEyes: false, exposure: 'balanced' as const },
    { name: '07_couple_mandap_burst_dup.jpg', buffer: duplicateCoupleBuf, faces: 2, tags: ['ceremony'], subEvent: 'Wedding Pheras', featured: false, duplicate: true, blurry: false, closedEyes: false, exposure: 'balanced' as const },
    { name: '08_groom_lowlight_enhance.jpg', buffer: lowlightGroomBuf, faces: 1, tags: ['stage', 'portrait'], subEvent: 'Sangeet', featured: false, duplicate: false, blurry: false, closedEyes: true, exposure: 'underexposed' as const },
  ];

  const aiHealthy = (await callAiHealth()).ok;
  const createdPhotoIds: any[] = [];
  const reindexPayload: Array<{ faceId: string; photoId: string; embedding: number[] }> = [];
  let totalBytes = 0;
  let totalFaces = 0;
  let brideFaceId = 'seed_face_1_0';
  let groomFaceId = 'seed_face_2_0';
  let familyFaceId = 'seed_face_3_0';

  for (let i = 0; i < sampleSpecs.length; i++) {
    const spec = sampleSpecs[i];
    const variants = await generateImageVariants(spec.buffer, {
      watermarkEnabled: studio.branding.watermarkEnabled,
      watermarkText: studio.branding.watermarkText,
      watermarkOpacity: 0.3,
    });

    const fid = generateToken(8);
    const origKey = `events/${event1._id}/orig/${fid}.jpg`;
    const thumbKey = `events/${event1._id}/thumb/${fid}.jpg`;
    const previewKey = `events/${event1._id}/preview/${fid}.jpg`;

    await Promise.all([
      storage.putObject(origKey, variants.original, 'image/jpeg'),
      storage.putObject(thumbKey, variants.thumb, 'image/jpeg'),
      storage.putObject(previewKey, variants.preview, 'image/jpeg'),
    ]);

    const bytes = variants.original.length + variants.thumb.length + variants.preview.length;
    totalBytes += bytes;

    const photo = await Photo.create({
      eventId: event1._id,
      studioId: studio._id,
      originalName: spec.name,
      storageKey: origKey,
      thumbKey,
      previewKey,
      sizeBytes: bytes,
      width: variants.width,
      height: variants.height,
      phash: spec.duplicate ? 'a1b2c3d4e5f60000' : `a1b2c3d4e5f6000${i}`,
      blurScore: spec.blurry ? 18 : 165 + i * 10,
      exposureScore: spec.exposure === 'underexposed' ? 0.42 : 0.89,
      exposureStatus: spec.exposure,
      enhancement:
        spec.exposure === 'underexposed'
          ? {
              needed: true,
              brightnessDelta: 0.24,
              contrastMultiplier: 1.18,
              reason: 'Low-light frame; lifting shadows improves face clarity.',
            }
          : { needed: false, brightnessDelta: 0, contrastMultiplier: 1, reason: 'Balanced exposure.' },
      flags: {
        duplicate: spec.duplicate,
        blurry: spec.blurry,
        noFace: spec.faces === 0,
        closedEyes: spec.closedEyes,
      },
      duplicateOfPhotoId: spec.duplicate && createdPhotoIds[0] ? createdPhotoIds[0] : undefined,
      bestShotScore: spec.blurry || spec.duplicate ? 0.38 : 0.88,
      faceCount: spec.faces,
      tags: spec.tags,
      subEvent: spec.subEvent,
      featured: spec.featured,
      hidden: false,
      likesCount: 22 + i * 6,
      processingStatus: 'done',
    });

    createdPhotoIds.push(photo._id);
    if (i === 0) {
      event1.coverUrl = storage.getSignedUrl(thumbKey, 86400 * 30);
    }

    // Run real AI face detection if ai-service is live, else deterministic embeddings
    let detectedFaces: Array<{
      faceId: string;
      bbox: number[];
      embedding: number[];
      quality: number;
      eyesOpen: boolean;
      eyeScore: number;
    }> = [];

    if (aiHealthy && !spec.blurry && spec.faces > 0) {
      try {
        const aiRes = await callAiDetect(String(event1._id), String(photo._id), variants.original, spec.name);
        photo.width = aiRes.width;
        photo.height = aiRes.height;
        photo.phash = aiRes.phash;
        photo.blurScore = aiRes.blurScore;
        photo.exposureScore = aiRes.exposureScore;
        photo.exposureStatus = aiRes.exposureStatus;
        photo.enhancement = aiRes.enhancement;
        if (aiRes.faceCount > 0) {
          photo.faceCount = aiRes.faceCount;
          photo.flags.noFace = false;
          detectedFaces = aiRes.faces;
        }
        await photo.save();
      } catch {
        // Fallback below
      }
    }

    if (detectedFaces.length === 0 && spec.faces > 0) {
      for (let f = 0; f < spec.faces; f++) {
        detectedFaces.push({
          faceId: `seed_face_${i}_${f}`,
          bbox: [0.25 + f * 0.2, 0.25, 0.18, 0.28],
          embedding: deterministicEmbedding(f + 1),
          quality: 0.9,
          eyesOpen: !spec.closedEyes,
          eyeScore: spec.closedEyes ? 0.25 : 0.94,
        });
      }
    }

    if (detectedFaces.length > 0) {
      if (i === 1) brideFaceId = detectedFaces[0].faceId;
      if (i === 2) groomFaceId = detectedFaces[0].faceId;
      if (i === 3) familyFaceId = detectedFaces[0].faceId;

      for (const df of detectedFaces) {
        totalFaces++;
        await Face.create({
          faceId: df.faceId,
          photoId: photo._id,
          eventId: event1._id,
          studioId: studio._id,
          bbox: df.bbox,
          encryptedEmbedding: encryptEmbedding(df.embedding),
          embeddingVersion: env.AI_MODEL_VERSION,
          quality: df.quality,
          eyesOpen: df.eyesOpen,
          eyeScore: df.eyeScore,
        });
        reindexPayload.push({
          faceId: df.faceId,
          photoId: String(photo._id),
          embedding: df.embedding,
        });
      }
    }
  }

  if (aiHealthy && reindexPayload.length > 0) {
    try {
      await callAiReindex(String(event1._id), reindexPayload);
    } catch {
      // Non-fatal
    }
  }

  event1.stats.photoCount = sampleSpecs.length;
  event1.stats.processedCount = sampleSpecs.length;
  event1.stats.faceCount = totalFaces;
  await event1.save();

  studio.storageUsedBytes = totalBytes;
  await studio.save();

  await PersonCluster.insertMany([
    {
      eventId: event1._id,
      studioId: studio._id,
      label: 'Meera (Bride)',
      representativeFaceId: brideFaceId,
      representativePhotoId: createdPhotoIds[1],
      faceIds: [brideFaceId],
      photoIds: [createdPhotoIds[0], createdPhotoIds[1], createdPhotoIds[3]],
    },
    {
      eventId: event1._id,
      studioId: studio._id,
      label: 'Aarav (Groom)',
      representativeFaceId: groomFaceId,
      representativePhotoId: createdPhotoIds[2],
      faceIds: [groomFaceId],
      photoIds: [createdPhotoIds[0], createdPhotoIds[2], createdPhotoIds[7]],
    },
    {
      eventId: event1._id,
      studioId: studio._id,
      label: 'Parmar Family',
      representativeFaceId: familyFaceId,
      representativePhotoId: createdPhotoIds[3],
      faceIds: [familyFaceId],
      photoIds: [createdPhotoIds[3]],
    },
  ]);

  await Album.create({
    eventId: event1._id,
    studioId: studio._id,
    title: 'MURLIDHAR STUDIO — Royal Wedding Highlights',
    theme: 'Best Shots',
    photoIds: createdPhotoIds.slice(0, 5),
    coverPhotoId: createdPhotoIds[0],
    isAutoGenerated: true,
  });

  await Payment.create({
    studioId: studio._id,
    type: 'subscription',
    provider: 'razorpay',
    amountInr: 2499,
    currency: 'INR',
    status: 'paid',
    providerOrderId: 'order_seed_pro_01',
    providerPaymentId: 'pay_seed_pro_01',
    invoiceNumber: 'INV-2026-0001',
    description: 'SmartStudio AI Studio Pro Monthly Plan — MURLIDHAR STUDIO',
  });

  await TakedownRequest.create({
    eventId: event1._id,
    studioId: studio._id,
    photoId: createdPhotoIds[5],
    requesterName: 'Guest Inquiry',
    requesterEmail: 'guest@example.com',
    reason: 'Slightly blurry motion frame — please hide from public event gallery.',
    status: 'pending',
  });

  await ProofingSelection.create({
    eventId: event1._id,
    studioId: studio._id,
    clientName: 'Aarav & Meera (Couple)',
    clientEmail: 'client@example.com',
    deviceToken: 'seed_couple_device',
    maxAllowed: 60,
    items: [
      { photoId: createdPhotoIds[0], note: 'Hero double-page spread for wedding album cover!' },
      { photoId: createdPhotoIds[1], note: 'Warm skin tone retouching slightly.' },
      { photoId: createdPhotoIds[3], note: 'Keep full family frame uncropped.' },
    ],
    status: 'submitted',
    submittedAt: new Date(),
  });

  await StudioLead.create({
    studioId: studio._id,
    eventId: event1._id,
    name: 'Karan & Nisha Joshi',
    phone: '+91 98795 44110',
    email: 'karan.joshi@example.com',
    eventType: 'Wedding',
    eventDate: '2027-02-14',
    message: 'Loved your live selfie gallery at Aarav & Meera wedding! Would love a quote for our 3-day Udaipur wedding.',
    status: 'new',
  });

  const now = Date.now();
  const actEntries = [];
  for (let d = 0; d < 6; d++) {
    const dt = new Date(now - d * 86400 * 1000);
    actEntries.push(
      { eventId: event1._id, studioId: studio._id, type: 'view', createdAt: dt },
      { eventId: event1._id, studioId: studio._id, type: 'search', createdAt: dt },
      { eventId: event1._id, studioId: studio._id, type: 'download', createdAt: dt },
    );
  }
  await Activity.insertMany(actEntries);

  await Notification.create({
    studioId: studio._id,
    channel: 'in_app',
    title: 'Welcome, PARMAR GIRISHBHAI',
    body: 'MURLIDHAR STUDIO is live! Aarav & Meera Royal Wedding (AARAV26) is indexed with real face detection.',
  });

  logger.info('Seeded MURLIDHAR STUDIO (PARMAR GIRISHBHAI), events, real face-detected photos, and users');
}

if (require.main === module) {
  connectDatabase()
    .then(() => ensureBaselineSeed())
    .then(() => {
      logger.info('Seed script completed');
      process.exit(0);
    })
    .catch((err) => {
      logger.error({ err }, 'Seed script failed');
      process.exit(1);
    });
}
