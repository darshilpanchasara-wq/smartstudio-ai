#!/usr/bin/env node
/**
 * SmartStudio AI — Camera Tethering / Watch-Folder Auto-Sync
 * Watches a local camera/Lightroom export folder and automatically uploads
 * new JPEG/PNG/WebP frames into an event's Live Event Mode & Venue TV Wall.
 *
 * Usage:
 *   node scripts/tether-sync.mjs --folder "D:\EventShoot" --event <EVENT_ID> --url http://localhost:5000 --email studio@murlidharstudio.in --password Password@123
 */

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';

const args = process.argv.slice(2);
const getArg = (name, fallback = '') => {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const watchDir = path.resolve(getArg('folder', './tether-shoot'));
const baseUrl = getArg('url', 'http://localhost:5000').replace(/\/+$/, '');
const eventId = getArg('event');
const email = getArg('email', 'studio@murlidharstudio.in');
const password = getArg('password', 'Password@123');
const subEvent = getArg('subEvent', '');

if (!eventId) {
  console.error('Missing --event <EVENT_ID>. Obtain the event _id from My Events.');
  process.exit(1);
}

await fsp.mkdir(watchDir, { recursive: true });

const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const loginJson = await loginRes.json();
if (!loginJson.success) {
  console.error('Login failed:', loginJson.error?.message || loginRes.status);
  process.exit(1);
}
const token = loginJson.data.token;
console.log(`[Tether Sync] Authenticated as ${loginJson.data.user.name}`);
console.log(`[Tether Sync] Watching ${watchDir} -> ${baseUrl}/api/v1/events/${eventId}/photos/upload`);

const seen = new Set(await fsp.readdir(watchDir));

async function uploadFile(filename) {
  if (!/\.(jpe?g|png|webp)$/i.test(filename)) return;
  const fullPath = path.join(watchDir, filename);
  await new Promise((r) => setTimeout(r, 350)); // allow camera/Lightroom write flush
  try {
    const buf = await fsp.readFile(fullPath);
    const fd = new FormData();
    fd.append('files', new Blob([buf], { type: 'image/jpeg' }), filename);
    if (subEvent) fd.append('subEvent', subEvent);

    const res = await fetch(`${baseUrl}/api/v1/events/${eventId}/photos/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    if (res.ok) {
      console.log(`[Uploaded -> Live AI] ${filename}`);
    } else {
      console.error(`[Error ${res.status}] ${filename}:`, await res.text());
    }
  } catch (err) {
    console.error(`[Failed] ${filename}:`, err.message);
  }
}

fs.watch(watchDir, (_eventType, filename) => {
  if (!filename || seen.has(filename)) return;
  seen.add(filename);
  void uploadFile(filename);
});
