import { z } from 'zod';

export const createEventSchema = z.object({
  body: z.object({
    title: z.string().min(2).max(160),
    type: z
      .enum(['wedding', 'engagement', 'birthday', 'reception', 'pre-wedding', 'corporate'])
      .default('wedding'),
    date: z.string().min(4),
    location: z.string().max(200).optional(),
    description: z.string().max(1000).optional(),
    privacy: z.enum(['public', 'private', 'password']).default('public'),
    accessScope: z.enum(['full', 'personal_only']).default('full'),
    allowGuestUploads: z.boolean().default(true),
    subEvents: z.array(z.string().min(1).max(60)).optional(),
    proofingLimit: z.number().int().min(1).max(1000).optional(),
    password: z.string().min(4).max(64).optional(),
    expiresAt: z.string().optional(),
    matchThreshold: z.number().min(0.2).max(0.85).optional(),
    liveEventMode: z.boolean().optional(),
    downloadPolicy: z
      .object({
        allowDownload: z.boolean().optional(),
        allowSharing: z.boolean().optional(),
        allowedResolutions: z.array(z.enum(['web', 'hd'])).optional(),
        maxDownloadsPerClient: z.number().int().min(1).max(5000).optional(),
        watermarkPreviewOnly: z.boolean().optional(),
        paidHdEnabled: z.boolean().optional(),
        hdPriceInr: z.number().min(0).optional(),
      })
      .optional(),
  }),
});

export const updateEventSchema = z.object({
  body: createEventSchema.shape.body.partial().extend({
    status: z.enum(['draft', 'active', 'archived']).optional(),
    coverUrl: z.string().optional(),
  }),
});
