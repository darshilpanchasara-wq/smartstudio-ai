import { Response } from 'express';
import archiver from 'archiver';
import { storage } from '../config/storage';

export async function streamPhotosZip(
  res: Response,
  zipFilename: string,
  items: Array<{ name: string; storageKey: string }>,
): Promise<void> {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('error', (err) => {
    if (!res.headersSent) res.status(500).end();
    throw err;
  });

  archive.pipe(res);

  for (const item of items) {
    try {
      const buf = await storage.getBuffer(item.storageKey);
      archive.append(buf, { name: item.name });
    } catch {
      // Skip missing files gracefully
    }
  }

  await archive.finalize();
}
