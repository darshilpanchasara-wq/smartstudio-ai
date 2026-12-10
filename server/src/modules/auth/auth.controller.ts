import { NextFunction, Request, Response } from 'express';
import { User } from '../users/user.model';
import { Studio } from '../studios/studio.model';
import {
  changeUserPassword,
  exchangeFirebaseSession,
  loginWithPassword,
  registerUser,
  revokeAllUserSessions,
  sanitizeUser,
} from './auth.service';
import { logger } from '../../utils/logger';

export async function registerHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await registerUser(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await loginWithPassword(req.body.email, req.body.password);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function sessionHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await exchangeFirebaseSession(req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordHandler(req: Request, res: Response) {
  logger.info({ email: req.body.email }, 'Password reset requested (email notification adapter)');
  res.json({
    success: true,
    message: 'If an account exists with that email, a password reset link has been sent.',
  });
}

export async function meHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.auth!.userId);
    const studio = req.auth!.studioId ? await Studio.findById(req.auth!.studioId) : null;
    res.json({
      success: true,
      data: {
        user: user ? sanitizeUser(user) : null,
        studio,
        impersonatedBy: req.auth!.impersonatedBy,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await changeUserPassword(
      req.auth!.userId,
      req.body.currentPassword,
      req.body.newPassword,
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function logoutAllHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await revokeAllUserSessions(req.auth!.userId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
