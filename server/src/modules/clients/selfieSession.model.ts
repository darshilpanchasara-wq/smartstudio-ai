import mongoose, { Document, Schema } from 'mongoose';

/**
 * Ephemeral selfie search record (10-minute TTL).
 * Raw selfie bytes and embeddings are NEVER persisted to DB.
 */
export interface ISelfieSession extends Document {
  eventId: mongoose.Types.ObjectId;
  consentAt: Date;
  ipHash: string;
  matchedPhotoIds: mongoose.Types.ObjectId[];
  togetherPhotoIds: mongoose.Types.ObjectId[];
  matchCount: number;
  expiresAt: Date;
  createdAt: Date;
}

const selfieSessionSchema = new Schema<ISelfieSession>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    consentAt: { type: Date, required: true },
    ipHash: { type: String, required: true },
    matchedPhotoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
    togetherPhotoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
    matchCount: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const SelfieSession = mongoose.model<ISelfieSession>('SelfieSession', selfieSessionSchema);
