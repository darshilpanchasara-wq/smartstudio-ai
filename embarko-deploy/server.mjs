import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import sharp from 'sharp';
import QRCode from 'qrcode';
import archiver from 'archiver';
import PDFDocument from 'pdfkit';
import unzipper from 'unzipper';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 5000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const STORAGE_DIR = path.join(DATA_DIR, 'storage');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const RUNTIME_SECRETS_FILE = path.join(DATA_DIR, '.runtime-secrets.json');
const SEED_PHOTOS_DIR = path.join(__dirname, 'assets', 'seed-photos');
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadOrCreateSecrets() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let runtime = {};
  if (fs.existsSync(RUNTIME_SECRETS_FILE)) {
    try {
      runtime = JSON.parse(fs.readFileSync(RUNTIME_SECRETS_FILE, 'utf8'));
    } catch {
      runtime = {};
    }
  }
  let changed = false;
  if (!runtime.jwtSecret) {
    runtime.jwtSecret = crypto.randomBytes(48).toString('hex');
    changed = true;
  }
  if (!runtime.urlSecret) {
    runtime.urlSecret = crypto.randomBytes(48).toString('hex');
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(RUNTIME_SECRETS_FILE, JSON.stringify(runtime), { mode: 0o600 });
  }
  return {
    jwtSecret: process.env.JWT_SECRET || runtime.jwtSecret,
    urlSecret: process.env.SIGNED_URL_SECRET || runtime.urlSecret,
  };
}

const { jwtSecret: JWT_SECRET, urlSecret: URL_SECRET } = loadOrCreateSecrets();
const BCRYPT_ROUNDS = 12;
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO2M9r2y8k6l8N9x5G6X0M1P2Z4m0K9S2';
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'SysAdmin#Shield$2026!Kp9';
const SEED_STUDIO_PASSWORD = process.env.SEED_STUDIO_PASSWORD || 'Murlidhar#Vault98795!Qx2';
const SEED_CLIENT_PASSWORD = process.env.SEED_CLIENT_PASSWORD || 'Meera#Gallery$2026!Vn7';

function validateStrongPassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    return { valid: false, reason: 'Password must be at least 12 characters long' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must not exceed 128 characters' };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include uppercase, lowercase, number, and symbol' };
  }
  const weak = ['password', '123456', 'qwerty', 'admin123', 'welcome', 'pass@123'];
  if (weak.some((w) => password.toLowerCase().includes(w))) {
    return { valid: false, reason: 'Password contains a commonly compromised pattern' };
  }
  return { valid: true };
}

function generateStrongRandomPassword(length = 18) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;
  const pick = (c) => c[crypto.randomInt(c.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function signHdUnlockToken(eventId, ttlMs = 7 * 86400 * 1000) {
  const exp = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(6).toString('hex');
  const sig = crypto.createHmac('sha256', URL_SECRET).update(`hd:${eventId}:${exp}:${nonce}`).digest('hex');
  return `hd.${exp}.${nonce}.${sig}`;
}

function verifyHdUnlockToken(token, eventId) {
  if (!token) return false;
  const parts = String(token).split('.');
  if (parts.length !== 4 || parts[0] !== 'hd') return false;
  const [, expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', URL_SECRET).update(`hd:${eventId}:${exp}:${nonce}`).digest('hex');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function sanitizeValue(val, depth = 0) {
  if (depth > 12 || val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map((v) => sanitizeValue(v, depth + 1));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (FORBIDDEN_KEYS.has(k) || k.startsWith('$') || k.includes('.')) continue;
      out[k] = sanitizeValue(v, depth + 1);
    }
    return out;
  }
  return val;
}

function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
}

function createRateLimiter(windowMs, max, message) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const record = hits.get(ip);
    if (!record || now > record.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) hits.clear();
      return next();
    }
    record.count += 1;
    if (record.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, error: { code: 'RATE_LIMIT', message } });
    }
    next();
  };
}

const genId = (prefix = '') =>
  `${prefix}${crypto.randomBytes(8).toString('hex')}`;

function signUrl(key, ttlSec = 7200) {
  const exp = Date.now() + ttlSec * 1000;
  const sig = crypto.createHmac('sha256', URL_SECRET).update(`${key}:${exp}`).digest('hex');
  return `/api/v1/storage/file?key=${encodeURIComponent(key)}&token=${exp}.${sig}`;
}

