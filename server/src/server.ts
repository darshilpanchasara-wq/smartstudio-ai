import http from 'http';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { initFirebase } from './config/firebase';
import { initQueues } from './jobs/queue';
import { startRetentionScheduler } from './jobs/retention';
import { initSockets } from './sockets';
import { createApp } from './app';
import { ensureBaselineSeed } from './scripts/seed';
import { logger } from './utils/logger';

async function bootstrap() {
  await connectDatabase();
  initFirebase();
  await initQueues();

  // Ensure default subscription plans & demo data exist in dev/in-memory DB
  await ensureBaselineSeed();

  const app = createApp();
  const server = http.createServer(app);
  initSockets(server);
  startRetentionScheduler();

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'SmartStudio AI server listening');
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to boot SmartStudio AI server');
  process.exit(1);
});
