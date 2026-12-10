import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  actorUserId?: mongoose.Types.ObjectId;
  actorRole?: string;
  studioId?: mongoose.Types.ObjectId;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipHash?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const auditSchema = new Schema<IAuditLog>(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    actorRole: { type: String },
    studioId: { type: Schema.Types.ObjectId, ref: 'Studio', index: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true, index: true },
    resourceId: { type: String },
    ipHash: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditSchema);

export async function recordAudit(entry: {
  actorUserId?: string;
  actorRole?: string;
  studioId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipHash?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await AuditLog.create({
    actorUserId: entry.actorUserId ? new mongoose.Types.ObjectId(entry.actorUserId) : undefined,
    actorRole: entry.actorRole,
    studioId: entry.studioId ? new mongoose.Types.ObjectId(entry.studioId) : undefined,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    ipHash: entry.ipHash,
    metadata: entry.metadata,
  });
}
