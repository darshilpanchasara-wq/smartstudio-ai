import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import { UserRole } from '../modules/users/user.model';

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(new ForbiddenError(`Role '${req.auth.role}' is not permitted for this action`));
      return;
    }
    next();
  };
}

export function requireStudioAccess(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }
  if (req.auth.role === 'admin') {
    next();
    return;
  }
  if (req.auth.role !== 'studio' || !req.auth.studioId) {
    next(new ForbiddenError('Active studio membership required'));
    return;
  }
  next();
}
