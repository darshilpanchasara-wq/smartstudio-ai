import { z } from 'zod';
import { validateStrongPassword } from '../../utils/password';

export const strongPasswordZod = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must not exceed 128 characters')
  .superRefine((val, ctx) => {
    const res = validateStrongPassword(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason || 'Password does not meet security requirements',
      });
    }
  });

export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: strongPasswordZod,
    role: z.enum(['studio', 'client']).default('studio'),
    studioName: z.string().min(2).max(120).optional(),
    phone: z.string().max(30).optional(),
    city: z.string().max(80).optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1).max(128),
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordZod,
  }),
});

export const firebaseSessionSchema = z.object({
  body: z.object({
    idToken: z.string().min(12),
    role: z.enum(['studio', 'client']).optional(),
    studioName: z.string().min(2).max(120).optional(),
    name: z.string().min(1).max(100).optional(),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});
