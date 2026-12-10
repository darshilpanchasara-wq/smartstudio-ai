import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from '../utils/errors';
import { User, UserRole } from '../modules/users/user.model';

export interface AuthContext {
  userId: string;
  uid: string;
  role: UserRole;
  studioId?: string;
  email?: string;
  name: string;
  permissions: string[];
  impersonatedBy?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export interface JwtPayload {
  userId: string;
  uid: string;
  role: UserRole;
  studioId?: string;
  impersonatedBy?: string;
  tokenVersion?: number;
}

export function signSessionJwt(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    if (!token) {
      throw new UnauthorizedError('Missing authorization token');
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const user = await User.findById(decoded.userId).lean();
    if (!user || user.status === 'suspended') {
      throw new UnauthorizedError('User session is invalid or suspended');
    }
    if (
      typeof decoded.tokenVersion === 'number' &&
      decoded.tokenVersion !== (user.tokenVersion ?? 0)
    ) {
      throw new UnauthorizedError('Session revoked. Please sign in again.');
    }

    req.auth = {
      userId: String(user._id),
      uid: user.uid,
      role: decoded.impersonatedBy ? 'studio' : user.role,
      studioId: decoded.studioId || (user.studioId ? String(user.studioId) : undefined),
      email: user.email,
      name: user.name,
      permissions: user.permissions || [],
      impersonatedBy: decoded.impersonatedBy,
    };
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired session token'));
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next();
    return;
  }
  await authenticate(req, _res, (err) => {
    if (err) {
      // Optional auth ignores invalid tokens and proceeds anonymously
      next();
      return;
    }
    next();
  });
}
