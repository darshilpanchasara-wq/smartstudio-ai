import mongoose, { Document, Schema } from 'mongoose';

export interface IProofingItem {
  photoId: mongoose.Types.ObjectId;
  note?: string;
}

export interface IProofingSelection extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  clientName: string;
  clientEmail?: string;
  deviceToken: string;
  maxAllowed: number;
  items: IProofingItem[];
  status: 'draft' | 'submitted' | 'approved';
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const proofingSchema = new Schema<IProofingSelection>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    clientName: { type: String, default: 'Couple Selection', trim: true },
    clientEmail: { type: String, trim: true, lowercase: true },
    deviceToken: { type: String, required: true, index: true },
    maxAllowed: { type: Number, default: 50 },
    items: [
      {
        photoId: { type: Schema.Types.ObjectId, ref: 'Photo', required: true },
        note: { type: String, trim: true, default: '' },
      },
    ],
    status: { type: String, enum: ['draft', 'submitted', 'approved'], default: 'draft', index: true },
    submittedAt: { type: Date },
  },
  { timestamps: true },
);

proofingSchema.index({ eventId: 1, deviceToken: 1 }, { unique: true });

export const ProofingSelection = mongoose.model<IProofingSelection>(
  'ProofingSelection',
  proofingSchema,
);
