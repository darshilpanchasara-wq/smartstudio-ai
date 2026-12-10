import mongoose, { Document, Schema } from 'mongoose';

export type EventType =
  | 'wedding'
  | 'engagement'
  | 'birthday'
  | 'reception'
  | 'pre-wedding'
  | 'corporate';

export interface IEvent extends Document {
  studioId: mongoose.Types.ObjectId;
  title: string;
  type: EventType;
  date: Date;
  location?: string;
  description?: string;
  coverUrl?: string;
  eventCode: string;
  qrDataUrl?: string;
  privacy: 'public' | 'private' | 'password';
  accessScope: 'full' | 'personal_only';
  allowGuestUploads: boolean;
  subEvents: string[];
  proofingLimit: number;
  passwordHash?: string;
  expiresAt?: Date;
  downloadPolicy: {
    allowDownload: boolean;
    allowSharing: boolean;
    allowedResolutions: ('web' | 'hd')[];
    maxDownloadsPerClient: number;
    watermarkPreviewOnly: boolean;
    paidHdEnabled: boolean;
    hdPriceInr: number;
  };
  matchThreshold: number;
  liveEventMode: boolean;
  status: 'draft' | 'active' | 'archived';
  stats: {
    photoCount: number;
    processedCount: number;
    faceCount: number;
    views: number;
    uniqueVisitors: number;
    downloads: number;
    clientSearches: number;
  };
  failedAccessAttempts: number;
  lockedUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const eventSchema = new Schema<IEvent>(
  {
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['wedding', 'engagement', 'birthday', 'reception', 'pre-wedding', 'corporate'],
      default: 'wedding',
      index: true,
    },
    date: { type: Date, required: true, index: true },
    location: { type: String, trim: true },
    description: { type: String, trim: true },
    coverUrl: { type: String },
    eventCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    qrDataUrl: { type: String },
    privacy: { type: String, enum: ['public', 'private', 'password'], default: 'public' },
    accessScope: { type: String, enum: ['full', 'personal_only'], default: 'full' },
    allowGuestUploads: { type: Boolean, default: true },
    subEvents: { type: [String], default: ['Ceremony', 'Sangeet', 'Reception'] },
    proofingLimit: { type: Number, default: 60, min: 1, max: 1000 },
    passwordHash: { type: String, select: false },
    expiresAt: { type: Date, index: true },
    downloadPolicy: {
      allowDownload: { type: Boolean, default: true },
      allowSharing: { type: Boolean, default: true },
      allowedResolutions: { type: [String], default: ['web', 'hd'] },
      maxDownloadsPerClient: { type: Number, default: 500 },
      watermarkPreviewOnly: { type: Boolean, default: false },
      paidHdEnabled: { type: Boolean, default: false },
      hdPriceInr: { type: Number, default: 99 },
    },
    matchThreshold: { type: Number, default: 0.4, min: 0.2, max: 0.85 },
    liveEventMode: { type: Boolean, default: true },
    status: { type: String, enum: ['draft', 'active', 'archived'], default: 'active', index: true },
    stats: {
      photoCount: { type: Number, default: 0 },
      processedCount: { type: Number, default: 0 },
      faceCount: { type: Number, default: 0 },
      views: { type: Number, default: 0 },
      uniqueVisitors: { type: Number, default: 0 },
      downloads: { type: Number, default: 0 },
      clientSearches: { type: Number, default: 0 },
    },
    failedAccessAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
  },
  { timestamps: true },
);

eventSchema.index({ studioId: 1, status: 1, date: -1 });

export const Event = mongoose.model<IEvent>('Event', eventSchema);
