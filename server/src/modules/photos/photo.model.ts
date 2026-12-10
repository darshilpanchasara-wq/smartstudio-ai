import mongoose, { Document, Schema } from 'mongoose';

export type ProcessingStatus = 'queued' | 'processing' | 'done' | 'failed';

export interface IPhoto extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  originalName: string;
  storageKey: string;
  thumbKey: string;
  previewKey: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  phash?: string;
  blurScore: number;
  exposureScore: number;
  exposureStatus: 'balanced' | 'underexposed' | 'overexposed';
  enhancement?: {
    needed: boolean;
    brightnessDelta: number;
    contrastMultiplier: number;
    reason: string;
  };
  flags: {
    duplicate: boolean;
    blurry: boolean;
    noFace: boolean;
    closedEyes: boolean;
  };
  duplicateOfPhotoId?: mongoose.Types.ObjectId;
  bestShotScore: number;
  faceCount: number;
  tags: string[];
  featured: boolean;
  hidden: boolean;
  source: 'studio' | 'guest';
  subEvent?: string;
  uploadedByName?: string;
  likesCount: number;
  processingStatus: ProcessingStatus;
  processingError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const photoSchema = new Schema<IPhoto>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    originalName: { type: String, required: true },
    storageKey: { type: String, required: true },
    thumbKey: { type: String, required: true },
    previewKey: { type: String, required: true },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeBytes: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    phash: { type: String, index: true },
    blurScore: { type: Number, default: 100 },
    exposureScore: { type: Number, default: 0.8 },
    exposureStatus: {
      type: String,
      enum: ['balanced', 'underexposed', 'overexposed'],
      default: 'balanced',
    },
    enhancement: {
      needed: { type: Boolean, default: false },
      brightnessDelta: { type: Number, default: 0 },
      contrastMultiplier: { type: Number, default: 1 },
      reason: { type: String, default: '' },
    },
    flags: {
      duplicate: { type: Boolean, default: false, index: true },
      blurry: { type: Boolean, default: false, index: true },
      noFace: { type: Boolean, default: false, index: true },
      closedEyes: { type: Boolean, default: false, index: true },
    },
    duplicateOfPhotoId: { type: Schema.Types.ObjectId, ref: 'Photo' },
    bestShotScore: { type: Number, default: 0.5 },
    faceCount: { type: Number, default: 0, index: true },
    tags: { type: [String], default: [], index: true },
    featured: { type: Boolean, default: false, index: true },
    hidden: { type: Boolean, default: false, index: true },
    source: { type: String, enum: ['studio', 'guest'], default: 'studio', index: true },
    subEvent: { type: String, trim: true, index: true },
    uploadedByName: { type: String, trim: true },
    likesCount: { type: Number, default: 0 },
    processingStatus: {
      type: String,
      enum: ['queued', 'processing', 'done', 'failed'],
      default: 'queued',
      index: true,
    },
    processingError: { type: String },
  },
  { timestamps: true },
);

photoSchema.index({ eventId: 1, hidden: 1, processingStatus: 1, createdAt: -1 });
photoSchema.index({ eventId: 1, phash: 1 });

export const Photo = mongoose.model<IPhoto>('Photo', photoSchema);