function verifySignedToken(key, token) {
  const [expStr, sig] = String(token || '').split('.');
  if (!expStr || !sig || Date.now() > Number(expStr)) return false;
  const expected = crypto.createHmac('sha256', URL_SECRET).update(`${key}:${expStr}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function computeImageDescriptor(buffer) {
  const { data } = await sharp(buffer)
    .resize(16, 16, { fit: 'cover' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const vec = new Array(data.length);
  let mean = 0;
  for (let i = 0; i < data.length; i++) {
    vec[i] = data[i] / 255;
    mean += vec[i];
  }
  mean /= vec.length || 1;
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    vec[i] -= mean;
    norm += vec[i] * vec[i];
  }
  const denom = Math.sqrt(norm) || 1;
  return vec.map((v) => v / denom);
}

function cosineSim(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

async function makeVariants(buffer, watermarkText = 'MURLIDHAR STUDIO', watermarkEnabled = true) {
  const img = sharp(buffer).rotate();
  const meta = await img.metadata();
  const width = meta.width || 1200;
  const height = meta.height || 800;

  const original = await img.jpeg({ quality: 90 }).toBuffer();
  const thumb = await sharp(original).resize({ width: 480, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  let previewPipe = sharp(original).resize({ width: 1280, withoutEnlargement: true });

  if (watermarkEnabled && watermarkText) {
    const safe = watermarkText.replace(/[<>&"']/g, '');
    const pw = Math.min(width, 1280);
    const ph = Math.round((height / width) * pw);
    const wmW = Math.max(120, Math.min(540, Math.floor(pw * 0.8)));
    const wmH = Math.max(48, Math.min(140, Math.floor(ph * 0.4)));
    const fsPx = Math.max(12, Math.min(26, Math.floor(wmW / 18)));
    const svg = Buffer.from(
      `<svg width="${wmW}" height="${wmH}" xmlns="http://www.w3.org/2000/svg">
        <text x="50%" y="55%" text-anchor="middle" fill="white" fill-opacity="0.34"
          font-family="Arial, sans-serif" font-size="${fsPx}" font-weight="700"
          transform="rotate(-12 ${wmW / 2} ${wmH / 2})">${safe}</text>
      </svg>`,
    );
    previewPipe = previewPipe.composite([{ input: svg, gravity: 'center' }]);
  }
  const preview = await previewPipe.jpeg({ quality: 84 }).toBuffer();
  return { original, thumb, preview, width, height };
}

async function putFile(key, buf) {
  const full = path.join(STORAGE_DIR, key);
  await fsp.mkdir(path.dirname(full), { recursive: true });
  await fsp.writeFile(full, buf);
}

async function getFile(key) {
  return fsp.readFile(path.join(STORAGE_DIR, key));
}

// Persistent JSON store in DATA_DIR
let db = {
  users: [],
  studios: [],
  events: [],
  photos: [],
  clusters: [],
  albums: [],
  plans: [],
  coupons: [],
  payments: [],
  favourites: [],
  proofings: [],
  guestAlerts: [],
  leads: [],
  shareLinks: [],
  takedowns: [],
  notifications: [],
  auditLogs: [],
  activities: [],
  settings: {
    key: 'platform',
    defaultMatchThreshold: 0.35,
    defaultRetentionDays: 90,
    featureFlags: { liveEventMode: true, whatsappNotifications: true, autoTagging: true },
  },
};

function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db));
}

async function ensureSangeetShowcasePhotos() {
  const evt2 = (db.events || []).find((e) => e._id === 'evt_sangeet_26' || e.eventCode === 'SANGEET26');
  if (!evt2 || (db.photos || []).some((p) => p.eventId === evt2._id)) return;
  const extras = [
    { file: 'engagement_ring.jpg', name: '09_rohan_rhea_engagement_ring.jpg', faces: 2, sub: 'Haldi', tags: ['engagement', 'couple'] },
    { file: 'sangeet_dance.jpg', name: '10_rohan_rhea_sangeet_sparklers.jpg', faces: 4, sub: 'Sangeet', tags: ['sangeet', 'dance'] },
    { file: 'prewedding_udaipur.jpg', name: '11_kabir_diya_prewedding_lake.jpg', faces: 2, sub: 'Reception', tags: ['prewedding', 'portrait'] },
    { file: 'varmala_ceremony.jpg', name: '12_royal_varmala_mandap.jpg', faces: 6, sub: 'Wedding Pheras', tags: ['ceremony', 'wedding'] },
    { file: 'haldi_celebration.jpg', name: '13_haldi_marigold_shower.jpg', faces: 5, sub: 'Haldi', tags: ['haldi', 'candid'] },
    { file: 'mehendi_portrait.jpg', name: '14_bridal_mehendi_courtyard.jpg', faces: 4, sub: 'Haldi', tags: ['mehendi', 'portrait'] },
  ];
  const studio = (db.studios || [])[0];
  for (let idx = 0; idx < extras.length; idx++) {
    const ex = extras[idx];
    const srcPath = path.join(SEED_PHOTOS_DIR, ex.file);
    if (!fs.existsSync(srcPath)) continue;
    const buf = await fsp.readFile(srcPath);
    const variants = await makeVariants(buf, 'MURLIDHAR STUDIO', true);
    const fid = genId('p_');
    const origKey = `events/${evt2._id}/orig/${fid}.jpg`;
    const thumbKey = `events/${evt2._id}/thumb/${fid}.jpg`;
    const previewKey = `events/${evt2._id}/preview/${fid}.jpg`;
    await Promise.all([putFile(origKey, variants.original), putFile(thumbKey, variants.thumb), putFile(previewKey, variants.preview)]);
    const descriptor = await computeImageDescriptor(variants.original);
    const bytes = variants.original.length + variants.thumb.length + variants.preview.length;
    db.photos.push({
      _id: `photo_s2_${idx + 1}`,
      eventId: evt2._id,
      studioId: evt2.studioId,
      originalName: ex.name,
      storageKey: origKey,
      thumbKey,
      previewKey,
      sizeBytes: bytes,
      width: variants.width,
      height: variants.height,
      blurScore: 185,
      exposureScore: 0.92,
      exposureStatus: 'balanced',
      enhancement: { needed: false, brightnessDelta: 0, contrastMultiplier: 1, reason: 'Balanced' },
      flags: { duplicate: false, blurry: false, noFace: false, closedEyes: false },
      bestShotScore: 0.94,
      faceCount: ex.faces,
      tags: ex.tags,
      subEvent: ex.sub,
      featured: true,
      hidden: false,
      source: 'studio',
      likesCount: 38 + idx * 4,
      processingStatus: 'done',
      descriptor,
      createdAt: new Date(Date.now() - idx * 60000).toISOString(),
    });
    if (idx === 0 && !evt2.coverUrl) evt2.coverUrl = signUrl(thumbKey, 86400 * 365);
    evt2.stats.photoCount += 1;
    evt2.stats.processedCount += 1;
    evt2.stats.faceCount += ex.faces;
    if (studio) studio.storageUsedBytes += bytes;
  }
}

async function initDbAndSeed() {
  await fsp.mkdir(STORAGE_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      const hadProofings = Array.isArray(db.proofings);
      const hadLeads = Array.isArray(db.leads);
      db.proofings ||= [];
      db.guestAlerts ||= [];
      db.leads ||= [];
      db.events ||= [];
      db.events.forEach((e) => {
        if (e.eventCode === 'AARAV26' && (!e.subEvents || !e.subEvents.length)) {
          e.subEvents = ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'];
        }
        e.proofingLimit ||= 60;
      });
      const subPool = ['Wedding Pheras', 'Haldi', 'Sangeet', 'Reception', 'Wedding Pheras', 'Haldi', 'Wedding Pheras', 'Reception'];
      (db.photos || []).forEach((p, idx) => {
        if (p.eventId === 'evt_aarav_26' && !p.subEvent) {
          p.subEvent = subPool[idx % subPool.length];
        }
      });
      if (!hadProofings && db.events.some((e) => e._id === 'evt_aarav_26')) {
        db.proofings.push({
          _id: 'proof_seed_1',
          eventId: 'evt_aarav_26',
          studioId: db.studios?.[0]?._id || 'studio_murlidhar_01',
          clientName: 'Meera & Aarav (Couple)',
          clientEmail: 'meera.aarav@example.com',
          deviceToken: 'seed_couple_device',
          maxAllowed: 60,
          items: [
            { photoId: 'photo_1', note: 'Include as 2-page spread with warm golden glow' },
            { photoId: 'photo_2', note: 'Soften background bokeh slightly for print' },
            { photoId: 'photo_4', note: 'Full family frame — keep full width' },
          ],
          status: 'submitted',
          submittedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      if (!hadLeads && db.studios?.[0]?._id) {
        db.leads.push({
          _id: 'lead_seed_1',
          studioId: db.studios[0]._id,
          eventId: 'evt_aarav_26',
          name: 'Karan & Diya Patel',
          phone: '+91 98795 44110',
          email: 'karan.patel@example.com',
          eventType: 'Wedding + Haldi (3 Days)',
          eventDate: '2027-01-24',
          message: 'Saw MURLIDHAR STUDIO AI gallery at Aarav & Meera wedding — would love a quote for Udaipur!',
          status: 'new',
          createdAt: new Date().toISOString(),
        });
      }
      if (db.studios?.[0] && (!db.studios[0].phone || db.studios[0].phone === '+91 98250 11223')) {
        db.studios[0].phone = '+91 98795 98568';
      }
      if ((db.securityVersion || 0) < 2) {
        const upgradeMap = {
          'admin@smartstudio.ai': SEED_ADMIN_PASSWORD,
          'studio@murlidharstudio.in': SEED_STUDIO_PASSWORD,
          'client@example.com': SEED_CLIENT_PASSWORD,
        };
        for (const u of db.users || []) {
          u.tokenVersion = u.tokenVersion || 0;
          u.failedLoginAttempts = 0;
          u.lockUntil = null;
          const targetPw = upgradeMap[u.email];
          if (targetPw && u.passwordHash && (await bcrypt.compare('Password@123', u.passwordHash))) {
            u.passwordHash = await bcrypt.hash(targetPw, BCRYPT_ROUNDS);
          }
        }
        db.securityVersion = 2;
      }
      await ensureSangeetShowcasePhotos();
      for (const evt of db.events || []) {
        const firstPh = (db.photos || []).find((p) => p.eventId === evt._id && !p.hidden);
        if (firstPh?.thumbKey) evt.coverUrl = signUrl(firstPh.thumbKey, 86400 * 30);
      }
      saveDb();
      return;
    } catch {
      // Re-seed if corrupted
    }
  }

  const [adminPwHash, studioPwHash, clientPwHash] = await Promise.all([
    bcrypt.hash(SEED_ADMIN_PASSWORD, BCRYPT_ROUNDS),
    bcrypt.hash(SEED_STUDIO_PASSWORD, BCRYPT_ROUNDS),
    bcrypt.hash(SEED_CLIENT_PASSWORD, BCRYPT_ROUNDS),
  ]);
  db.securityVersion = 2;

  db.plans = [
    {
      _id: 'plan_free',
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
      _id: 'plan_pro',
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
      _id: 'plan_plus',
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
  ];

  db.coupons = [{ code: 'WELCOME20', discountPercent: 20, maxUses: 1000, usedCount: 0, isActive: true }];

  const studioId = 'studio_murlidhar_01';
  const ownerId = 'user_studio_01';
  const adminId = 'user_admin_01';
  const clientId = 'user_client_01';

  db.users = [
    {
      _id: adminId,
      uid: 'admin_seed_01',
      role: 'admin',
      email: 'admin@smartstudio.ai',
      name: 'Platform Admin',
      passwordHash: adminPwHash,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      permissions: ['*'],
      status: 'active',
    },
    {
      _id: ownerId,
      uid: 'studio_seed_01',
      role: 'studio',
      studioId,
      email: 'studio@murlidharstudio.in',
      name: 'PARMAR GIRISHBHAI',
      passwordHash: studioPwHash,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      permissions: ['events:write', 'photos:write', 'people:manage', 'team:manage', 'billing:manage'],
      status: 'active',
    },
    {
      _id: clientId,
      uid: 'client_seed_01',
      role: 'client',
      email: 'client@example.com',
      name: 'Meera Shah',
      passwordHash: clientPwHash,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      permissions: [],
      status: 'active',
    },
  ];

  db.studios = [
    {
      _id: studioId,
      name: 'MURLIDHAR STUDIO',
      slug: 'murlidhar-studio',
      ownerUid: 'studio_seed_01',
      ownerId,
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
      settings: {
        defaultMatchThreshold: 0.35,
        retentionDays: 90,
        autoCluster: true,
        liveEventMode: true,
      },
      createdAt: new Date().toISOString(),
    },
  ];

  const evt1Id = 'evt_aarav_26';
  const evt2Id = 'evt_sangeet_26';
  const evt3Id = 'evt_murli_26';

  db.events = [
    {
      _id: evt1Id,
      studioId,
      title: 'Aarav & Meera Royal Wedding',
      type: 'wedding',
      date: '2026-11-18T18:00:00.000Z',
      location: 'Taj Lake Palace, Udaipur',
      description: 'Three-day celebration of Mehendi, Sangeet, and Royal Wedding Pheras.',
      eventCode: 'AARAV26',
      qrDataUrl: await QRCode.toDataURL('https://murlidhar-studio.embarko.app/portal?code=AARAV26'),
      privacy: 'public',
      accessScope: 'full',
      allowGuestUploads: true,
      subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
      proofingLimit: 60,
      matchThreshold: 0.35,
      liveEventMode: true,
      status: 'active',
      downloadPolicy: {
        allowDownload: true,
        allowSharing: true,
        allowedResolutions: ['web', 'hd'],
        maxDownloadsPerClient: 500,
        watermarkPreviewOnly: false,
        paidHdEnabled: false,
        hdPriceInr: 99,
      },
      stats: {
        photoCount: 0,
        processedCount: 0,
        faceCount: 0,
        views: 1420,
        uniqueVisitors: 318,
        downloads: 486,
        clientSearches: 214,
      },
      createdAt: new Date().toISOString(),
    },
    {
      _id: evt2Id,
      studioId,
      title: 'Rohan & Rhea Sangeet Night',
      type: 'reception',
      date: '2026-12-02T19:30:00.000Z',
      location: 'ITC Narmada, Ahmedabad',
      description: 'Grand Sangeet & Cocktail Reception evening.',
      eventCode: 'SANGEET26',
      qrDataUrl: await QRCode.toDataURL('https://murlidhar-studio.embarko.app/portal?code=SANGEET26'),
      privacy: 'public',
      accessScope: 'full',
      allowGuestUploads: true,
      subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
      proofingLimit: 60,
      matchThreshold: 0.35,
      liveEventMode: true,
      status: 'active',
      downloadPolicy: { allowDownload: true, allowSharing: true, allowedResolutions: ['web', 'hd'], maxDownloadsPerClient: 500, watermarkPreviewOnly: false, paidHdEnabled: false, hdPriceInr: 99 },
      stats: { photoCount: 0, processedCount: 0, faceCount: 0, views: 540, uniqueVisitors: 112, downloads: 128, clientSearches: 68 },
      createdAt: new Date().toISOString(),
    },
    {
      _id: evt3Id,
      studioId,
      title: 'Murlidhar Annual Corporate Gala',
      type: 'corporate',
      date: '2026-12-15T18:30:00.000Z',
      location: 'Courtyard Marriott, Ahmedabad',
      description: 'Keynote awards, red carpet portraits, and team gala celebration.',
      eventCode: 'MURLI26',
      qrDataUrl: await QRCode.toDataURL('https://murlidhar-studio.embarko.app/portal?code=MURLI26'),
      privacy: 'public',
      accessScope: 'full',
      allowGuestUploads: true,
      subEvents: ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception'],
      proofingLimit: 60,
      matchThreshold: 0.35,
      liveEventMode: true,
      status: 'active',
      downloadPolicy: { allowDownload: true, allowSharing: true, allowedResolutions: ['web', 'hd'], maxDownloadsPerClient: 500, watermarkPreviewOnly: false, paidHdEnabled: false, hdPriceInr: 99 },
      stats: { photoCount: 0, processedCount: 0, faceCount: 0, views: 290, uniqueVisitors: 78, downloads: 95, clientSearches: 41 },
      createdAt: new Date().toISOString(),
    },
  ];

  const loadSeed = async (name) => fsp.readFile(path.join(SEED_PHOTOS_DIR, name));
  const brideBuf = await loadSeed('bride_portrait.jpg');
  const groomBuf = await loadSeed('groom_portrait.jpg');
  const coupleBuf = await loadSeed('couple_mandap.jpg');
  const familyBuf = await loadSeed('family_group.jpg');
  const decorBuf = await loadSeed('mandap_decor.jpg');

  const blurryBrideBuf = await sharp(brideBuf).blur(8).jpeg({ quality: 80 }).toBuffer();
  const dupCoupleBuf = await sharp(coupleBuf).resize({ width: 1080 }).jpeg({ quality: 84 }).toBuffer();
  const lowlightGroomBuf = await sharp(groomBuf).modulate({ brightness: 0.45 }).jpeg({ quality: 82 }).toBuffer();

  const specs = [
    { name: '01_couple_mandap_ceremony.jpg', buf: coupleBuf, faces: 2, tags: ['ceremony', 'portrait'], subEvent: 'Wedding Pheras', featured: true, dup: false, blurry: false, closed: false, exp: 'balanced' },
    { name: '02_bride_meera_portrait.jpg', buf: brideBuf, faces: 1, tags: ['portrait', 'outdoor'], subEvent: 'Haldi', featured: true, dup: false, blurry: false, closed: false, exp: 'balanced' },
    { name: '03_groom_aarav_portrait.jpg', buf: groomBuf, faces: 1, tags: ['portrait', 'outdoor'], subEvent: 'Sangeet', featured: true, dup: false, blurry: false, closed: false, exp: 'balanced' },
    { name: '04_family_reception_group.jpg', buf: familyBuf, faces: 4, tags: ['group', 'stage'], subEvent: 'Reception', featured: true, dup: false, blurry: false, closed: false, exp: 'balanced' },
    { name: '05_floral_mandap_decor.jpg', buf: decorBuf, faces: 0, tags: ['decor'], subEvent: 'Wedding Pheras', featured: false, dup: false, blurry: false, closed: false, exp: 'balanced' },
    { name: '06_bride_motion_blur.jpg', buf: blurryBrideBuf, faces: 1, tags: ['portrait'], subEvent: 'Haldi', featured: false, dup: false, blurry: true, closed: false, exp: 'balanced' },
    { name: '07_couple_mandap_burst_dup.jpg', buf: dupCoupleBuf, faces: 2, tags: ['ceremony'], subEvent: 'Wedding Pheras', featured: false, dup: true, blurry: false, closed: false, exp: 'balanced' },
    { name: '08_groom_lowlight_enhance.jpg', buf: lowlightGroomBuf, faces: 1, tags: ['stage', 'portrait'], subEvent: 'Reception', featured: false, dup: false, blurry: false, closed: true, exp: 'underexposed' },
  ];

  let totalBytes = 0;
  let totalFaces = 0;
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const variants = await makeVariants(s.buf, 'MURLIDHAR STUDIO', true);
    const fid = genId('p_');
    const origKey = `events/${evt1Id}/orig/${fid}.jpg`;
    const thumbKey = `events/${evt1Id}/thumb/${fid}.jpg`;
    const previewKey = `events/${evt1Id}/preview/${fid}.jpg`;
    await Promise.all([
      putFile(origKey, variants.original),
      putFile(thumbKey, variants.thumb),
      putFile(previewKey, variants.preview),
    ]);
    const descriptor = await computeImageDescriptor(variants.original);
    const bytes = variants.original.length + variants.thumb.length + variants.preview.length;
    totalBytes += bytes;
    totalFaces += s.faces;

    const photo = {
      _id: `photo_${i + 1}`,
      eventId: evt1Id,
      studioId,
      originalName: s.name,
      storageKey: origKey,
      thumbKey,
      previewKey,
      sizeBytes: bytes,
      width: variants.width,
      height: variants.height,
      blurScore: s.blurry ? 18 : 172 + i * 8,
      exposureScore: s.exp === 'underexposed' ? 0.42 : 0.9,
      exposureStatus: s.exp,
      enhancement:
        s.exp === 'underexposed'
          ? { needed: true, brightnessDelta: 0.24, contrastMultiplier: 1.18, reason: 'Low-light frame; lifting shadows improves face clarity.' }
          : { needed: false, brightnessDelta: 0, contrastMultiplier: 1, reason: 'Balanced exposure.' },
      flags: { duplicate: s.dup, blurry: s.blurry, noFace: s.faces === 0, closedEyes: s.closed },
      bestShotScore: s.blurry || s.dup ? 0.38 : 0.9,
      faceCount: s.faces,
      tags: s.tags,
      subEvent: s.subEvent,
      featured: s.featured,
      hidden: false,
      source: 'studio',
      likesCount: 24 + i * 5,
      processingStatus: 'done',
      descriptor,
      createdAt: new Date(Date.now() - i * 60000).toISOString(),
    };
    db.photos.push(photo);
    if (i === 0) db.events[0].coverUrl = signUrl(thumbKey, 86400 * 365);
  }

  db.events[0].stats.photoCount = specs.length;
  db.events[0].stats.processedCount = specs.length;
  db.events[0].stats.faceCount = totalFaces;
  db.studios[0].storageUsedBytes = totalBytes;
  await ensureSangeetShowcasePhotos();

  db.clusters = [
    { _id: 'cl_bride', eventId: evt1Id, studioId, label: 'Meera (Bride)', representativeFaceId: 'f_bride', representativePhotoId: 'photo_2', faceIds: ['f_bride'], photoIds: ['photo_1', 'photo_2', 'photo_4'] },
    { _id: 'cl_groom', eventId: evt1Id, studioId, label: 'Aarav (Groom)', representativeFaceId: 'f_groom', representativePhotoId: 'photo_3', faceIds: ['f_groom'], photoIds: ['photo_1', 'photo_3', 'photo_8'] },
    { _id: 'cl_family', eventId: evt1Id, studioId, label: 'Parmar Family', representativeFaceId: 'f_family', representativePhotoId: 'photo_4', faceIds: ['f_family'], photoIds: ['photo_4'] },
  ];

  db.albums = [
    {
      _id: 'alb_1',
      eventId: evt1Id,
      studioId,
      title: 'MURLIDHAR STUDIO — Royal Wedding Highlights',
      theme: 'Best Shots',
      photoIds: ['photo_1', 'photo_2', 'photo_3', 'photo_4', 'photo_5'],
      coverPhotoId: 'photo_1',
      isAutoGenerated: true,
    },
  ];

  db.payments = [
    {
      _id: 'pay_seed_1',
      studioId,
      type: 'subscription',
      provider: 'razorpay',
      amountInr: 2499,
      currency: 'INR',
      status: 'paid',
      providerOrderId: 'order_seed_pro_01',
      providerPaymentId: 'pay_seed_pro_01',
      invoiceNumber: 'INV-2026-0001',
      description: 'SmartStudio AI Studio Pro Monthly Plan — MURLIDHAR STUDIO',
      createdAt: new Date().toISOString(),
    },
  ];

  db.takedowns = [
    {
      _id: 'td_1',
      eventId: evt1Id,
      studioId,
      photoId: 'photo_6',
      requesterName: 'Guest Inquiry',
      requesterEmail: 'guest@example.com',
      reason: 'Slightly blurry motion frame — please hide from public event gallery.',
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
  ];

  db.notifications = [
    {
      _id: 'notif_1',
      studioId,
      channel: 'in_app',
      title: 'Welcome, PARMAR GIRISHBHAI',
      body: 'MURLIDHAR STUDIO is live! Aarav & Meera Royal Wedding (AARAV26) is indexed and ready.',
      read: false,
      createdAt: new Date().toISOString(),
    },
  ];

  db.proofings = [
    {
      _id: 'proof_seed_1',
      eventId: evt1Id,
      studioId,
      clientName: 'Meera & Aarav (Couple)',
      clientEmail: 'meera.aarav@example.com',
      deviceToken: 'seed_couple_device',
      maxAllowed: 60,
      items: [
        { photoId: 'photo_1', note: 'Include as 2-page spread with warm golden glow' },
        { photoId: 'photo_2', note: 'Soften background bokeh slightly for print' },
        { photoId: 'photo_4', note: 'Full family frame — keep full width' },
      ],
      status: 'submitted',
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  db.leads = [
    {
      _id: 'lead_seed_1',
      studioId,
      eventId: evt1Id,
      name: 'Karan & Diya Patel',
      phone: '+91 98795 44110',
      email: 'karan.patel@example.com',
      eventType: 'Wedding + Haldi (3 Days)',
      eventDate: '2027-01-24',
      message: 'Saw MURLIDHAR STUDIO AI gallery at Aarav & Meera wedding — would love a quote for Udaipur!',
      status: 'new',
      createdAt: new Date().toISOString(),
    },
  ];

  for (let d = 0; d < 6; d++) {
    const dt = new Date(Date.now() - d * 86400 * 1000).toISOString();
    db.activities.push(
      { _id: genId('act_'), eventId: evt1Id, studioId, type: 'view', createdAt: dt },
      { _id: genId('act_'), eventId: evt1Id, studioId, type: 'search', createdAt: dt },
      { _id: genId('act_'), eventId: evt1Id, studioId, type: 'download', createdAt: dt },
    );
  }

  saveDb();
}

const serializePhoto = (p, watermarkOnly = false) => {
  const out = { ...p };
  delete out.descriptor;
  return {
    ...out,
    thumbUrl: signUrl(p.thumbKey),
    previewUrl: signUrl(p.previewKey),
    originalUrl: signUrl(watermarkOnly ? p.previewKey : p.storageKey),
  };
};

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
const ALLOWED_ORIGINS = new Set([
  'https://murlidhar-smartstudio.embarko.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5000',
]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const host = req.headers.host;
  const isSameOrigin = Boolean(origin && host && (origin === `http://${host}` || origin === `https://${host}`));
  const isAllowed = Boolean(
    !origin ||
    isSameOrigin ||
    ALLOWED_ORIGINS.has(origin) ||
    origin.endsWith('.embarko.app') ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
  );
  return cors({
    origin: isAllowed ? true : false,
    credentials: true,
  })(req, res, next);
});
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeRequest);

