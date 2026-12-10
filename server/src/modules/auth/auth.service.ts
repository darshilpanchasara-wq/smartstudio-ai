import bcrypt from 'bcryptjs';
import { User, UserRole } from '../users/user.model';
import { Studio } from '../studios/studio.model';
import { verifyFirebaseIdToken } from '../../config/firebase';
import { signSessionJwt } from '../../middleware/auth';
import { AppError, ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from '../../utils/errors';
import { generateToken, slugify } from '../../utils/ids';
import { recordAudit } from '../audit/audit.model';

async function createUniqueStudioSlug(baseName: string): Promise<string> {
  const base = slugify(baseName) || 'studio';
  let candidate = base;
  let counter = 1;
  while (await Studio.exists({ slug: candidate })) {
    candidate = `${base}-${counter++}`;
  }
  return candidate;
}

const BCRYPT_ROUNDS = 12;
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO2M9r2y8k6l8N9x5G6X0M1P2Z4m0K9S2';

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  role: 'studio' | 'client';
  studioName?: string;
  phone?: string;
  city?: string;
}) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const uid = `local_${generateToken(10)}`;

  const user = await User.create({
    uid,
    role: input.role,
    email: input.email.toLowerCase(),
    phone: input.phone,
    name: input.name,
    passwordHash,
    permissions: input.role === 'studio' ? ['events:write', 'photos:write', 'team:manage', 'billing:manage'] : [],
    status: 'active',
    lastLoginAt: new Date(),
  });

  let studio = null;
  if (input.role === 'studio') {
    const sName = input.studioName || `${input.name} Studio`;
    const slug = await createUniqueStudioSlug(sName);
    studio = await Studio.create({
      name: sName,
      slug,
      ownerUid: user.uid,
      ownerId: user._id,
      email: user.email!,
      phone: input.phone,
      city: input.city,
      branding: {
        primaryColor: '#111827',
        accentColor: '#7456F1',
        subdomain: slug,
        watermarkText: `${sName} Preview`,
        watermarkEnabled: true,
        watermarkOpacity: 0.35,
      },
      plan: 'free',
      status: 'active',
    });
    user.studioId = studio._id as any;
    await user.save();
  }

  await recordAudit({
    actorUserId: String(user._id),
    actorRole: user.role,
    studioId: studio ? String(studio._id) : undefined,
    action: 'AUTH_REGISTER',
    resourceType: 'User',
    resourceId: String(user._id),
  });

  const token = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return { token, user: sanitizeUser(user), studio };
}

export async function loginWithPassword(email: string, password: string) {
  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    // Constant-time mitigation against email enumeration
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new UnauthorizedError('Invalid email or password');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(
      'Account temporarily locked after repeated failed attempts. Try again in 15 minutes.',
      429,
      'ACCOUNT_LOCKED',
    );
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
    await user.save();
    await recordAudit({
      actorUserId: String(user._id),
      actorRole: user.role,
      studioId: user.studioId ? String(user.studioId) : undefined,
      action: user.lockUntil ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      resourceId: String(user._id),
      metadata: { attempts: user.failedLoginAttempts },
    });
    if (user.lockUntil) {
      throw new AppError(
        'Too many failed login attempts. Account locked for 15 minutes.',
        429,
        'ACCOUNT_LOCKED',
      );
    }
    throw new UnauthorizedError('Invalid email or password');
  }
  if (user.status === 'suspended') {
    throw new ForbiddenError('Account is suspended');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  const studio = user.studioId ? await Studio.findById(user.studioId) : null;
  const token = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
    tokenVersion: user.tokenVersion ?? 0,
  });

  await recordAudit({
    actorUserId: String(user._id),
    actorRole: user.role,
    studioId: studio ? String(studio._id) : undefined,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: String(user._id),
  });

  return { token, user: sanitizeUser(user), studio };
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Account does not use password login');
  }
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new ValidationError('New password must be different from your current password');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();

  await recordAudit({
    actorUserId: String(user._id),
    actorRole: user.role,
    studioId: user.studioId ? String(user.studioId) : undefined,
    action: 'AUTH_PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: String(user._id),
  });

  const studio = user.studioId ? await Studio.findById(user.studioId) : null;
  const token = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
    tokenVersion: user.tokenVersion,
  });
  return { token, user: sanitizeUser(user) };
}

export async function revokeAllUserSessions(userId: string) {
  const user = await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } }, { new: true });
  if (!user) throw new UnauthorizedError('User not found');
  await recordAudit({
    actorUserId: String(user._id),
    actorRole: user.role,
    studioId: user.studioId ? String(user.studioId) : undefined,
    action: 'AUTH_SESSIONS_REVOKED',
    resourceType: 'User',
    resourceId: String(user._id),
  });
  return { revoked: true };
}

export async function exchangeFirebaseSession(input: {
  idToken: string;
  role?: 'studio' | 'client';
  studioName?: string;
  name?: string;
}) {
  const verified = await verifyFirebaseIdToken(input.idToken);
  let user = await User.findOne({
    $or: [{ uid: verified.uid }, ...(verified.email ? [{ email: verified.email.toLowerCase() }] : [])],
  });

  let studio = null;
  if (user && verified.isMock && user.role !== 'client') {
    throw new ForbiddenError('Mock OAuth tokens cannot access privileged accounts');
  }
  if (!user) {
    const role: UserRole = input.role || 'client';
    user = await User.create({
      uid: verified.uid,
      role,
      email: verified.email?.toLowerCase(),
      phone: verified.phoneNumber,
      name: input.name || verified.name || verified.email?.split('@')[0] || 'SmartStudio User',
      permissions: role === 'studio' ? ['events:write', 'photos:write', 'team:manage'] : [],
      status: 'active',
      lastLoginAt: new Date(),
    });

    if (role === 'studio') {
      const sName = input.studioName || `${user.name} Studio`;
      const slug = await createUniqueStudioSlug(sName);
      studio = await Studio.create({
        name: sName,
        slug,
        ownerUid: user.uid,
        ownerId: user._id,
        email: user.email || `${user.uid}@smartstudio.ai`,
        branding: {
          primaryColor: '#111827',
          accentColor: '#7456F1',
          subdomain: slug,
          watermarkText: `${sName} Preview`,
          watermarkEnabled: true,
          watermarkOpacity: 0.35,
        },
        plan: 'free',
        status: 'active',
      });
      user.studioId = studio._id as any;
      await user.save();
    }
  } else {
    if (user.status === 'suspended') {
      throw new ForbiddenError('Account is suspended');
    }
    user.lastLoginAt = new Date();
    await user.save();
    if (user.studioId) {
      studio = await Studio.findById(user.studioId);
    }
  }

  const sessionToken = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return { token: sessionToken, user: sanitizeUser(user), studio };
}

export function sanitizeUser(user: any) {
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.passwordHash;
  return obj;
}
