import { z } from 'zod';
import { strongPasswordZod } from '../auth/auth.validation';

export const updateStudioSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(120).optional(),
    phone: z.string().max(30).optional(),
    city: z.string().max(80).optional(),
    branding: z
      .object({
        logoUrl: z.string().optional(),
        primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
        accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
        subdomain: z.string().min(2).max(48).optional(),
        customDomain: z.string().max(120).optional(),
        watermarkText: z.string().max(80).optional(),
        watermarkEnabled: z.boolean().optional(),
        watermarkOpacity: z.number().min(0.1).max(0.9).optional(),
      })
      .optional(),
    settings: z
      .object({
        defaultMatchThreshold: z.number().min(0.2).max(0.8).optional(),
        retentionDays: z.number().min(7).max(3650).optional(),
        autoCluster: z.boolean().optional(),
        liveEventMode: z.boolean().optional(),
      })
      .optional(),
  }),
});

export const inviteTeamMemberSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: strongPasswordZod.optional(),
    permissions: z
      .array(z.enum(['events:write', 'photos:write', 'people:manage', 'team:manage', 'billing:manage']))
      .default(['events:write', 'photos:write']),
  }),
});
