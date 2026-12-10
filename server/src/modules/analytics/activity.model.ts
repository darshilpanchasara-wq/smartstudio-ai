import mongoose, { Document, Schema } from 'mongoose';

export type ActivityType = 'view' | 'search' | 'download' | 'favourite' | 'share';

export interface IActivity extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  type: ActivityType;
  photoId?: mongoose.Types.ObjectId;
  deviceToken?: string;
  ipHash?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    type: {
      type: String,
      enum: ['view', 'search', 'download', 'favourite', 'share'],
      required: true,
      index: true,
    },
    photoId: { type: Schema.Types.ObjectId, ref: 'Photo' },
    deviceToken: { type: String, index: true },
    ipHash: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ studioId: 1, createdAt: -1 });
activitySchema.index({ eventId: 1, type: 1, createdAt: -1 });

export const Activity = mongoose.model<IActivity>('Activity', activitySchema);
