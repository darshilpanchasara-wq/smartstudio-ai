import bcrypt from 'bcryptjs';
import { User, UserRole } from '../users/user.model';
import { Studio } from '../studios/studio.model';
import { verifyFirebaseIdToken } from '../../config/firebase';
import { signSessionJwt } from '../../middleware/auth';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../utils/errors';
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

  const passwordHash = await bcrypt.hash(input.password, 10);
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
  });

  return { token, user: sanitizeUser(user), studio };
}

export async function loginWithPassword(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Invalid email or password');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Invalid email or password');
  }
  if (user.status === 'suspended') {
    throw new ForbiddenError('Account is suspended');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const studio = user.studioId ? await Studio.findById(user.studioId) : null;
  const token = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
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

  const token = signSessionJwt({
    userId: String(user._id),
    uid: user.uid,
    role: user.role,
    studioId: studio ? String(studio._id) : undefined,
  });

  return { token, user: sanitizeUser(user), studio };
}

export function sanitizeUser(user: any) {
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.passwordHash;
  return obj;
}
