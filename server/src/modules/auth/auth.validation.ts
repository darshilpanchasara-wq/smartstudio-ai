import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    role: z.enum(['studio', 'client']).default('studio'),
    studioName: z.string().min(2).max(120).optional(),
    phone: z.string().max(30).optional(),
    city: z.string().max(80).optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
});

export const firebaseSessionSchema = z.object({
  body: z.object({
    idToken: z.string().min(4),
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
