import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  changePasswordHandler,
  forgotPasswordHandler,
  loginHandler,
  logoutAllHandler,
  meHandler,
  registerHandler,
  sessionHandler,
} from './auth.controller';
import {
  changePasswordSchema,
  firebaseSessionSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from './auth.validation';

export const authRouter = Router();

authRouter.post('/register', validate(registerSchema), registerHandler);
authRouter.post('/login', validate(loginSchema), loginHandler);
authRouter.post('/session', validate(firebaseSessionSchema), sessionHandler);
authRouter.post('/forgot-password', validate(forgotPasswordSchema), forgotPasswordHandler);
authRouter.post('/change-password', authenticate, validate(changePasswordSchema), changePasswordHandler);
authRouter.post('/logout-all', authenticate, logoutAllHandler);
authRouter.get('/me', authenticate, meHandler);
