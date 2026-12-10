import mongoose, { Document, Schema } from 'mongoose';

export interface IPersonCluster extends Document {
  eventId: mongoose.Types.ObjectId;
  studioId: mongoose.Types.ObjectId;
  label: string;
  representativeFaceId: string;
  representativePhotoId?: mongoose.Types.ObjectId;
  faceIds: string[];
  photoIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const personClusterSchema = new Schema<IPersonCluster>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', required: true, index: true },
    label: { type: String, required: true, trim: true },
    representativeFaceId: { type: String, required: true },
    representativePhotoId: { type: Schema.Types.ObjectId, ref: 'Photo' },
    faceIds: { type: [String], default: [] },
    photoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
  },
  { timestamps: true },
);

personClusterSchema.index({ eventId: 1, label: 1 });

export const PersonCluster = mongoose.model<IPersonCluster>('PersonCluster', personClusterSchema);
