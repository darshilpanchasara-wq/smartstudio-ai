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
import { StudioLead } from './lead.model';

export const studioRouter = Router();

studioRouter.use(authenticate, requireStudioAccess);

studioRouter.get('/me', getMyStudioHandler);
studioRouter.patch('/me', validate(updateStudioSchema), updateMyStudioHandler);
studioRouter.get('/me/team', listTeamHandler);
studioRouter.post('/me/team', validate(inviteTeamMemberSchema), inviteTeamHandler);
studioRouter.delete('/me/team/:memberId', removeTeamHandler);

studioRouter.get('/me/leads', async (req, res, next) => {
  try {
    const leads = await StudioLead.find({ studioId: req.auth!.studioId }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: leads });
  } catch (err) {
    next(err);
  }
});

studioRouter.patch('/me/leads/:leadId', async (req, res, next) => {
  try {
    const lead = await StudioLead.findOneAndUpdate(
      { _id: req.params.leadId, studioId: req.auth!.studioId },
      { status: req.body.status },
      { new: true },
    );
    res.json({ success: true, data: lead });
  } catch (err) {
    next(err);
  }
});
