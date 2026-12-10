export type UserRole = 'admin' | 'studio' | 'client';

export interface User {
  _id: string;
  uid: string;
  role: UserRole;
  studioId?: string;
  email?: string;
  phone?: string;
  name: string;
  permissions: string[];
  status: 'active' | 'suspended';
}

export interface Studio {
  _id: string;
  name: string;
  slug: string;
  email: string;
  phone?: string;
  city?: string;
  plan: string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  status: 'pending' | 'active' | 'suspended';
  branding: {
    logoUrl?: string;
    primaryColor: string;
    accentColor: string;
    subdomain?: string;
    customDomain?: string;
    watermarkText: string;
    watermarkEnabled: boolean;
    watermarkOpacity: number;
  };
  settings: {
    defaultMatchThreshold: number;
    retentionDays: number;
    autoCluster: boolean;
    liveEventMode: boolean;
  };
}

export type EventType =
  | 'wedding'
  | 'engagement'
  | 'birthday'
  | 'reception'
  | 'pre-wedding'
  | 'corporate';

export interface StudioEvent {
  _id: string;
  studioId: string;
  title: string;
  type: EventType;
  date: string;
  location?: string;
  description?: string;
  coverUrl?: string;
  eventCode: string;
  qrDataUrl?: string;
  privacy: 'public' | 'private' | 'password';
  accessScope?: 'full' | 'personal_only';
  allowGuestUploads?: boolean;
  subEvents?: string[];
  proofingLimit?: number;
  expiresAt?: string;
  matchThreshold: number;
  liveEventMode: boolean;
  status: 'draft' | 'active' | 'archived';
  downloadPolicy: {
    allowDownload: boolean;
    allowSharing: boolean;
    allowedResolutions: ('web' | 'hd')[];
    maxDownloadsPerClient: number;
    watermarkPreviewOnly: boolean;
    paidHdEnabled: boolean;
    hdPriceInr: number;
  };
  stats: {
    photoCount: number;
    processedCount: number;
    faceCount: number;
    views: number;
    uniqueVisitors: number;
    downloads: number;
    clientSearches: number;
  };
}

export interface PhotoItem {
  _id: string;
  eventId: string;
  originalName: string;
  thumbUrl: string;
  previewUrl: string;
  originalUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  blurScore: number;
  exposureScore: number;
  exposureStatus: 'balanced' | 'underexposed' | 'overexposed';
  enhancement?: {
    needed: boolean;
    brightnessDelta: number;
    contrastMultiplier: number;
    reason: string;
  };
  flags: {
    duplicate: boolean;
    blurry: boolean;
    noFace: boolean;
    closedEyes: boolean;
  };
  bestShotScore: number;
  faceCount: number;
  tags: string[];
  featured: boolean;
  hidden: boolean;
  source?: 'studio' | 'guest';
  subEvent?: string;
  uploadedByName?: string;
  likesCount: number;
  processingStatus: 'queued' | 'processing' | 'done' | 'failed';
  confidence?: number;
}

export interface PersonClusterItem {
  _id: string;
  eventId: string;
  label: string;
  representativeFaceId: string;
  faceIds: string[];
  photoIds: string[];
  photoCount: number;
  avatarUrl?: string;
}

export interface PlanItem {
  _id: string;
  code: string;
  name: string;
  description: string;
  priceMonthlyInr: number;
  priceMonthlyUsd: number;
  storageLimitBytes: number;
  maxEvents: number;
  maxPhotosPerEvent: number;
  features: string[];
  isPopular: boolean;
}
