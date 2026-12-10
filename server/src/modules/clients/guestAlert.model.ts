import mongoose, { Document, Schema } from 'mongoose';

export interface IGuestAlert extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  phone: string;
  guestName?: string;
  createdAt: Date;
}

const guestAlertSchema = new Schema<IGuestAlert>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    phone: { type: String, required: true, trim: true },
    guestName: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

guestAlertSchema.index({ eventId: 1, phone: 1 }, { unique: true });

export const GuestAlert = mongoose.model<IGuestAlert>('GuestAlert', guestAlertSchema);
