import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  forgotPasswordHandler,
  loginHandler,
  meHandler,
  registerHandler,
  sessionHandler,
} from './auth.controller';
import {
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
authRouter.get('/me', authenticate, meHandler);
