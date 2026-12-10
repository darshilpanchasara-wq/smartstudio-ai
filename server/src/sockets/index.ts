import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { logger } from '../utils/logger';

let io: SocketIOServer | null = null;

export function initSockets(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('join:studio', (studioId: string) => {
      if (studioId) socket.join(`studio:${studioId}`);
    });

    socket.on('join:event', (eventId: string) => {
      if (eventId) socket.join(`event:${eventId}`);
    });

    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  logger.info('Socket.IO server initialized');
  return io;
}

export function emitEventProgress(
  eventId: string,
  studioId: string,
  payload: Record<string, unknown>,
): void {
  if (!io) return;
  io.to(`event:${eventId}`).to(`studio:${studioId}`).emit('photo:status', payload);
}

export function emitLiveEventPhoto(eventId: string, payload: Record<string, unknown>): void {
  if (!io) return;
  io.to(`event:${eventId}`).emit('event:live-photo', payload);
}

export function emitStudioNotification(studioId: string, payload: Record<string, unknown>): void {
  if (!io) return;
  io.to(`studio:${studioId}`).emit('notification:new', payload);
}
