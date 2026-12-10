import mongoose, { Document, Schema } from 'mongoose';

export interface IFavourite extends Document {
  eventId: mongoose.Types.ObjectId;
  deviceToken: string;
  userId?: mongoose.Types.ObjectId;
  collectionName: string;
  photoIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const favouriteSchema = new Schema<IFavourite>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    deviceToken: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    collectionName: { type: String, default: 'My Favourites', trim: true },
    photoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
  },
  { timestamps: true },
);

favouriteSchema.index({ eventId: 1, deviceToken: 1, collectionName: 1 }, { unique: true });

export const Favourite = mongoose.model<IFavourite>('Favourite', favouriteSchema);
