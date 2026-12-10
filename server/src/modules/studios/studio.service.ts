import bcrypt from 'bcryptjs';
import { Studio } from './studio.model';
import { User } from '../users/user.model';
import { ConflictError, NotFoundError } from '../../utils/errors';
import { generateToken } from '../../utils/ids';
import { generateStrongRandomPassword } from '../../utils/password';
import { recordAudit } from '../audit/audit.model';

export async function getStudioById(studioId: string) {
  const studio = await Studio.findById(studioId);
  if (!studio) throw new NotFoundError('Studio not found');
  return studio;
}

export async function updateStudio(studioId: string, payload: Record<string, any>) {
  const studio = await Studio.findById(studioId);
  if (!studio) throw new NotFoundError('Studio not found');

  if (payload.name) studio.name = payload.name;
  if (payload.phone !== undefined) studio.phone = payload.phone;
  if (payload.city !== undefined) studio.city = payload.city;
  if (payload.branding) {
    studio.branding = { ...studio.branding, ...payload.branding };
  }
  if (payload.settings) {
    studio.settings = { ...studio.settings, ...payload.settings };
  }

  await studio.save();
  return studio;
}

export async function listStudioTeam(studioId: string) {
  return User.find({ studioId, role: 'studio' }).select('-passwordHash').sort({ createdAt: 1 });
}

export async function inviteTeamMember(
  studioId: string,
  actorUserId: string,
  input: { name: string; email: string; password?: string; permissions: string[] },
) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) throw new ConflictError('A user with this email already exists');

  const generatedPassword = input.password || generateStrongRandomPassword();
  const passwordHash = await bcrypt.hash(generatedPassword, 12);
  const member = await User.create({
    uid: `team_${generateToken(8)}`,
    role: 'studio',
    studioId,
    email: input.email.toLowerCase(),
    name: input.name,
    passwordHash,
    permissions: input.permissions,
    status: 'active',
  });

  await recordAudit({
    actorUserId,
    actorRole: 'studio',
    studioId,
    action: 'TEAM_MEMBER_INVITED',
    resourceType: 'User',
    resourceId: String(member._id),
    metadata: { email: member.email, permissions: input.permissions },
  });

  const obj = member.toObject();
  delete obj.passwordHash;
  return obj;
}

export async function removeTeamMember(studioId: string, memberId: string, actorUserId: string) {
  const studio = await getStudioById(studioId);
  if (String(studio.ownerId) === memberId) {
    throw new ConflictError('Cannot remove the studio owner');
  }
  const deleted = await User.findOneAndDelete({ _id: memberId, studioId });
  if (!deleted) throw new NotFoundError('Team member not found');

  await recordAudit({
    actorUserId,
    actorRole: 'studio',
    studioId,
    action: 'TEAM_MEMBER_REMOVED',
    resourceType: 'User',
    resourceId: memberId,
  });
}
