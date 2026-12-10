import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { Notification } from './notification.model';

export async function sendEmail(to: string, subject: string, html: string): Promise<{ delivered: boolean; mode: string }> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    logger.info({ to, subject }, '[Email Mock Adapter] Email queued');
    return { delivered: true, mode: 'mock' };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    html,
  });
  return { delivered: true, mode: 'smtp' };
}

export async function sendWhatsAppMessage(
  phone: string,
  message: string,
): Promise<{ delivered: boolean; mode: string }> {
  if (env.WHATSAPP_PROVIDER === 'mock' || !env.WHATSAPP_API_TOKEN) {
    logger.info({ phone, message }, '[WhatsApp Mock Adapter] Message dispatched');
    return { delivered: true, mode: 'mock' };
  }

  // Meta Cloud API integration when configured
  if (env.WHATSAPP_PROVIDER === 'meta' && env.WHATSAPP_PHONE_NUMBER_ID) {
    await fetch(`https://graph.facebook.com/v19.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'text',
        text: { body: message },
      }),
    });
    return { delivered: true, mode: 'meta' };
  }

  return { delivered: true, mode: env.WHATSAPP_PROVIDER };
}

export async function createInAppNotification(input: {
  userId?: string;
  studioId?: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}) {
  return Notification.create({
    userId: input.userId,
    studioId: input.studioId,
    channel: 'in_app',
    title: input.title,
    body: input.body,
    metadata: input.metadata,
  });
}