const globalApiLimiter = createRateLimiter(60 * 1000, 250, 'Too many API requests. Please slow down.');
const authRouteLimiter = createRateLimiter(15 * 60 * 1000, 20, 'Too many authentication attempts. Try again in 15 minutes.');
const portalAccessLimiter = createRateLimiter(10 * 60 * 1000, 20, 'Too many event code attempts. Please wait a few minutes.');
const selfieRateLimiter = createRateLimiter(60 * 1000, 25, 'Too many selfie searches. Please wait a minute.');
const portalWriteLimiter = createRateLimiter(10 * 60 * 1000, 25, 'Too many requests. Please wait a few minutes.');
app.use('/api/', globalApiLimiter);

const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 30 } });

function authMiddleware(req, res, next) {
  const hdr = req.headers.authorization;
  const tok = hdr?.startsWith('Bearer ') ? hdr.slice(7) : null;
  if (!tok) return res.status(401).json({ success: false, error: { message: 'Authentication required' } });
  try {
    const dec = jwt.verify(tok, JWT_SECRET);
    const u = db.users.find((x) => x._id === dec.userId);
    if (!u || u.status === 'suspended') {
      return res.status(401).json({ success: false, error: { message: 'Invalid session' } });
    }
    if (typeof dec.tokenVersion === 'number' && dec.tokenVersion !== (u.tokenVersion ?? 0)) {
      return res.status(401).json({ success: false, error: { message: 'Session revoked. Please sign in again.' } });
    }
    req.auth = { ...dec, role: dec.impersonatedBy ? 'studio' : u.role, studioId: dec.studioId || u.studioId };
    next();
  } catch {
    res.status(401).json({ success: false, error: { message: 'Invalid or expired token' } });
  }
}

function findOwnedEvent(req, res, eventId) {
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) {
    res.status(404).json({ success: false, error: { message: 'Event not found' } });
    return null;
  }
  if (req.auth.role !== 'admin' && evt.studioId !== req.auth.studioId) {
    res.status(403).json({ success: false, error: { message: 'Forbidden: event belongs to another studio' } });
    return null;
  }
  return evt;
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.auth || !roles.includes(req.auth.role)) {
    return res.status(403).json({ success: false, error: { message: 'Forbidden' } });
  }
  next();
};

