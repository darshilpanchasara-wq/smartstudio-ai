import { NextFunction, Request, Response } from 'express';
import {
  getStudioById,
  inviteTeamMember,
  listStudioTeam,
  removeTeamMember,
  updateStudio,
} from './studio.service';

export async function getMyStudioHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const studio = await getStudioById(req.auth!.studioId!);
    res.json({ success: true, data: studio });
  } catch (err) {
    next(err);
  }
}

export async function updateMyStudioHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const studio = await updateStudio(req.auth!.studioId!, req.body);
    res.json({ success: true, data: studio });
  } catch (err) {
    next(err);
  }
}

export async function listTeamHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const members = await listStudioTeam(req.auth!.studioId!);
    res.json({ success: true, data: members });
  } catch (err) {
    next(err);
  }
}

export async function inviteTeamHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const member = await inviteTeamMember(req.auth!.studioId!, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: member });
  } catch (err) {
    next(err);
  }
}

export async function removeTeamHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await removeTeamMember(req.auth!.studioId!, String(req.params.memberId), req.auth!.userId);
    res.json({ success: true, message: 'Team member removed' });
  } catch (err) {
    next(err);
  }
}
