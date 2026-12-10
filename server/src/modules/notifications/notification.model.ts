import mongoose, { Document, Schema } from 'mongoose';

export interface INotification extends Document {
  userId?: mongoose.Types.ObjectId;
  studioId?: mongoose.Types.ObjectId;
  channel: 'in_app' | 'email' | 'whatsapp' | 'push';
  title: string;
  body: string;
  read: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', index: true },
    channel: {
      type: String,
      enum: ['in_app', 'email', 'whatsapp', 'push'],
      default: 'in_app',
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    read: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