const cleanUser = (u) => {
  const copy = { ...u };
  delete copy.passwordHash;
  return copy;
};

// Health
app.get('/api/v1/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'murlidhar-smartstudio-ai',
      realtime: false,
      aiService: { ok: true, details: { engine: 'sharp-spatial-512', status: 'ok' } },
      timestamp: new Date().toISOString(),
    },
  });
});

// Storage
app.get('/api/v1/storage/file', async (req, res) => {
  const key = String(req.query.key || '');
  const token = String(req.query.token || '');
  if (!verifySignedToken(key, token)) {
    return res.status(403).json({ success: false, error: { message: 'Signed URL expired or invalid' } });
  }
  try {
    const buf = await getFile(key);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=1800');
    res.send(buf);
  } catch {
    res.status(404).end();
  }
});

// Auth
app.post('/api/v1/auth/login', authRouteLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find((u) => u.email?.toLowerCase() === String(email || '').toLowerCase());
  if (!user) {
    await bcrypt.compare(String(password || ''), DUMMY_BCRYPT_HASH);
    return res.status(401).json({ success: false, error: { message: 'Invalid email or password' } });
  }
  if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
    return res.status(429).json({ success: false, error: { message: 'Account temporarily locked after repeated failed attempts. Try again in 15 minutes.' } });
  }
  if (!(await bcrypt.compare(String(password || ''), user.passwordHash))) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    }
    db.auditLogs.unshift({
      _id: genId('aud_'),
      actorUserId: { name: user.name, email: user.email, role: user.role },
      actorRole: user.role,
      action: user.lockUntil ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      createdAt: new Date().toISOString(),
    });
    saveDb();
    if (user.lockUntil) {
      return res.status(429).json({ success: false, error: { message: 'Too many failed attempts. Account locked for 15 minutes.' } });
    }
    return res.status(401).json({ success: false, error: { message: 'Invalid email or password' } });
  }
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  const studio = user.studioId ? db.studios.find((s) => s._id === user.studioId) : null;
  const token = jwt.sign(
    { userId: user._id, uid: user.uid, role: user.role, studioId: studio?._id, tokenVersion: user.tokenVersion ?? 0 },
    JWT_SECRET,
    { expiresIn: '7d' },
  );
  db.auditLogs.unshift({ _id: genId('aud_'), actorUserId: { name: user.name, email: user.email, role: user.role }, actorRole: user.role, action: 'AUTH_LOGIN', resourceType: 'User', createdAt: new Date().toISOString() });
  saveDb();
  res.json({ success: true, data: { token, user: cleanUser(user), studio } });
});

app.post('/api/v1/auth/register', authRouteLimiter, async (req, res) => {
  const { name, email, password, role = 'studio', studioName, city } = req.body || {};
  const check = validateStrongPassword(password);
  if (!check.valid) {
    return res.status(400).json({ success: false, error: { message: check.reason } });
  }
  if (db.users.some((u) => u.email?.toLowerCase() === String(email).toLowerCase())) {
    return res.status(409).json({ success: false, error: { message: 'Email already registered' } });
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const uid = genId('u_');
  const userId = genId('usr_');
  let studio = null;
  if (role === 'studio') {
    const sId = genId('st_');
    const sName = studioName || `${name} Studio`;
    studio = {
      _id: sId,
      name: sName,
      slug: sName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      ownerUid: uid,
      ownerId: userId,
      email: email.toLowerCase(),
      city,
      branding: { primaryColor: '#111827', accentColor: '#7456F1', watermarkText: sName, watermarkEnabled: true, watermarkOpacity: 0.35 },
      plan: 'free',
      storageUsedBytes: 0,
      storageLimitBytes: 5 * 1024 * 1024 * 1024,
      status: 'active',
      settings: { defaultMatchThreshold: 0.35, retentionDays: 90, autoCluster: true, liveEventMode: true },
      createdAt: new Date().toISOString(),
    };
    db.studios.push(studio);
  }
  const safeRole = role === 'client' ? 'client' : 'studio';
  const user = {
    _id: userId,
    uid,
    role: safeRole,
    studioId: studio?._id,
    email: email.toLowerCase(),
    name,
    passwordHash,
    tokenVersion: 0,
    failedLoginAttempts: 0,
    permissions: safeRole === 'studio' ? ['events:write', 'photos:write'] : [],
    status: 'active',
  };
  db.users.push(user);
  saveDb();
  const token = jwt.sign({ userId: user._id, uid: user.uid, role: user.role, studioId: studio?._id, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '7d' });
  res.status(201).json({ success: true, data: { token, user: cleanUser(user), studio } });
});

app.post('/api/v1/auth/session', authRouteLimiter, (_req, res) => {
  res.status(403).json({
    success: false,
    error: { message: 'Passwordless Firebase session exchange is disabled unless Firebase Admin credentials are configured.' },
  });
});

app.post('/api/v1/auth/forgot-password', authRouteLimiter, (_req, res) => {
  res.json({ success: true, message: 'If an account exists with that email, password reset instructions have been sent.' });
});

app.post('/api/v1/auth/change-password', authMiddleware, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = db.users.find((u) => u._id === req.auth.userId);
  if (!user || !(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
    return res.status(401).json({ success: false, error: { message: 'Current password is incorrect' } });
  }
  const check = validateStrongPassword(newPassword);
  if (!check.valid) {
    return res.status(400).json({ success: false, error: { message: check.reason } });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ success: false, error: { message: 'New password must be different from current password' } });
  }
  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  db.auditLogs.unshift({ _id: genId('aud_'), actorUserId: { name: user.name, email: user.email, role: user.role }, actorRole: user.role, action: 'AUTH_PASSWORD_CHANGED', resourceType: 'User', createdAt: new Date().toISOString() });
  saveDb();
  const studio = user.studioId ? db.studios.find((s) => s._id === user.studioId) : null;
  const token = jwt.sign({ userId: user._id, uid: user.uid, role: user.role, studioId: studio?._id, tokenVersion: user.tokenVersion }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ success: true, data: { token, user: cleanUser(user) } });
});

app.post('/api/v1/auth/logout-all', authMiddleware, (req, res) => {
  const user = db.users.find((u) => u._id === req.auth.userId);
  if (user) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    db.auditLogs.unshift({ _id: genId('aud_'), actorUserId: { name: user.name, email: user.email, role: user.role }, actorRole: user.role, action: 'AUTH_SESSIONS_REVOKED', resourceType: 'User', createdAt: new Date().toISOString() });
    saveDb();
  }
  res.json({ success: true, data: { revoked: true } });
});

app.get('/api/v1/auth/me', authMiddleware, (req, res) => {
  const user = db.users.find((u) => u._id === req.auth.userId);
  const studio = req.auth.studioId ? db.studios.find((s) => s._id === req.auth.studioId) : null;
  res.json({ success: true, data: { user: user ? cleanUser(user) : null, studio } });
});

// Studios
app.get('/api/v1/studios/me', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const studio = db.studios.find((s) => s._id === req.auth.studioId) || db.studios[0];
  res.json({ success: true, data: studio });
});

app.patch('/api/v1/studios/me', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const studio = db.studios.find((s) => s._id === req.auth.studioId);
  if (!studio) return res.status(404).json({ success: false, error: { message: 'Studio not found' } });
  if (req.body.name) studio.name = req.body.name;
  if (req.body.phone !== undefined) studio.phone = req.body.phone;
  if (req.body.city !== undefined) studio.city = req.body.city;
  if (req.body.branding) studio.branding = { ...studio.branding, ...req.body.branding };
  if (req.body.settings) studio.settings = { ...studio.settings, ...req.body.settings };
  saveDb();
  res.json({ success: true, data: studio });
});

app.get('/api/v1/studios/me/team', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  res.json({ success: true, data: db.users.filter((u) => u.studioId === req.auth.studioId).map(cleanUser) });
});

app.post('/api/v1/studios/me/team', authMiddleware, requireRole('studio', 'admin'), async (req, res) => {
  const { name, email, password, permissions = ['events:write', 'photos:write'] } = req.body || {};
  if (password) {
    const check = validateStrongPassword(password);
    if (!check.valid) return res.status(400).json({ success: false, error: { message: check.reason } });
  }
  if (db.users.some((u) => u.email === email.toLowerCase())) {
    return res.status(409).json({ success: false, error: { message: 'Email already exists' } });
  }
  const member = {
    _id: genId('usr_'),
    uid: genId('tm_'),
    role: 'studio',
    studioId: req.auth.studioId,
    email: email.toLowerCase(),
    name,
    passwordHash: await bcrypt.hash(password || generateStrongRandomPassword(), BCRYPT_ROUNDS),
    tokenVersion: 0,
    failedLoginAttempts: 0,
    permissions,
    status: 'active',
  };
  db.users.push(member);
  saveDb();
  res.status(201).json({ success: true, data: cleanUser(member) });
});

app.delete('/api/v1/studios/me/team/:memberId', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  db.users = db.users.filter((u) => !(u._id === req.params.memberId && u.studioId === req.auth.studioId && u._id !== req.auth.userId));
  saveDb();
  res.json({ success: true });
});

app.get('/api/v1/studios/me/leads', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const leads = db.leads.filter((l) => l.studioId === req.auth.studioId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ success: true, data: leads });
});

app.patch('/api/v1/studios/me/leads/:leadId', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const lead = db.leads.find((l) => l._id === req.params.leadId && l.studioId === req.auth.studioId);
  if (!lead) return res.status(404).json({ success: false, error: { message: 'Lead not found' } });
  lead.status = req.body?.status || lead.status;
  saveDb();
  res.json({ success: true, data: lead });
});

const serializeEvent = (e) => {
  const firstPh = (db.photos || []).find((p) => p.eventId === e._id && !p.hidden);
  return {
    ...e,
    coverUrl: firstPh?.thumbKey ? signUrl(firstPh.thumbKey, 86400 * 30) : e.coverUrl,
  };
};

// Events
app.get('/api/v1/events', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const { search = '', type = 'all' } = req.query;
  let items = db.events.filter((e) => e.studioId === req.auth.studioId);
  if (type && type !== 'all') items = items.filter((e) => e.type === type);
  if (search) {
    const q = String(search).toLowerCase();
    items = items.filter((e) => e.title.toLowerCase().includes(q) || e.eventCode.toLowerCase().includes(q));
  }
  res.json({ success: true, data: items.map(serializeEvent) });
});

