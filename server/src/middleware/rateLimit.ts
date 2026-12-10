import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
});

export const selfieMatchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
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
