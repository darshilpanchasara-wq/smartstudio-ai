import mongoose, { Document, Schema } from 'mongoose';

export interface IGlobalSettings extends Document {
  key: string;
  defaultMatchThreshold: number;
  defaultRetentionDays: number;
  maxUploadFileMb: number;
  maintenanceMode: boolean;
  featureFlags: {
    liveEventMode: boolean;
    whatsappNotifications: boolean;
    autoTagging: boolean;
    paidDownloads: boolean;
    captchaOnSelfie: boolean;
  };
  updatedAt: Date;
}

const globalSettingsSchema = new Schema<IGlobalSettings>(
  {
    key: { type: String, default: 'platform', unique: true },
    defaultMatchThreshold: { type: Number, default: 0.4, min: 0.2, max: 0.85 },
    defaultRetentionDays: { type: Number, default: 90, min: 7, max: 3650 },
    maxUploadFileMb: { type: Number, default: 25 },
    maintenanceMode: { type: Boolean, default: false },
    featureFlags: {
      liveEventMode: { type: Boolean, default: true },
      whatsappNotifications: { type: Boolean, default: true },
      autoTagging: { type: Boolean, default: true },
      paidDownloads: { type: Boolean, default: true },
      captchaOnSelfie: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const GlobalSettings = mongoose.model<IGlobalSettings>(
  'GlobalSettings',
  globalSettingsSchema,
);
