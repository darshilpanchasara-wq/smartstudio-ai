import mongoose, { Document, Schema } from 'mongoose';

export interface ISubscription extends Document {
  studioId: mongoose.Types.ObjectId;
  planCode: string;
  status: 'active' | 'cancelled' | 'past_due';
  provider: 'razorpay' | 'stripe' | 'mock';
  providerSubscriptionId?: string;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  couponCode?: string;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    planCode: { type: String, required: true },
    status: { type: String, enum: ['active', 'cancelled', 'past_due'], default: 'active' },
    provider: { type: String, enum: ['razorpay', 'stripe', 'mock'], default: 'mock' },
    providerSubscriptionId: { type: String },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, required: true },
    couponCode: { type: String },
  },
  { timestamps: true },
);

export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
