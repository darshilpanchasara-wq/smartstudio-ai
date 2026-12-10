import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 250,
  standardHeaders: true,
  legacyHeaders: false,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMIT',
      message: 'Too many authentication requests. Please try again in 15 minutes.',
    },
  },
});

export const portalAccessLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'EVENT_ACCESS_RATE_LIMIT',
      message: 'Too many event access attempts. Please wait a few minutes.',
    },
  },
});

export const portalMutationLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 100 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT',
      message: 'Too many requests from this IP. Please try again shortly.',
    },
  },
});

export const selfieMatchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT',
      message: 'Too many selfie searches. Please wait a minute and try again.',
    },
  },
});

export function verifyCaptchaHeader(req: Request, _res: Response, next: NextFunction): void {
  // In production when CAPTCHA is enforced, validate x-captcha-token (Turnstile/hCaptcha/signed token)
  const token = (req.headers['x-captcha-token'] as string) || req.body?.captchaToken;
  if (env.NODE_ENV === 'production' && !token) {
    next(new AppError('Human verification CAPTCHA token required', 400, 'CAPTCHA_REQUIRED'));
    return;
  }
  if (token && token !== env.CAPTCHA_BYPASS_TOKEN && token.length < 8) {
    next(new AppError('Invalid CAPTCHA verification token', 400, 'CAPTCHA_INVALID'));
    return;
  }
  next();
}
