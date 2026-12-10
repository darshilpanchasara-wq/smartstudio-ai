import mongoose, { Document, Schema } from 'mongoose';

export interface ITakedownRequest extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  photoId: mongoose.Types.ObjectId;
  requesterName?: string;
  requesterEmail?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const takedownSchema = new Schema<ITakedownRequest>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    photoId: { type: Schema.Types.ObjectId, ref: 'Photo', required: true, index: true },
    requesterName: { type: String, trim: true },
    requesterEmail: { type: String, trim: true, lowercase: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    resolvedAt: { type: Date },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const TakedownRequest = mongoose.model<ITakedownRequest>('TakedownRequest', takedownSchema);
