import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env';
import { logger } from './utils/logger';
import { generalLimiter, authLimiter } from './middleware/rateLimit';
import { sanitizeRequest } from './middleware/sanitize';
import { errorHandler, notFoundHandler } from './middleware/error';
import { callAiHealth } from './services/aiClient';
import { swaggerSpec } from './docs/swagger';

import { authRouter } from './modules/auth/auth.routes';
import { studioRouter } from './modules/studios/studio.routes';
import { eventRouter } from './modules/events/event.routes';
import { photoRouter } from './modules/photos/photo.routes';
import { peopleRouter } from './modules/faces/face.routes';
import { albumRouter } from './modules/albums/album.routes';
import { portalRouter } from './modules/clients/portal.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { billingRouter } from './modules/payments/billing.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { storageRouter } from './modules/storage/storage.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });
  app.use(
    cors({
      origin: [env.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(sanitizeRequest);
  app.use(generalLimiter);

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.get('/api/v1/health', async (_req, res) => {
    const ai = await callAiHealth();
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'smartstudio-server',
        realtime: true,
        aiService: ai,
        timestamp: new Date().toISOString(),
      },
    });
  });

  if (env.NODE_ENV !== 'production') {
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  }

  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1/studios', studioRouter);
  app.use('/api/v1/events', eventRouter);
  app.use('/api/v1/events/:eventId/photos', photoRouter);
  app.use('/api/v1/events/:eventId/people', peopleRouter);
  app.use('/api/v1/events/:eventId/albums', albumRouter);
  app.use('/api/v1/portal', portalRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/notifications', notificationRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/storage', storageRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
