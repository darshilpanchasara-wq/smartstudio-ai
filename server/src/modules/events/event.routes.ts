import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { validate } from '../../middleware/validate';
import { enforceEventLimit } from '../../middleware/planLimits';
import {
  createEventHandler,
  deleteEventHandler,
  downloadQrPosterHandler,
  duplicateEventHandler,
  eventStatsHandler,
  generateQrHandler,
  getEventHandler,
  listEventsHandler,
  updateEventHandler,
} from './event.controller';
import { createEventSchema, updateEventSchema } from './event.validation';

export const eventRouter = Router();

eventRouter.use(authenticate, requireStudioAccess);

eventRouter.get('/', listEventsHandler);
eventRouter.post('/', enforceEventLimit, validate(createEventSchema), createEventHandler);
eventRouter.get('/:id', getEventHandler);
eventRouter.patch('/:id', validate(updateEventSchema), updateEventHandler);
eventRouter.delete('/:id', deleteEventHandler);
eventRouter.post('/:id/duplicate', enforceEventLimit, duplicateEventHandler);
eventRouter.post('/:id/qr', generateQrHandler);
eventRouter.get('/:id/qr-poster', downloadQrPosterHandler);
eventRouter.get('/:id/stats', eventStatsHandler);
