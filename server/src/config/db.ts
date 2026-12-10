import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

let memoryServer: { stop: () => Promise<boolean>; getUri: () => string } | null = null;

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  let uri = env.MONGODB_URI;

  if (env.useInMemoryDb && env.NODE_ENV !== 'production') {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 1200 });
      logger.info({ uri }, 'Connected to MongoDB');
      return;
    } catch {
      logger.warn('Local MongoDB unreachable; booting mongodb-memory-server for dev/test');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const localBin = path.resolve(
        __dirname,
        '../../../node_modules/.cache/mongodb-memory-server/mongod-x64-win32-7.0.24.exe',
      );
      memoryServer = await MongoMemoryServer.create(
        fs.existsSync(localBin) ? { binary: { systemBinary: localBin } } : undefined,
      );
      uri = memoryServer.getUri();
    }
  }

  await mongoose.connect(uri);
  logger.info({ inMemory: Boolean(memoryServer) }, 'MongoDB connection established');
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