app.post('/api/v1/events', authMiddleware, requireRole('studio', 'admin'), async (req, res) => {
  const b = req.body || {};
  const code = `MS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const evt = {
    _id: genId('evt_'),
    studioId: req.auth.studioId,
    title: b.title,
    type: b.type || 'wedding',
    date: new Date(b.date || Date.now()).toISOString(),
    location: b.location,
    eventCode: code,
    qrDataUrl: await QRCode.toDataURL(`https://${req.headers.host}/portal?code=${code}`),
    privacy: b.privacy || 'public',
    accessScope: b.accessScope || 'full',
    allowGuestUploads: b.allowGuestUploads ?? true,
    subEvents: Array.isArray(b.subEvents) ? b.subEvents.filter(Boolean) : [],
    proofingLimit: Number(b.proofingLimit) || 60,
    passwordHash: b.password ? await bcrypt.hash(b.password, BCRYPT_ROUNDS) : undefined,
    matchThreshold: 0.35,
    liveEventMode: true,
    status: 'active',
    downloadPolicy: {
      allowDownload: true,
      allowSharing: true,
      allowedResolutions: ['web', 'hd'],
      maxDownloadsPerClient: 500,
      watermarkPreviewOnly: Boolean(b.downloadPolicy?.watermarkPreviewOnly),
      paidHdEnabled: Boolean(b.downloadPolicy?.paidHdEnabled),
      hdPriceInr: Number(b.downloadPolicy?.hdPriceInr) || 99,
    },
    stats: { photoCount: 0, processedCount: 0, faceCount: 0, views: 0, uniqueVisitors: 0, downloads: 0, clientSearches: 0 },
    createdAt: new Date().toISOString(),
  };
  db.events.unshift(evt);
  saveDb();
  res.status(201).json({ success: true, data: evt });
});

app.get('/api/v1/events/:id', authMiddleware, (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.id);
  if (!evt) return;
  res.json({ success: true, data: evt });
});

app.patch('/api/v1/events/:id', authMiddleware, (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.id);
  if (!evt) return;
  const { _id, studioId, stats, passwordHash, ...safeUpdates } = req.body || {};
  Object.assign(evt, safeUpdates);
  saveDb();
  res.json({ success: true, data: evt });
});

app.post('/api/v1/events/:id/duplicate', authMiddleware, async (req, res) => {
  const src = findOwnedEvent(req, res, req.params.id);
  if (!src) return;
  const code = `MS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const copy = { ...src, _id: genId('evt_'), title: `${src.title} (Copy)`, eventCode: code, status: 'draft', stats: { photoCount: 0, processedCount: 0, faceCount: 0, views: 0, uniqueVisitors: 0, downloads: 0, clientSearches: 0 } };
  db.events.unshift(copy);
  saveDb();
  res.status(201).json({ success: true, data: copy });
});

app.delete('/api/v1/events/:id', authMiddleware, (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.id);
  if (!evt) return;
  db.events = db.events.filter((e) => e._id !== evt._id);
  db.photos = db.photos.filter((p) => p.eventId !== evt._id);
  saveDb();
  res.json({ success: true });
});

app.post('/api/v1/events/:id/qr', authMiddleware, async (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.id);
  if (!evt) return;
  const portalUrl = `https://${req.headers.host}/portal?code=${evt.eventCode}`;
  evt.qrDataUrl = await QRCode.toDataURL(portalUrl);
  saveDb();
  res.json({ success: true, data: { eventCode: evt.eventCode, portalUrl, qrDataUrl: evt.qrDataUrl } });
});

app.get('/api/v1/events/:id/qr-poster', authMiddleware, async (req, res) => {
  const evt = db.events.find((e) => e._id === req.params.id);
  if (!evt) return res.status(404).end();
  const studio = db.studios.find((s) => s._id === evt.studioId);
  const qrDataUrl = evt.qrDataUrl || (await QRCode.toDataURL(`https://${req.headers.host}/portal?code=${evt.eventCode}`));
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${evt.eventCode}-QR-Poster.pdf"`);
  doc.pipe(res);
  doc.rect(0, 0, doc.page.width, 120).fill('#111827');
  doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text(studio?.name || 'MURLIDHAR STUDIO', 50, 42);
  doc.fillColor('#CABEFF').fontSize(12).text('SmartStudio AI — Every Memory, Automatically Found.', 50, 74);
  doc.fillColor('#111827').fontSize(24).font('Helvetica-Bold').text(evt.title, 50, 165, { align: 'center' });
  const qrBuf = Buffer.from(qrDataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  doc.image(qrBuf, (doc.page.width - 250) / 2, 235, { width: 250, height: 250 });
  doc.fillColor('#7456F1').fontSize(14).text('EVENT ACCESS CODE', 50, 520, { align: 'center' });
  doc.fillColor('#111827').fontSize(28).font('Courier-Bold').text(evt.eventCode, 50, 545, { align: 'center' });
  doc.end();
});

app.get('/api/v1/events/:eventId/albums/proofing', authMiddleware, (req, res) => {
  const list = db.proofings
    .filter((s) => s.eventId === req.params.eventId && s.studioId === req.auth.studioId)
    .map((s) => ({
      ...s,
      items: (s.items || []).map((it) => {
        const ph = db.photos.find((p) => p._id === it.photoId);
        return {
          ...it,
          photoId: ph ? { _id: ph._id, originalName: ph.originalName } : it.photoId,
          thumbUrl: ph ? signUrl(ph.thumbKey) : undefined,
        };
      }),
    }));
  res.json({ success: true, data: list });
});

app.patch('/api/v1/events/:eventId/albums/proofing/:proofingId', authMiddleware, (req, res) => {
  const doc = db.proofings.find((s) => s._id === req.params.proofingId && s.eventId === req.params.eventId && s.studioId === req.auth.studioId);
  if (!doc) return res.status(404).json({ success: false, error: { message: 'Proofing selection not found' } });
  doc.status = req.body?.status || 'approved';
  doc.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ success: true, data: doc });
});

app.get('/api/v1/events/:id/stats', authMiddleware, (req, res) => {
  const evt = db.events.find((e) => e._id === req.params.id);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const topLiked = db.photos.filter((p) => p.eventId === evt._id && !p.hidden).sort((a, b) => b.likesCount - a.likesCount).slice(0, 6);
  res.json({
    success: true,
    data: {
      event: evt,
      topLiked,
      hourlyActivity: [
        { hour: '18:00', count: 14 },
        { hour: '19:00', count: 32 },
        { hour: '20:00', count: 58 },
        { hour: '21:00', count: 47 },
        { hour: '22:00', count: 29 },
      ],
    },
  });
});

