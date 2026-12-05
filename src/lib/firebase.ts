import { initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Firestore, doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const isFirebaseConfigured = Boolean(
  firebaseConfig &&
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id'
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const db: Firestore = app
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined)
  : (null as unknown as Firestore);
export const auth: Auth = app ? getAuth(app) : (null as unknown as Auth);

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.events',
];

// Basic identity-only provider for general app sign-in (openid / email / profile)
const loginProvider = new GoogleAuthProvider();
loginProvider.addScope('openid');
loginProvider.addScope('email');
loginProvider.addScope('profile');

// Strict in-memory caching only for Calendar OAuth access token
let cachedAccessToken: string | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!isFirebaseConfigured || !db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}
void testConnection();

export function initAuthListener(
  onUserChange: (user: User | null, accessToken: string | null) => void
) {
  if (!isFirebaseConfigured || !auth) {
    onUserChange(null, null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onUserChange(null, null);
    } else {
      onUserChange(user, cachedAccessToken);
    }
  });
}

export async function signInWithGoogle(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error(
      'חיבור Firebase טרם הוגדר בפרויקט זה. ניתן להמשיך במצב הדגמה או להגדיר Firebase לחשבון החדש.'
    );
  }
  const result = await signInWithPopup(auth, loginProvider);
  return {
    user: result.user,
    accessToken: null,
  };
}

export async function authorizeCalendarToken(): Promise<string> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('חיבור Firebase טרם הוגדר בפרויקט זה.');
  }
  const calendarProvider = new GoogleAuthProvider();
  for (const scope of CALENDAR_SCOPES) {
    calendarProvider.addScope(scope);
  }
  const customParams: Record<string, string> = {
    prompt: 'consent',
  };
  if (auth.currentUser?.email) {
    customParams.login_hint = auth.currentUser.email;
  }
  calendarProvider.setCustomParameters(customParams);

  const result = await signInWithPopup(auth, calendarProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('לא התקבל אישור גישה ליומן גוגל');
  }
  cachedAccessToken = credential.accessToken;
  return cachedAccessToken;
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export async function logoutUser(): Promise<void> {
  cachedAccessToken = null;
  if (auth) {
    await signOut(auth);
  }
}
