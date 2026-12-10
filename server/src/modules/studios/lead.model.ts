import mongoose, { Document, Schema } from 'mongoose';

export interface IStudioLead extends Document {
  studioId: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  name: string;
  phone: string;
  email?: string;
  eventType?: string;
  eventDate?: string;
  message?: string;
  status: 'new' | 'contacted' | 'booked';
  createdAt: Date;
  updatedAt: Date;
}

const studioLeadSchema = new Schema<IStudioLead>(
  {
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    eventType: { type: String, trim: true },
    eventDate: { type: String, trim: true },
    message: { type: String, trim: true },
    status: { type: String, enum: ['new', 'contacted', 'booked'], default: 'new', index: true },
  },
  { timestamps: true },
);

export const StudioLead = mongoose.model<IStudioLead>('StudioLead', studioLeadSchema);