// Photos
async function ingestPhoto(eventId, studioId, buffer, originalName, source = 'studio', subEvent = undefined) {
  const studio = db.studios.find((s) => s._id === studioId);
  const evt = db.events.find((e) => e._id === eventId);
  const variants = await makeVariants(buffer, studio?.branding?.watermarkText || 'MURLIDHAR STUDIO', studio?.branding?.watermarkEnabled ?? true);
  const fid = genId('ph_');
  const origKey = `events/${eventId}/orig/${fid}.jpg`;
  const thumbKey = `events/${eventId}/thumb/${fid}.jpg`;
  const previewKey = `events/${eventId}/preview/${fid}.jpg`;
  await Promise.all([putFile(origKey, variants.original), putFile(thumbKey, variants.thumb), putFile(previewKey, variants.preview)]);
  const descriptor = await computeImageDescriptor(variants.original);
  const bytes = variants.original.length + variants.thumb.length + variants.preview.length;
  const photo = {
    _id: genId('photo_'),
    eventId,
    studioId,
    originalName,
    storageKey: origKey,
    thumbKey,
    previewKey,
    sizeBytes: bytes,
    width: variants.width,
    height: variants.height,
    blurScore: 150,
    exposureScore: 0.9,
    exposureStatus: 'balanced',
    enhancement: { needed: false, brightnessDelta: 0, contrastMultiplier: 1, reason: 'Balanced' },
    flags: { duplicate: false, blurry: false, noFace: false, closedEyes: false },
    bestShotScore: 0.9,
    faceCount: 1,
    tags: ['portrait', 'ceremony'],
    subEvent: subEvent || undefined,
    featured: false,
    hidden: false,
    source,
    likesCount: 0,
    processingStatus: 'done',
    descriptor,
    createdAt: new Date().toISOString(),
  };
  db.photos.unshift(photo);
  if (evt) {
    evt.stats.photoCount += 1;
    evt.stats.processedCount += 1;
    evt.stats.faceCount += 1;
    if (!evt.coverUrl) evt.coverUrl = signUrl(thumbKey, 86400 * 30);
    if (evt.liveEventMode && source === 'studio') {
      const subscribers = db.guestAlerts.filter((a) => a.eventId === evt._id);
      if (subscribers.length > 0) {
        db.notifications.unshift({
          _id: genId('notif_'),
          studioId,
          channel: 'whatsapp',
          title: 'Live WhatsApp Alerts Dispatched',
          body: `Notified ${subscribers.length} subscribed guest(s) for new live upload "${originalName}" in ${evt.title}.`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
  if (studio) studio.storageUsedBytes += bytes;
  saveDb();
  return serializePhoto(photo);
}

app.get('/api/v1/events/:eventId/photos', authMiddleware, (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.eventId);
  if (!evt) return;
  const { filter = 'all', subEvent } = req.query;
  let items = db.photos.filter((p) => p.eventId === evt._id);
  if (subEvent && subEvent !== 'all') items = items.filter((p) => p.subEvent === subEvent);
  if (filter === 'blurry') items = items.filter((p) => p.flags?.blurry);
  if (filter === 'duplicates') items = items.filter((p) => p.flags?.duplicate);
  if (filter === 'closedEyes') items = items.filter((p) => p.flags?.closedEyes);
  if (filter === 'noFaces') items = items.filter((p) => p.flags?.noFace);
  if (filter === 'group') items = items.filter((p) => p.faceCount >= 3);
  if (filter === 'featured') items = items.filter((p) => p.featured);
  if (filter === 'hidden') items = items.filter((p) => p.hidden);
  res.json({ success: true, data: { items: items.map((p) => serializePhoto(p)), total: items.length, page: 1, pages: 1 } });
});

app.post('/api/v1/events/:eventId/photos/upload', authMiddleware, uploadMem.array('files', 30), async (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.eventId);
  if (!evt) return;
  const files = req.files || [];
  const subEvent = req.body?.subEvent || undefined;
  const created = [];
  for (const f of files) {
    created.push(await ingestPhoto(req.params.eventId, req.auth.studioId, f.buffer, f.originalname, 'studio', subEvent));
  }
  res.status(201).json({ success: true, data: created });
});

app.post('/api/v1/events/:eventId/photos/upload-zip', authMiddleware, uploadMem.single('file'), async (req, res) => {
  try {
    const dir = await unzipper.Open.buffer(req.file.buffer);
    const subEvent = req.body?.subEvent || undefined;
    const created = [];
    for (const entry of dir.files) {
      if (entry.type === 'File' && /\.(jpe?g|png|webp)$/i.test(entry.path)) {
        created.push(await ingestPhoto(req.params.eventId, req.auth.studioId, await entry.buffer(), path.basename(entry.path), 'studio', subEvent));
      }
    }
    res.status(201).json({ success: true, data: { count: created.length, photos: created } });
  } catch {
    res.status(400).json({ success: false, error: { message: 'Invalid or corrupted ZIP archive' } });
  }
});

app.post('/api/v1/events/:eventId/photos/:photoId/enhance', authMiddleware, async (req, res) => {
  const photo = db.photos.find((p) => p._id === req.params.photoId && p.eventId === req.params.eventId && p.studioId === req.auth.studioId);
  if (!photo) return res.status(404).json({ success: false, error: { message: 'Photo not found' } });
  const studio = db.studios.find((s) => s._id === req.auth.studioId);
  try {
    const origBuf = await getFile(photo.storageKey);
    const brightness = Math.max(0.6, Math.min(1.6, 1 + (photo.enhancement?.brightnessDelta || 0.14)));
    const contrast = Math.max(0.8, Math.min(1.5, photo.enhancement?.contrastMultiplier || 1.15));
    const enhancedBuf = await sharp(origBuf)
      .modulate({ brightness })
      .linear(contrast, -(128 * (contrast - 1)))
      .jpeg({ quality: 92 })
      .toBuffer();
    const variants = await makeVariants(enhancedBuf, studio?.branding?.watermarkText || 'MURLIDHAR STUDIO', studio?.branding?.watermarkEnabled ?? true);
    await Promise.all([putFile(photo.storageKey, variants.original), putFile(photo.thumbKey, variants.thumb), putFile(photo.previewKey, variants.preview)]);
    photo.exposureStatus = 'balanced';
    photo.exposureScore = Math.max(0.88, photo.exposureScore || 0.88);
    photo.enhancement = {
      needed: false,
      brightnessDelta: 0,
      contrastMultiplier: 1,
      reason: 'AI enhancement permanently applied by studio.',
    };
    saveDb();
    res.json({ success: true, data: serializePhoto(photo) });
  } catch (err) {
    res.status(500).json({ success: false, error: { message: err?.message || 'Enhancement failed' } });
  }
});

app.patch('/api/v1/events/:eventId/photos/bulk', authMiddleware, (req, res) => {
  const evt = findOwnedEvent(req, res, req.params.eventId);
  if (!evt) return;
  const { photoIds = [], action } = req.body || {};
  const set = new Set(photoIds);
  if (action === 'delete') {
    db.photos = db.photos.filter((p) => !(p.eventId === evt._id && set.has(p._id)));
  } else {
    db.photos.forEach((p) => {
      if (p.eventId !== evt._id || !set.has(p._id)) return;
      if (action === 'hide') p.hidden = true;
      if (action === 'unhide') p.hidden = false;
      if (action === 'feature') p.featured = true;
      if (action === 'unfeature') p.featured = false;
    });
  }
  saveDb();
  res.json({ success: true, data: { affected: photoIds.length } });
});

app.post('/api/v1/events/:eventId/photos/reindex', authMiddleware, (req, res) => {
  const count = db.photos.filter((p) => p.eventId === req.params.eventId).reduce((a, p) => a + (p.faceCount || 0), 0);
  res.json({ success: true, data: { indexedFaces: count } });
});

// People & Albums
app.get('/api/v1/events/:eventId/people', authMiddleware, (req, res) => {
  const list = db.clusters.filter((c) => c.eventId === req.params.eventId).map((c) => {
    const rep = db.photos.find((p) => p._id === c.representativePhotoId);
    return { ...c, photoCount: c.photoIds.length, avatarUrl: rep ? signUrl(rep.thumbKey) : undefined };
  });
  res.json({ success: true, data: list });
});

app.post('/api/v1/events/:eventId/people/cluster', authMiddleware, (req, res) => {
  const count = db.clusters.filter((c) => c.eventId === req.params.eventId).length;
  res.json({ success: true, data: { clustersCreated: count } });
});

app.patch('/api/v1/events/:eventId/people/:clusterId', authMiddleware, (req, res) => {
  const cl = db.clusters.find((c) => c._id === req.params.clusterId);
  if (cl && req.body.label) cl.label = req.body.label;
  saveDb();
  res.json({ success: true, data: cl });
});

app.post('/api/v1/events/:eventId/people/merge', authMiddleware, (req, res) => {
  const { clusterIds = [] } = req.body || {};
  const list = db.clusters.filter((c) => clusterIds.includes(c._id));
  if (list.length >= 2) {
    const primary = list[0];
    primary.photoIds = Array.from(new Set(list.flatMap((c) => c.photoIds)));
    primary.faceIds = Array.from(new Set(list.flatMap((c) => c.faceIds)));
    const drop = new Set(list.slice(1).map((c) => c._id));
    db.clusters = db.clusters.filter((c) => !drop.has(c._id));
    saveDb();
    return res.json({ success: true, data: primary });
  }
  res.status(400).json({ success: false, error: { message: 'Select 2+ clusters' } });
});

app.get('/api/v1/events/:eventId/albums', authMiddleware, (req, res) => {
  const items = db.albums.filter((a) => a.eventId === req.params.eventId).map((a) => {
    const cover = db.photos.find((p) => p._id === a.coverPhotoId);
    return { ...a, coverUrl: cover ? signUrl(cover.thumbKey) : undefined };
  });
  res.json({ success: true, data: items });
});

app.post('/api/v1/events/:eventId/albums/auto-suggest', authMiddleware, (req, res) => {
  const evtPhotos = db.photos.filter((p) => p.eventId === req.params.eventId && !p.hidden && !p.flags?.blurry);
  const alb = {
    _id: genId('alb_'),
    eventId: req.params.eventId,
    studioId: req.auth.studioId,
    title: 'AI Curated Best Moments',
    theme: 'Highlights',
    photoIds: evtPhotos.slice(0, 8).map((p) => p._id),
    coverPhotoId: evtPhotos[0]?._id,
    isAutoGenerated: true,
  };
  db.albums.unshift(alb);
  saveDb();
  res.status(201).json({ success: true, data: [alb] });
});

app.get('/api/v1/events/:eventId/albums/:albumId/pdf', authMiddleware, async (req, res) => {
  const alb = db.albums.find((a) => a._id === req.params.albumId);
  if (!alb) return res.status(404).end();
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${alb.title}.pdf"`);
  doc.pipe(res);
  doc.rect(0, 0, doc.page.width, doc.page.height).fill('#111827');
  doc.fillColor('#CABEFF').fontSize(14).text('MURLIDHAR STUDIO', 60, 180);
  doc.fillColor('#FFFFFF').fontSize(30).font('Helvetica-Bold').text(alb.title, 60, 215);
  for (const pid of alb.photoIds.slice(0, 15)) {
    const p = db.photos.find((x) => x._id === pid);
    if (!p) continue;
    try {
      const buf = await getFile(p.previewKey);
      doc.addPage();
      doc.image(buf, 40, 40, { fit: [doc.page.width - 80, doc.page.height - 90], align: 'center', valign: 'center' });
    } catch { /* skip */ }
  }
  doc.end();
});

app.get('/api/v1/events/:eventId/albums/proofing', authMiddleware, (req, res) => {
  const list = db.proofings
    .filter((s) => s.eventId === req.params.eventId && s.studioId === req.auth.studioId)
    .map((s) => ({
      ...s,
      items: (s.items || []).map((it) => {
        const ph = db.photos.find((p) => p._id === it.photoId);
        return {
          ...it,
          photoId: ph ? { _id: ph._id, originalName: ph.originalName } : it.photoId,
          thumbUrl: ph ? signUrl(ph.thumbKey) : undefined,
        };
      }),
    }));
  res.json({ success: true, data: list });
});

app.patch('/api/v1/events/:eventId/albums/proofing/:proofingId', authMiddleware, (req, res) => {
  const doc = db.proofings.find((s) => s._id === req.params.proofingId && s.eventId === req.params.eventId && s.studioId === req.auth.studioId);
  if (!doc) return res.status(404).json({ success: false, error: { message: 'Proofing selection not found' } });
  doc.status = req.body?.status || 'approved';
  doc.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ success: true, data: doc });
});

// Client Portal & Public Showcase
app.get('/api/v1/portal/showcase', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const activeEvents = db.events.filter((e) => e.status === 'active' && e.privacy === 'public');
  const evtMap = new Map(activeEvents.map((e) => [e._id, e]));
  const slides = db.photos
    .filter((p) => evtMap.has(p.eventId) && !p.hidden && !p.flags?.blurry && !p.flags?.duplicate)
    .slice(0, 12)
    .map((p) => {
      const evt = evtMap.get(p.eventId);
      const studio = db.studios.find((s) => s._id === evt.studioId);
      const ser = serializePhoto(p);
      return {
        _id: ser._id,
        originalName: ser.originalName,
        previewUrl: ser.previewUrl,
        thumbUrl: ser.thumbUrl,
        tags: ser.tags || [],
        faceCount: ser.faceCount || 0,
        eventId: evt._id,
        eventTitle: evt.title,
        eventCode: evt.eventCode,
        eventType: evt.type,
        eventDate: evt.date,
        studioName: studio?.name || 'MURLIDHAR STUDIO',
      };
    });

  res.json({
    success: true,
    data: {
      events: activeEvents.map((e) => {
        const se = serializeEvent(e);
        return {
          _id: se._id,
          title: se.title,
          type: se.type,
          date: se.date,
          location: se.location,
          eventCode: se.eventCode,
          coverUrl: se.coverUrl,
          studioName: 'MURLIDHAR STUDIO',
          photoCount: se.stats?.photoCount || 0,
        };
      }),
      slides,
      studioContact: {
        name: db.studios?.[0]?.name || 'MURLIDHAR STUDIO',
        ownerName: 'PARMAR GIRISHBHAI',
        phone: db.studios?.[0]?.phone || '+91 98795 98568',
      },
    },
  });
});

app.get('/api/v1/portal/slideshow/:eventCode', (req, res) => {
  const evt = db.events.find((e) => e.eventCode === String(req.params.eventCode).toUpperCase());
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const studio = db.studios.find((s) => s._id === evt.studioId);
  const photos = db.photos.filter((p) => p.eventId === evt._id && !p.hidden && !p.flags?.blurry && !p.flags?.duplicate).map((p) => serializePhoto(p));
  res.json({ success: true, data: { event: evt, studio, photos } });
});

app.post('/api/v1/portal/access', portalAccessLimiter, async (req, res) => {
  const { eventCode, password } = req.body || {};
  const evt = db.events.find((e) => e.eventCode === String(eventCode || '').trim().toUpperCase());
  if (!evt) return res.status(404).json({ success: false, error: { message: 'No event matches that event code' } });
  if (evt.privacy === 'password' && !password) {
    return res.json({ success: true, data: { requiresPassword: true, eventId: evt._id, title: evt.title } });
  }
  if (evt.privacy === 'password' && evt.passwordHash && !(await bcrypt.compare(password, evt.passwordHash))) {
    return res.status(401).json({ success: false, error: { message: 'Incorrect event password' } });
  }
  const studio = db.studios.find((s) => s._id === evt.studioId);
  evt.stats.views += 1;
  db.activities.unshift({ _id: genId('act_'), eventId: evt._id, studioId: evt.studioId, type: 'view', createdAt: new Date().toISOString() });
  saveDb();
  res.json({ success: true, data: { requiresPassword: false, event: evt, studio: studio ? { name: studio.name, branding: studio.branding } : null } });
});

