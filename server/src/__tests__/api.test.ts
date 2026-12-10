import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { createApp } from '../app';
import { ensureBaselineSeed } from '../scripts/seed';
import { encryptEmbedding, decryptEmbedding, signUrlToken, verifyUrlToken } from '../utils/crypto';

const app = createApp();

describe('SmartStudio AI Server API Tests', () => {
  let studioToken = '';
  let adminToken = '';
  let clientToken = '';
  let createdEventId = '';
  let createdEventCode = '';

  beforeAll(async () => {
    process.env.DEV_IN_MEMORY_DB = 'true';
    process.env.DEV_IN_MEMORY_QUEUE = 'true';
    await connectDatabase();
    await ensureBaselineSeed();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('encrypts and decrypts 512-d embeddings at rest', () => {
    const vec = Array.from({ length: 512 }, (_, i) => Math.sin(i));
    const encrypted = encryptEmbedding(vec);
    expect(encrypted).not.toContain(String(vec[1]));
    const decrypted = decryptEmbedding(encrypted);
    expect(decrypted).toHaveLength(512);
    expect(decrypted[10]).toBeCloseTo(vec[10], 6);
  });

  it('signs and verifies expiring media URLs', () => {
    const key = 'events/123/thumb/abc.jpg';
    const token = signUrlToken(key, Date.now() + 60000);
    expect(verifyUrlToken(key, token)).toBe(true);
    expect(verifyUrlToken('events/123/orig/abc.jpg', token)).toBe(false);
    const expired = signUrlToken(key, Date.now() - 1000);
    expect(verifyUrlToken(key, expired)).toBe(false);
  });

  it('authenticates studio, admin, and client users and enforces role middleware', async () => {
    const studioLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'studio@murlidharstudio.in',
      password: process.env.SEED_STUDIO_PASSWORD || 'Murlidhar#Vault98795!Qx2',
    });
    expect(studioLogin.status).toBe(200);
    studioToken = studioLogin.body.data.token;
    expect(studioToken).toBeTruthy();

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@smartstudio.ai',
      password: process.env.SEED_ADMIN_PASSWORD || 'SysAdmin#Shield$2026!Kp9',
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.token;

    const clientLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'client@example.com',
      password: process.env.SEED_CLIENT_PASSWORD || 'Meera#Gallery$2026!Vn7',
    });
    expect(clientLogin.status).toBe(200);
    clientToken = clientLogin.body.data.token;

    // Client cannot access studio events or admin analytics
    const forbiddenStudio = await request(app)
      .get('/api/v1/events')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(forbiddenStudio.status).toBe(403);

    const forbiddenAdmin = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${studioToken}`);
    expect(forbiddenAdmin.status).toBe(403);

    const okAdmin = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okAdmin.status).toBe(200);
    expect(okAdmin.body.data.totalStudios).toBeGreaterThanOrEqual(1);
  });

  it('creates an event, uploads a photo, and enforces billing plan limits', async () => {
    const evtRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${studioToken}`)
      .send({
        title: 'Vitest Wedding Reception',
        type: 'reception',
        date: '2026-12-20',
        location: 'Mumbai',
      });
    expect(evtRes.status).toBe(201);
    createdEventId = evtRes.body.data._id;
    createdEventCode = evtRes.body.data.eventCode;
    expect(createdEventCode).toMatch(/^SS-/);

    const imgBuf = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 116, g: 86, b: 241 } },
    })
      .jpeg()
      .toBuffer();

    const upRes = await request(app)
      .post(`/api/v1/events/${createdEventId}/photos/upload`)
      .set('Authorization', `Bearer ${studioToken}`)
      .attach('files', imgBuf, 'test-shot.jpg');
    expect(upRes.status).toBe(201);
    expect(upRes.body.data).toHaveLength(1);
    expect(upRes.body.data[0].thumbUrl).toContain('/api/v1/storage/file');
  });

  it('allows client portal access via event code and requires biometric consent on selfie match', async () => {
    const accessRes = await request(app).post('/api/v1/portal/access').send({
      eventCode: createdEventCode,
    });
    expect(accessRes.status).toBe(200);
    expect(accessRes.body.data.event.title).toBe('Vitest Wedding Reception');

    const noConsentRes = await request(app).post('/api/v1/portal/match').send({
      eventId: createdEventId,
      consentAccepted: false,
    });
    expect(noConsentRes.status).toBe(400);
  });

  it('enforces Free plan maxEvents limit on newly registered free studio', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Free Tester',
      email: `free_${Date.now()}@test.com`,
      password: 'FreeStudio#Vault99!Rz',
      role: 'studio',
      studioName: 'Free Limit Studio',
    });
    expect(regRes.status).toBe(201);
    const freeToken = regRes.body.data.token;

    // Free plan allows 3 events
    for (let i = 1; i <= 3; i++) {
      const r = await request(app)
        .post('/api/v1/events')
        .set('Authorization', `Bearer ${freeToken}`)
        .send({ title: `Free Event ${i}`, type: 'birthday', date: '2026-12-21' });
      expect(r.status).toBe(201);
    }

    // 4th event must fail with 402 PlanLimitError
    const fourth = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${freeToken}`)
      .send({ title: 'Free Event 4', type: 'birthday', date: '2026-12-22' });
    expect(fourth.status).toBe(402);
  });

  it('rejects weak passwords, locks brute-force logins, and revokes tokens on password rotation', async () => {
    const weakReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Weak Tester',
      email: `weak_${Date.now()}@test.com`,
      password: 'Password@123',
      role: 'studio',
      studioName: 'Weak Studio',
    });
    expect(weakReg.status).toBe(400);

    const testEmail = `sec_${Date.now()}@test.com`;
    const initialPw = 'Initial#Vault$2026!Qa1';
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Security Studio',
      email: testEmail,
      password: initialPw,
      role: 'studio',
      studioName: 'Secure Lens Studio',
    });
    expect(reg.status).toBe(201);
    const oldToken = reg.body.data.token;

    // Rotating password invalidates older JWTs
    const rotatedPw = 'Rotated#Vault$2026!Zb8';
    const rotateRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ currentPassword: initialPw, newPassword: rotatedPw });
    expect(rotateRes.status).toBe(200);
    const newToken = rotateRes.body.data.token;
    expect(newToken).toBeTruthy();

    const oldMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldMe.status).toBe(401);

    const newMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${newToken}`);
    expect(newMe.status).toBe(200);

    // 5 bad passwords trigger temporary lockout (429)
    for (let i = 0; i < 4; i++) {
      const fail = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: testEmail, password: 'WrongPassword!12345' });
      expect(fail.status).toBe(401);
    }
    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'WrongPassword!12345' });
    expect(locked.status).toBe(429);
  });
});
