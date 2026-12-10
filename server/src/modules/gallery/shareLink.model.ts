import mongoose, { Document, Schema } from 'mongoose';

export interface IShareLink extends Document {
  eventId: mongoose.Types.ObjectId;
  photoIds: mongoose.Types.ObjectId[];
  token: string;
  expiresAt?: Date;
  views: number;
  createdByDevice?: string;
  createdAt: Date;
}

const shareLinkSchema = new Schema<IShareLink>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    photoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
    token: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
    views: { type: Number, default: 0 },
    createdByDevice: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const ShareLink = mongoose.model<IShareLink>('ShareLink', shareLinkSchema);