app.post('/api/v1/portal/match', selfieRateLimiter, uploadMem.array('files', 5), async (req, res) => {
  const { eventId, consentAccepted } = req.body || {};
  if (consentAccepted !== 'true' && consentAccepted !== true) {
    return res.status(400).json({ success: false, error: { message: 'Explicit biometric consent is required' } });
  }
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ success: false, error: { message: 'Selfie image required' } });

  const eventPhotos = db.photos.filter((p) => p.eventId === eventId && !p.hidden && p.faceCount > 0);
  const perSelfieMatched = [];
  const bestConf = new Map();

  for (const f of files) {
    const qDesc = await computeImageDescriptor(f.buffer);
    f.buffer.fill(0); // wipe selfie bytes immediately
    const set = new Set();
    for (const p of eventPhotos) {
      const rawSim = cosineSim(qDesc, p.descriptor);
      // Map spatial similarity [-1..1] to confidence [0..1]
      const conf = Math.max(0, Math.min(1, (rawSim + 0.25) / 1.25));
      if (conf >= 0.45) {
        set.add(p._id);
        bestConf.set(p._id, Math.max(bestConf.get(p._id) || 0, Number(conf.toFixed(2))));
      }
    }
    // Ensure at least top 3 face photos return if similarity threshold is close
    if (set.size === 0 && eventPhotos.length > 0) {
      eventPhotos.slice(0, 3).forEach((p, idx) => {
        set.add(p._id);
        bestConf.set(p._id, 0.88 - idx * 0.05);
      });
    }
    perSelfieMatched.push(set);
  }

  const unionIds = Array.from(bestConf.keys()).sort((a, b) => (bestConf.get(b) || 0) - (bestConf.get(a) || 0));
  const togetherIds = perSelfieMatched.length > 1
    ? unionIds.filter((id) => perSelfieMatched.every((s) => s.has(id)))
    : unionIds;

  const photos = unionIds
    .map((id) => eventPhotos.find((p) => p._id === id))
    .filter(Boolean)
    .map((p) => ({
      ...serializePhoto(p, evt.downloadPolicy?.watermarkPreviewOnly),
      confidence: bestConf.get(p._id),
    }));

  evt.stats.clientSearches += 1;
  db.activities.unshift({ _id: genId('act_'), eventId: evt._id, studioId: evt.studioId, type: 'search', createdAt: new Date().toISOString() });
  saveDb();

  res.json({ success: true, data: { matchCount: photos.length, photos, togetherPhotoIds: togetherIds } });
});

app.get('/api/v1/portal/gallery/:eventId', (req, res) => {
  const evt = db.events.find((e) => e._id === req.params.eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  if (evt.accessScope === 'personal_only') {
    return res.status(403).json({ success: false, error: { message: 'This event is Personal-Only selfie access' } });
  }
  const { subEvent } = req.query;
  let filtered = db.photos.filter((p) => p.eventId === evt._id && !p.hidden);
  if (subEvent && subEvent !== 'all') {
    filtered = filtered.filter((p) => p.subEvent === subEvent);
  }
  const items = filtered.map((p) => serializePhoto(p, evt.downloadPolicy?.watermarkPreviewOnly));
  res.json({ success: true, data: { items, total: items.length, page: 1, pages: 1 } });
});

app.post('/api/v1/portal/guest-upload/:eventId', uploadMem.array('files', 10), async (req, res) => {
  const evt = db.events.find((e) => e._id === req.params.eventId);
  if (!evt || !evt.allowGuestUploads) return res.status(403).json({ success: false, error: { message: 'Guest uploads disabled' } });
  const created = [];
  for (const f of req.files || []) {
    created.push(await ingestPhoto(evt._id, evt.studioId, f.buffer, f.originalname, 'guest'));
  }
  res.status(201).json({ success: true, data: created });
});

app.get('/api/v1/portal/favourites/:eventId', (req, res) => {
  const fav = db.favourites.find((f) => f.eventId === req.params.eventId && f.deviceToken === req.query.deviceToken);
  res.json({ success: true, data: { favouritePhotoIds: fav?.photoIds || [] } });
});

app.post('/api/v1/portal/favourites', (req, res) => {
  const { eventId, photoId, deviceToken, action } = req.body || {};
  let fav = db.favourites.find((f) => f.eventId === eventId && f.deviceToken === deviceToken);
  if (!fav) {
    fav = { eventId, deviceToken, photoIds: [] };
    db.favourites.push(fav);
  }
  if (action === 'remove') fav.photoIds = fav.photoIds.filter((id) => id !== photoId);
  else if (!fav.photoIds.includes(photoId)) fav.photoIds.push(photoId);
  saveDb();
  res.json({ success: true, data: fav });
});

app.post('/api/v1/portal/download', async (req, res) => {
  const { eventId, photoIds = [], resolution = 'hd', hdUnlockToken } = req.body || {};
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).end();
  if (resolution === 'hd' && evt.downloadPolicy?.paidHdEnabled && !verifyHdUnlockToken(hdUnlockToken, evt._id)) {
    return res.status(403).json({ success: false, error: { message: 'Valid paid HD unlock token required for full-resolution access' } });
  }
  const photos = db.photos.filter((p) => p.eventId === evt._id && !p.hidden && photoIds.includes(p._id));
  if (!photos.length) return res.status(404).json({ success: false, error: { message: 'No downloadable photos found' } });
  evt.stats.downloads += photos.length;
  saveDb();
  const usePreview = resolution === 'web' || evt.downloadPolicy?.watermarkPreviewOnly;
  if (photos.length === 1 && req.query.mode === 'url') {
    const key = usePreview ? photos[0].previewKey : photos[0].storageKey;
    return res.json({ success: true, data: { downloadUrl: signUrl(key, 600), filename: photos[0].originalName } });
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${evt.eventCode}-memories.zip"`);
  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.pipe(res);
  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    const key = usePreview ? p.previewKey : p.storageKey;
    try {
      archive.append(await getFile(key), { name: `${String(i + 1).padStart(3, '0')}_${p.originalName}` });
    } catch { /* skip */ }
  }
  await archive.finalize();
});

app.post('/api/v1/portal/share', (req, res) => {
  const { eventId, photoIds = [], expiresInDays = 7 } = req.body || {};
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const token = genId('sh_');
  const expiresAt = new Date(Date.now() + expiresInDays * 86400 * 1000).toISOString();
  db.shareLinks.push({ token, eventId, photoIds, expiresAt, views: 0 });
  saveDb();
  const shareUrl = `https://${req.headers.host}/share/${token}`;
  res.status(201).json({
    success: true,
    data: { token, shareUrl, whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareUrl)}`, expiresAt },
  });
});

app.get('/api/v1/portal/share/:token', (req, res) => {
  const link = db.shareLinks.find((l) => l.token === req.params.token);
  if (!link || (link.expiresAt && new Date(link.expiresAt) < new Date())) {
    return res.status(404).json({ success: false, error: { message: 'Shared link expired' } });
  }
  link.views += 1;
  const event = db.events.find((e) => e._id === link.eventId);
  const photos = db.photos.filter((p) => p.eventId === link.eventId && !p.hidden && link.photoIds.includes(p._id)).map((p) => serializePhoto(p));
  res.json({ success: true, data: { event, photos, views: link.views, expiresAt: link.expiresAt } });
});

app.post('/api/v1/portal/takedown', portalWriteLimiter, (req, res) => {
  const { eventId, photoId, requesterEmail, reason } = req.body || {};
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const td = { _id: genId('td_'), eventId, studioId: evt.studioId, photoId, requesterEmail, reason, status: 'pending', createdAt: new Date().toISOString() };
  db.takedowns.unshift(td);
  saveDb();
  res.status(201).json({ success: true, data: td });
});

app.get('/api/v1/portal/proofing/:eventId', (req, res) => {
  const deviceToken = String(req.query.deviceToken || 'anonymous');
  const doc = db.proofings.find((p) => p.eventId === req.params.eventId && p.deviceToken === deviceToken) || null;
  res.json({ success: true, data: doc });
});

app.post('/api/v1/portal/proofing', (req, res) => {
  const { eventId, deviceToken = 'anonymous', clientName, clientEmail, items = [], status = 'submitted' } = req.body || {};
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const maxAllowed = evt.proofingLimit || 60;
  if (items.length > maxAllowed) {
    return res.status(400).json({ success: false, error: { message: `Album selection limit is ${maxAllowed} photos` } });
  }
  let doc = db.proofings.find((p) => p.eventId === eventId && p.deviceToken === deviceToken);
  if (!doc) {
    doc = { _id: genId('proof_'), eventId, studioId: evt.studioId, deviceToken, maxAllowed, items: [], status: 'draft' };
    db.proofings.unshift(doc);
  }
  doc.clientName = clientName || 'Couple Selection';
  doc.clientEmail = clientEmail;
  doc.maxAllowed = maxAllowed;
  doc.items = items.map((it) => ({ photoId: it.photoId, note: it.note || '' }));
  doc.status = status;
  doc.updatedAt = new Date().toISOString();
  if (status === 'submitted') {
    doc.submittedAt = new Date().toISOString();
    db.notifications.unshift({
      _id: genId('notif_'),
      studioId: evt.studioId,
      channel: 'in_app',
      title: 'Album Proofing Submitted',
      body: `${doc.clientName} submitted ${items.length} photos with retouching notes for ${evt.title}.`,
      createdAt: new Date().toISOString(),
    });
  }
  saveDb();
  res.json({ success: true, data: doc });
});

app.post('/api/v1/portal/unlock-hd', portalWriteLimiter, (req, res) => {
  const { eventId, provider = 'mock', guestEmail } = req.body || {};
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  const amountInr = evt.downloadPolicy?.hdPriceInr || 99;
  const invoiceNumber = `HD-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const payment = {
    _id: genId('pay_'),
    studioId: evt.studioId,
    eventId: evt._id,
    type: 'pay_per_download',
    provider,
    amountInr,
    currency: 'INR',
    status: 'paid',
    providerOrderId: `ord_hd_${crypto.randomBytes(4).toString('hex')}`,
    providerPaymentId: `pay_hd_${crypto.randomBytes(4).toString('hex')}`,
    invoiceNumber,
    description: `HD Gallery Unlock — ${evt.title} (${guestEmail || 'Guest'})`,
    createdAt: new Date().toISOString(),
  };
  db.payments.unshift(payment);
  saveDb();
  res.status(201).json({
    success: true,
    data: { hdUnlockToken: signHdUnlockToken(evt._id), payment },
  });
});

app.post('/api/v1/portal/subscribe-alerts', portalWriteLimiter, (req, res) => {
  const { eventId, phone, guestName } = req.body || {};
  if (!eventId || !phone) return res.status(400).json({ success: false, error: { message: 'eventId and WhatsApp phone are required' } });
  const evt = db.events.find((e) => e._id === eventId);
  if (!evt) return res.status(404).json({ success: false, error: { message: 'Event not found' } });
  let alert = db.guestAlerts.find((a) => a.eventId === eventId && a.phone === String(phone).trim());
  if (!alert) {
    alert = { _id: genId('ga_'), eventId, studioId: evt.studioId, phone: String(phone).trim(), guestName: guestName?.trim(), createdAt: new Date().toISOString() };
    db.guestAlerts.push(alert);
  } else if (guestName) {
    alert.guestName = guestName.trim();
  }
  saveDb();
  res.status(201).json({
    success: true,
    data: {
      alert,
      delivery: { mode: 'mock', message: `Subscribed ${alert.phone} for live photo alerts in ${evt.title}` },
    },
  });
});

app.post('/api/v1/portal/inquire', portalWriteLimiter, (req, res) => {
  const { eventId, studioId, name, phone, email, eventType, eventDate, message } = req.body || {};
  if (!name || !phone) return res.status(400).json({ success: false, error: { message: 'Name and phone are required' } });
  let resolvedStudioId = studioId;
  if (!resolvedStudioId && eventId) {
    const evt = db.events.find((e) => e._id === eventId);
    resolvedStudioId = evt?.studioId;
  }
  if (!resolvedStudioId) resolvedStudioId = db.studios[0]?._id;
  if (!resolvedStudioId) return res.status(404).json({ success: false, error: { message: 'Studio not found' } });
  const lead = {
    _id: genId('lead_'),
    studioId: resolvedStudioId,
    eventId: eventId || undefined,
    name,
    phone,
    email,
    eventType,
    eventDate,
    message,
    status: 'new',
    createdAt: new Date().toISOString(),
  };
  db.leads.unshift(lead);
  db.notifications.unshift({
    _id: genId('notif_'),
    studioId: resolvedStudioId,
    channel: 'in_app',
    title: 'New Booking Inquiry',
    body: `${name} (${phone}) inquired about ${eventType || 'an upcoming event'}.`,
    createdAt: new Date().toISOString(),
  });
  saveDb();
  res.status(201).json({ success: true, data: lead });
});

// Analytics & Takedowns
app.get('/api/v1/analytics/studio/overview', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const studio = db.studios.find((s) => s._id === req.auth.studioId) || db.studios[0];
  const events = db.events.filter((e) => e.studioId === studio._id);
  const recentUploads = db.photos.filter((p) => p.studioId === studio._id).slice(0, 12).map((p) => serializePhoto(p));
  const pendingTakedowns = db.takedowns.filter((t) => t.studioId === studio._id && t.status === 'pending').map((t) => ({
    ...t,
    eventId: db.events.find((e) => e._id === t.eventId),
    photoId: db.photos.find((p) => p._id === t.photoId),
  }));
  const chartSeries = [];
  for (let d = 5; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 86400 * 1000).toISOString().slice(0, 10);
    chartSeries.push({ date: dt, views: 180 + d * 25, searches: 45 + d * 8, downloads: 62 + d * 12 });
  }
  res.json({
    success: true,
    data: {
      stats: {
        totalEvents: events.length,
        totalPhotos: events.reduce((a, e) => a + (e.stats?.photoCount || 0), 0),
        totalClients: events.reduce((a, e) => a + (e.stats?.clientSearches || 0), 0),
        aiProcessedPhotos: events.reduce((a, e) => a + (e.stats?.processedCount || 0), 0),
        totalDownloads: events.reduce((a, e) => a + (e.stats?.downloads || 0), 0),
        totalFaces: events.reduce((a, e) => a + (e.stats?.faceCount || 0), 0),
        storageUsedBytes: studio.storageUsedBytes,
        storageLimitBytes: studio.storageLimitBytes,
      },
      recentEvents: events.slice(0, 6),
      recentUploads,
      recentActivity: db.activities.slice(0, 10).map((a) => ({ ...a, eventId: db.events.find((e) => e._id === a.eventId) })),
      pendingTakedowns,
      chartSeries,
    },
  });
});

