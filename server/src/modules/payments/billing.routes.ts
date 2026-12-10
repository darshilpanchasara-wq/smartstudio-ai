import { NextFunction, Request, Response, Router } from 'express';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { Plan } from '../subscriptions/plan.model';
import { Subscription } from '../subscriptions/subscription.model';
import { Studio } from '../studios/studio.model';
import { Payment } from './payment.model';
import { Coupon } from './coupon.model';
import { env } from '../../config/env';
import { generateInvoicePdf } from '../../utils/qr';
import { generateToken } from '../../utils/ids';
import { NotFoundError, ValidationError } from '../../utils/errors';

const stripeClient = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
const razorpayClient =
  env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
    ? new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET })
    : null;

export const billingRouter = Router();

billingRouter.get('/plans', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await Plan.find({ isActive: true }).sort({ priceMonthlyInr: 1 });
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

billingRouter.get(
  '/summary',
  authenticate,
  requireStudioAccess,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const studioId = req.auth!.studioId!;
      const [studio, subscription, invoices, plans] = await Promise.all([
        Studio.findById(studioId).lean(),
        Subscription.findOne({ studioId }).sort({ createdAt: -1 }).lean(),
        Payment.find({ studioId }).sort({ createdAt: -1 }).limit(25).lean(),
        Plan.find({ isActive: true }).sort({ priceMonthlyInr: 1 }).lean(),
      ]);
      res.json({ success: true, data: { studio, subscription, invoices, plans } });
    } catch (err) {
      next(err);
    }
  },
);

billingRouter.post(
  '/checkout',
  authenticate,
  requireStudioAccess,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { planCode, provider, couponCode } = req.body as {
        planCode: string;
        provider?: 'razorpay' | 'stripe' | 'mock';
        couponCode?: string;
      };
      const plan = await Plan.findOne({ code: planCode });
      if (!plan) throw new NotFoundError('Subscription plan not found');

      let amountInr = plan.priceMonthlyInr;
      let appliedCoupon: string | undefined;

      if (couponCode) {
        const coupon = await Coupon.findOne({ code: couponCode.trim().toUpperCase(), isActive: true });
        if (!coupon) throw new ValidationError('Invalid or expired coupon code');
        if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
          throw new ValidationError('Coupon has expired');
        }
        if (coupon.usedCount >= coupon.maxUses) {
          throw new ValidationError('Coupon usage limit reached');
        }
        amountInr = Math.max(0, Math.round(amountInr * (1 - coupon.discountPercent / 100)));
        appliedCoupon = coupon.code;
        coupon.usedCount += 1;
        await coupon.save();
      }

      const selectedProvider = provider || 'mock';
      let orderId = `ord_mock_${generateToken(6)}`;

      if (selectedProvider === 'razorpay' && razorpayClient && amountInr > 0) {
        const rpOrder = await razorpayClient.orders.create({
          amount: amountInr * 100,
          currency: 'INR',
          receipt: `ss_${Date.now()}`,
        });
        orderId = rpOrder.id;
      } else if (selectedProvider === 'stripe' && stripeClient && amountInr > 0) {
        const intent = await stripeClient.paymentIntents.create({
          amount: Math.max(50, plan.priceMonthlyUsd * 100),
          currency: 'usd',
          metadata: { studioId: req.auth!.studioId!, planCode },
        });
        orderId = intent.id;
      }

      const invoiceNumber = `INV-${new Date().getFullYear()}-${generateToken(3).toUpperCase()}`;
      const payment = await Payment.create({
        studioId: req.auth!.studioId,
        type: 'subscription',
        provider: selectedProvider,
        amountInr,
        currency: 'INR',
        status: amountInr === 0 || selectedProvider === 'mock' ? 'paid' : 'created',
        providerOrderId: orderId,
        providerPaymentId: selectedProvider === 'mock' ? `pay_mock_${generateToken(5)}` : undefined,
        invoiceNumber,
        couponCode: appliedCoupon,
        description: `SmartStudio AI ${plan.name} Monthly Plan`,
      });

      // Activate immediately for free/mock test checkout (or verified via webhook in live mode)
      if (payment.status === 'paid') {
        await Studio.findByIdAndUpdate(req.auth!.studioId, {
          plan: plan.code,
          storageLimitBytes: plan.storageLimitBytes,
        });
        await Subscription.create({
          studioId: req.auth!.studioId,
          planCode: plan.code,
          status: 'active',
          provider: selectedProvider,
          currentPeriodEnd: new Date(Date.now() + 30 * 86400 * 1000),
          couponCode: appliedCoupon,
        });
      }

      res.status(201).json({
        success: true,
        data: {
          payment,
          orderId,
          provider: selectedProvider,
          activated: payment.status === 'paid',
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

billingRouter.post('/webhooks/:provider', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { orderId, paymentId, status } = req.body as {
      orderId?: string;
      paymentId?: string;
      status?: 'paid' | 'failed';
    };
    if (orderId) {
      const payment = await Payment.findOne({ providerOrderId: orderId });
      if (payment) {
        payment.status = status || 'paid';
        payment.providerPaymentId = paymentId || `pay_${generateToken(5)}`;
        await payment.save();
        if (payment.status === 'paid' && payment.studioId) {
          const planCode = payment.description.toLowerCase().includes('studio+')
            ? 'studio_plus'
            : payment.description.toLowerCase().includes('pro')
              ? 'pro'
              : 'free';
          const plan = await Plan.findOne({ code: planCode });
          if (plan) {
            await Studio.findByIdAndUpdate(payment.studioId, {
              plan: plan.code,
              storageLimitBytes: plan.storageLimitBytes,
            });
          }
        }
      }
    }
    res.json({ received: true, provider: req.params.provider });
  } catch (err) {
    next(err);
  }
});

billingRouter.get(
  '/invoices/:paymentId/pdf',
  authenticate,
  requireStudioAccess,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payment = await Payment.findOne({
        _id: req.params.paymentId,
        studioId: req.auth!.studioId,
      });
      if (!payment) throw new NotFoundError('Invoice not found');
      const studio = await Studio.findById(req.auth!.studioId);

      const pdf = await generateInvoicePdf({
        invoiceNumber: payment.invoiceNumber,
        studioName: studio?.name || 'Studio',
        studioEmail: studio?.email || '',
        description: payment.description,
        amountInr: payment.amountInr,
        status: payment.status,
        date: payment.createdAt.toDateString(),
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${payment.invoiceNumber}.pdf"`);
      res.send(pdf);
    } catch (err) {
      next(err);
    }
  },
);
