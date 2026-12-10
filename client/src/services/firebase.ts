import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export async function signInWithGoogleAdapter(role: 'studio' | 'client' = 'studio'): Promise<{
  idToken: string;
  email: string;
  name: string;
}> {
  if (isFirebaseConfigured) {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      email: cred.user.email || '',
      name: cred.user.displayName || 'Google User',
    };
  }

  // Clean mock adapter when Firebase client keys aren't set
  const mockEmail = role === 'studio' ? 'studio@murlidharstudio.in' : 'client@example.com';
  const mockUid = role === 'studio' ? 'studio_seed_01' : 'client_seed_01';
  const mockName = role === 'studio' ? 'PARMAR GIRISHBHAI' : 'Meera Shah';
  return {
    idToken: `mock-firebase:${mockUid}:${mockEmail}:${mockName}`,
    email: mockEmail,
    name: mockName,
  };
}
