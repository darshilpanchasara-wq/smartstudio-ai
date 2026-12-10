import mongoose, { Document, Schema } from 'mongoose';

export interface IFace extends Document {
  faceId: string;
  photoId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  bbox: number[]; // [x, y, w, h] normalized
  encryptedEmbedding: string; // AES-256-GCM encrypted 512-d embedding
  embeddingVersion: string;
  clusterId?: mongoose.Types.ObjectId;
  quality: number;
  eyesOpen: boolean;
  eyeScore: number;
  createdAt: Date;
}

const faceSchema = new Schema<IFace>(
  {
    faceId: { type: String, required: true, unique: true, index: true },
    photoId: { type: Schema.Types.ObjectId, ref: 'Photo', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    bbox: { type: [Number], required: true },
    encryptedEmbedding: { type: String, required: true, select: false },
    embeddingVersion: { type: String, required: true, index: true },
    clusterId: { type: Schema.Types.ObjectId, ref: 'PersonCluster', index: true },
    quality: { type: Number, default: 0.8 },
    eyesOpen: { type: Boolean, default: true },
    eyeScore: { type: Number, default: 0.85 },
  },
  { timestamps: true },
);

faceSchema.index({ eventId: 1, clusterId: 1 });

export const Face = mongoose.model<IFace>('Face', faceSchema);
