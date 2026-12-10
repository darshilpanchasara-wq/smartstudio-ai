import mongoose, { Document, Schema } from 'mongoose';

export interface IPayment extends Document {
  studioId?: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  type: 'subscription' | 'pay_per_event' | 'pay_per_download';
  provider: 'razorpay' | 'stripe' | 'mock';
  amountInr: number;
  currency: string;
  status: 'created' | 'paid' | 'failed' | 'refunded';
  providerOrderId: string;
  providerPaymentId?: string;
  invoiceNumber: string;
  couponCode?: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', index: true },
    type: {
      type: String,
      enum: ['subscription', 'pay_per_event', 'pay_per_download'],
      required: true,
    },
    provider: { type: String, enum: ['razorpay', 'stripe', 'mock'], default: 'mock' },
    amountInr: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed', 'refunded'],
      default: 'created',
      index: true,
    },
    providerOrderId: { type: String, required: true, index: true },
    providerPaymentId: { type: String },
    invoiceNumber: { type: String, required: true, unique: true },
    couponCode: { type: String },
    description: { type: String, default: '' },
  },
  { timestamps: true },
);

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
