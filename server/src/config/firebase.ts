import admin from 'firebase-admin';
import { env } from './env';
import { logger } from '../utils/logger';

let firebaseInitialized = false;

export function initFirebase(): void {
  if (firebaseInitialized || !env.hasFirebaseConfig) {
    if (!env.hasFirebaseConfig) {
      logger.info('Firebase credentials not provided; using local JWT + mock Firebase auth adapter');
    }
    return;
  }

  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
    logger.info('Firebase Admin SDK initialized');
  }
  firebaseInitialized = true;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  phoneNumber?: string;
  name?: string;
  provider?: string;
  isMock?: boolean;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  if (env.hasFirebaseConfig && admin.apps.length > 0) {
    const decoded = await admin.auth().verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email,
      phoneNumber: decoded.phone_number,
      name: decoded.name,
      provider: decoded.firebase?.sign_in_provider,
      isMock: false,
    };
  }

  // Mock tokens are strictly forbidden in production and cannot impersonate existing studio/admin accounts
  if (env.NODE_ENV !== 'production' && idToken.startsWith('mock-firebase:')) {
    const [, uid, email, name] = idToken.split(':');
    return {
      uid: uid || `mock_${Date.now()}`,
      email: email || undefined,
      name: name || 'Demo User',
      provider: 'mock-firebase',
      isMock: true,
    };
  }

  throw new Error('Firebase authentication is not enabled on this server');
}
