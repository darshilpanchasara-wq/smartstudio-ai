import mongoose, { Document, Schema } from 'mongoose';

export type StudioStatus = 'pending' | 'active' | 'suspended';

export interface IStudio extends Document {
  name: string;
  slug: string;
  ownerUid: string;
  ownerId: mongoose.Types.ObjectId;
  email: string;
  phone?: string;
  city?: string;
  branding: {
    logoUrl?: string;
    primaryColor: string;
    accentColor: string;
    subdomain?: string;
    customDomain?: string;
    watermarkText: string;
    watermarkEnabled: boolean;
    watermarkOpacity: number;
  };
  plan: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  status: StudioStatus;
  settings: {
    defaultMatchThreshold: number;
    retentionDays: number;
    autoCluster: boolean;
    liveEventMode: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const studioSchema = new Schema<IStudio>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    city: { type: String, trim: true },
    branding: {
      logoUrl: { type: String },
      primaryColor: { type: String, default: '#111827' },
      accentColor: { type: String, default: '#7456F1' },
      subdomain: { type: String, lowercase: true, sparse: true },
      customDomain: { type: String, lowercase: true },
      watermarkText: { type: String, default: 'SmartStudio AI Preview' },
      watermarkEnabled: { type: Boolean, default: true },
      watermarkOpacity: { type: Number, default: 0.35, min: 0.1, max: 0.9 },
    },
    plan: { type: String, default: 'free', index: true },
    storageUsedBytes: { type: Number, default: 0, min: 0 },
    storageLimitBytes: { type: Number, default: 5 * 1024 * 1024 * 1024 }, // 5 GB Free default
    status: { type: String, enum: ['pending', 'active', 'suspended'], default: 'active', index: true },
    settings: {
      defaultMatchThreshold: { type: Number, default: 0.4, min: 0.2, max: 0.8 },
      retentionDays: { type: Number, default: 90, min: 7, max: 3650 },
      autoCluster: { type: Boolean, default: true },
      liveEventMode: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const Studio = mongoose.model<IStudio>('Studio', studioSchema);
