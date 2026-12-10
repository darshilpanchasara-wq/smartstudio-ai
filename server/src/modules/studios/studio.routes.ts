import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { validate } from '../../middleware/validate';
import {
  getMyStudioHandler,
  inviteTeamHandler,
  listTeamHandler,
  removeTeamHandler,
  updateMyStudioHandler,
} from './studio.controller';
import { inviteTeamMemberSchema, updateStudioSchema } from './studio.validation';

export const studioRouter = Router();

studioRouter.use(authenticate, requireStudioAccess);

studioRouter.get('/me', getMyStudioHandler);
studioRouter.patch('/me', validate(updateStudioSchema), updateMyStudioHandler);
studioRouter.get('/me/team', listTeamHandler);
studioRouter.post('/me/team', validate(inviteTeamMemberSchema), inviteTeamHandler);
studioRouter.delete('/me/team/:memberId', removeTeamHandler);
