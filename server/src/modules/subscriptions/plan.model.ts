import mongoose, { Document, Schema } from 'mongoose';

export interface IPlan extends Document {
  code: string;
  name: string;
  description: string;
  priceMonthlyInr: number;
  priceMonthlyUsd: number;
  storageLimitBytes: number;
  maxEvents: number;
  maxPhotosPerEvent: number;
  features: string[];
  isActive: boolean;
  isPopular: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const planSchema = new Schema<IPlan>(
  {
    code: { type: String, required: true, unique: true, lowercase: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    priceMonthlyInr: { type: Number, required: true, min: 0 },
    priceMonthlyUsd: { type: Number, required: true, min: 0 },
    storageLimitBytes: { type: Number, required: true },
    maxEvents: { type: Number, required: true },
    maxPhotosPerEvent: { type: Number, required: true },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    isPopular: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Plan = mongoose.model<IPlan>('Plan', planSchema);