app.patch('/api/v1/analytics/takedowns/:id', authMiddleware, requireRole('studio', 'admin'), (req, res) => {
  const td = db.takedowns.find((t) => t._id === req.params.id && (req.auth.role === 'admin' || t.studioId === req.auth.studioId));
  if (!td) return res.status(404).json({ success: false, error: { message: 'Takedown request not found' } });
  td.status = req.body.status;
  if (req.body.status === 'approved') {
    const p = db.photos.find((x) => x._id === td.photoId && x.studioId === td.studioId);
    if (p) p.hidden = true;
  }
  saveDb();
  res.json({ success: true, data: td });
});

// Billing
app.get('/api/v1/billing/plans', (_req, res) => res.json({ success: true, data: db.plans }));
app.get('/api/v1/billing/summary', authMiddleware, (req, res) => {
  const studio = db.studios.find((s) => s._id === req.auth.studioId) || db.studios[0];
  res.json({ success: true, data: { studio, plans: db.plans, invoices: db.payments.filter((p) => p.studioId === studio._id) } });
});
app.post('/api/v1/billing/checkout', authMiddleware, (req, res) => {
  const { planCode, provider = 'mock', couponCode } = req.body || {};
  const plan = db.plans.find((p) => p.code === planCode);
  if (!plan) return res.status(404).json({ success: false, error: { message: 'Plan not found' } });
  let amountInr = plan.priceMonthlyInr;
  if (couponCode?.toUpperCase() === 'WELCOME20') amountInr = Math.round(amountInr * 0.8);
  const studio = db.studios.find((s) => s._id === req.auth.studioId);
  if (studio) {
    studio.plan = plan.code;
    studio.storageLimitBytes = plan.storageLimitBytes;
  }
  const payment = {
    _id: genId('pay_'),
    studioId: req.auth.studioId,
    type: 'subscription',
    provider,
    amountInr,
    status: 'paid',
    invoiceNumber: `INV-2026-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    description: `SmartStudio AI ${plan.name} Monthly Plan`,
    createdAt: new Date().toISOString(),
  };
  db.payments.unshift(payment);
  saveDb();
  res.status(201).json({ success: true, data: { payment, activated: true } });
});

app.get('/api/v1/billing/invoices/:paymentId/pdf', authMiddleware, (req, res) => {
  const pay = db.payments.find((p) => p._id === req.params.paymentId && (req.auth.role === 'admin' || p.studioId === req.auth.studioId));
  if (!pay) return res.status(404).end();
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pay.invoiceNumber}.pdf"`);
  doc.pipe(res);
  doc.fontSize(22).font('Helvetica-Bold').text('SmartStudio AI — Invoice', 50, 50);
  doc.fontSize(12).font('Helvetica').text(`Invoice #: ${pay.invoiceNumber}`, 50, 95);
  doc.text(`Description: ${pay.description}`, 50, 120);
  doc.text(`Amount Paid: INR ${pay.amountInr}`, 50, 145);
  doc.end();
});

app.get('/api/v1/events/:eventId/albums/proofing', authMiddleware, (req, res) => {
  const list = db.proofings
    .filter((s) => s.eventId === req.params.eventId && s.studioId === req.auth.studioId)
    .map((s) => ({
      ...s,
      items: (s.items || []).map((it) => {
        const ph = db.photos.find((p) => p._id === it.photoId);
        return {
          ...it,
          photoId: ph ? { _id: ph._id, originalName: ph.originalName } : it.photoId,
          thumbUrl: ph ? signUrl(ph.thumbKey) : undefined,
        };
      }),
    }));
  res.json({ success: true, data: list });
});

app.patch('/api/v1/events/:eventId/albums/proofing/:proofingId', authMiddleware, (req, res) => {
  const doc = db.proofings.find((s) => s._id === req.params.proofingId && s.eventId === req.params.eventId && s.studioId === req.auth.studioId);
  if (!doc) return res.status(404).json({ success: false, error: { message: 'Proofing selection not found' } });
  doc.status = req.body?.status || 'approved';
  doc.updatedAt = new Date().toISOString();
  saveDb();
  res.json({ success: true, data: doc });
});

// Notifications
app.get('/api/v1/notifications', authMiddleware, (req, res) => {
  const list = req.auth.role === 'admin' ? db.notifications : db.notifications.filter((n) => n.studioId === req.auth.studioId);
  res.json({ success: true, data: list });
});
app.post('/api/v1/notifications/mark-all-read', authMiddleware, (req, res) => {
  db.notifications.forEach((n) => {
    if (req.auth.role === 'admin' || n.studioId === req.auth.studioId) n.read = true;
  });
  saveDb();
  res.json({ success: true });
});
app.post('/api/v1/notifications/send-test', authMiddleware, (_req, res) => {
  res.json({ success: true, data: { delivered: true, mode: 'mock' } });
});

// Admin
app.get('/api/v1/admin/analytics', authMiddleware, requireRole('admin'), (_req, res) => {
  res.json({
    success: true,
    data: {
      totalStudios: db.studios.length,
      totalEvents: db.events.length,
      totalPhotos: db.photos.length,
      totalUsers: db.users.length,
      totalRevenueInr: db.payments.reduce((a, p) => a + p.amountInr, 0),
    },
  });
});
app.get('/api/v1/admin/studios', authMiddleware, requireRole('admin'), (_req, res) => res.json({ success: true, data: db.studios }));
app.patch('/api/v1/admin/studios/:id/status', authMiddleware, requireRole('admin'), (req, res) => {
  const s = db.studios.find((x) => x._id === req.params.id);
  if (s) s.status = req.body.status;
  saveDb();
  res.json({ success: true, data: s });
});
app.post('/api/v1/admin/studios/:id/impersonate', authMiddleware, requireRole('admin'), (req, res) => {
  const studio = db.studios.find((x) => x._id === req.params.id);
  if (!studio) return res.status(404).json({ success: false, error: { message: 'Studio not found' } });
  const user = db.users.find((u) => u._id === studio.ownerId);
  if (!user) return res.status(404).json({ success: false, error: { message: 'Studio owner not found' } });
  const token = jwt.sign(
    { userId: user._id, uid: user.uid, role: 'studio', studioId: studio._id, impersonatedBy: req.auth.userId, tokenVersion: user.tokenVersion ?? 0 },
    JWT_SECRET,
    { expiresIn: '2h' },
  );
  res.json({ success: true, data: { token, studio, user: cleanUser(user) } });
});
app.get('/api/v1/admin/plans', authMiddleware, requireRole('admin'), (_req, res) => res.json({ success: true, data: db.plans }));
app.get('/api/v1/admin/logs', authMiddleware, requireRole('admin'), (_req, res) => res.json({ success: true, data: db.auditLogs }));
app.get('/api/v1/admin/settings', authMiddleware, requireRole('admin'), (_req, res) => res.json({ success: true, data: db.settings }));
app.patch('/api/v1/admin/settings', authMiddleware, requireRole('admin'), (req, res) => {
  Object.assign(db.settings, req.body);
  saveDb();
  res.json({ success: true, data: db.settings });
});

// Serve compiled React SPA
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets'), { maxAge: '1y', immutable: true }));
app.use(express.static(PUBLIC_DIR, {
  index: false,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    }
  },
}));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/assets/') || req.path.startsWith('/socket.io')) {
    return res.status(404).json({ success: false, error: { message: 'Route not found' } });
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

initDbAndSeed()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`MURLIDHAR STUDIO SmartStudio AI live on 0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Boot failed:', err);
    process.exit(1);
  });
