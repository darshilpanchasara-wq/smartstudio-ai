import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'admin' | 'studio' | 'client';

export interface IUser extends Document {
  uid: string;
  role: UserRole;
  studioId?: mongoose.Types.ObjectId;
  email?: string;
  phone?: string;
  name: string;
  passwordHash?: string;
  avatarUrl?: string;
  permissions: string[];
  status: 'active' | 'suspended';
  failedLoginAttempts: number;
  lockUntil?: Date;
  tokenVersion: number;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    uid: { type: String, required: true, unique: true, index: true },
    role: { type: String, enum: ['admin', 'studio', 'client'], default: 'client', index: true },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', index: true },
    email: { type: String, lowercase: true, trim: true, sparse: true, unique: true },
    phone: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, select: false },
    avatarUrl: { type: String },
    permissions: { type: [String], default: [] },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.index({ studioId: 1, role: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
