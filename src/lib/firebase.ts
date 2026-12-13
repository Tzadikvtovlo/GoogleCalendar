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
import { Firestore, getFirestore } from 'firebase/firestore';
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

export const CONTACTS_READ_SCOPES = [
  'https://www.googleapis.com/auth/contacts.readonly',
];

export const CONTACTS_WRITE_SCOPES = [
  'https://www.googleapis.com/auth/contacts',
];

// Basic identity-only provider for general app sign-in (openid / email / profile)
const loginProvider = new GoogleAuthProvider();
loginProvider.addScope('openid');
loginProvider.addScope('email');
loginProvider.addScope('profile');

// Strict in-memory caching only for Calendar & Contacts OAuth access tokens
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedContactsToken: string | null = null;
let cachedContactsScopeMode: 'read' | 'write' | null = null;
let cachedContactsExpiresAt = 0;

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface GisError {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

interface GoogleIdentityGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        hint?: string;
        prompt?: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (err: GisError) => void;
      }) => GisTokenClient;
    };
  };
}

let gsiLoadPromise: Promise<void> | null = null;

function loadGsiScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser'));
  }
  const existingGoogle = (window as unknown as { google?: GoogleIdentityGlobal }).google;
  if (existingGoogle?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      const checkReady = () => {
        const g = (window as unknown as { google?: GoogleIdentityGlobal }).google;
        if (g?.accounts?.oauth2?.initTokenClient) {
          resolve();
          return true;
        }
        return false;
      };
      if (checkReady()) return;
      existingScript.addEventListener('load', () => {
        if (!checkReady()) {
          gsiLoadPromise = null;
          reject(new Error('טעינת שירות ההרשאה של Google נכשלה'));
        }
      });
      existingScript.addEventListener('error', () => {
        gsiLoadPromise = null;
        reject(new Error('לא ניתן לטעון את ספריית ההזדהות של Google'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const g = (window as unknown as { google?: GoogleIdentityGlobal }).google;
      if (g?.accounts?.oauth2?.initTokenClient) {
        resolve();
      } else {
        gsiLoadPromise = null;
        reject(new Error('ספריית Google OAuth לא נטענה כראוי'));
      }
    };
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('לא ניתן להתחבר לשירות ההזדהות של Google (accounts.google.com)'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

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
      cachedTokenExpiresAt = 0;
      cachedContactsToken = null;
      cachedContactsScopeMode = null;
      cachedContactsExpiresAt = 0;
      onUserChange(null, null);
    } else {
      onUserChange(user, getAccessToken());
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
    accessToken: getAccessToken(),
  };
}

export async function authorizeCalendarToken(): Promise<string> {
  if (!isFirebaseConfigured) {
    throw new Error('חיבור Firebase טרם הוגדר בפרויקט זה.');
  }
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('מזהה OAuth Client חסר בהגדרות המערכת.');
  }

  await loadGsiScript();
  const g = (window as unknown as { google?: GoogleIdentityGlobal }).google;
  const initTokenClient = g?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) {
    throw new Error('לא ניתן לאתחל את חלון הרשאת Google Calendar.');
  }

  const userEmail = auth?.currentUser?.email || undefined;

  return await new Promise<string>((resolve, reject) => {
    let settled = false;
    const client = initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPES.join(' '),
      hint: userEmail,
      prompt: 'consent',
      callback: (resp) => {
        if (settled) return;
        settled = true;
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        if (!resp.access_token) {
          reject(new Error('לא התקבל אישור גישה ליומן גוגל'));
          return;
        }
        const ttlSec = Math.max(60, Number(resp.expires_in || 3600) - 60);
        cachedAccessToken = resp.access_token;
        cachedTokenExpiresAt = Date.now() + ttlSec * 1000;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        const t = String(err?.type || '');
        if (t === 'popup_failed_to_open') {
          reject(new Error('popup-blocked: הדפדפן חסם את החלון הקופץ של Google.'));
        } else if (t === 'popup_closed') {
          reject(new Error('popup-closed-by-user: חלון ההרשאה נסגר לפני השלמת האישור.'));
        } else {
          reject(new Error(err?.message || t || 'שגיאה בקבלת הרשאה ליומן גוגל'));
        }
      },
    });

    client.requestAccessToken({
      prompt: 'consent',
      ...(userEmail ? { hint: userEmail } : {}),
    });
  });
}

export function getAccessToken(): string | null {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  return null;
}

export function getContactsAccessToken(requiredMode: 'read' | 'write' = 'read'): string | null {
  if (cachedContactsToken && Date.now() < cachedContactsExpiresAt) {
    if (requiredMode === 'read' || cachedContactsScopeMode === 'write') {
      return cachedContactsToken;
    }
  }
  return null;
}

export async function authorizeContactsToken(mode: 'read' | 'write' = 'read'): Promise<string> {
  if (!isFirebaseConfigured) {
    throw new Error('חיבור Firebase טרם הוגדר בפרויקט זה.');
  }
  const existing = getContactsAccessToken(mode);
  if (existing) return existing;

  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('מזהה OAuth Client חסר בהגדרות המערכת.');
  }

  await loadGsiScript();
  const g = (window as unknown as { google?: GoogleIdentityGlobal }).google;
  const initTokenClient = g?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) {
    throw new Error('לא ניתן לאתחל את חלון הרשאת Google Contacts.');
  }

  const userEmail = auth?.currentUser?.email || undefined;
  const scopes = mode === 'write' ? CONTACTS_WRITE_SCOPES : CONTACTS_READ_SCOPES;

  return await new Promise<string>((resolve, reject) => {
    let settled = false;
    const client = initTokenClient({
      client_id: clientId,
      scope: scopes.join(' '),
      hint: userEmail,
      prompt: 'consent',
      callback: (resp) => {
        if (settled) return;
        settled = true;
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        if (!resp.access_token) {
          reject(new Error('לא התקבל אישור גישה לאנשי הקשר ב-Google'));
          return;
        }
        const ttlSec = Math.max(60, Number(resp.expires_in || 3600) - 60);
        cachedContactsToken = resp.access_token;
        cachedContactsScopeMode = mode;
        cachedContactsExpiresAt = Date.now() + ttlSec * 1000;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        const t = String(err?.type || '');
        if (t === 'popup_failed_to_open') {
          reject(new Error('popup-blocked: הדפדפן חסם את החלון הקופץ של Google.'));
        } else if (t === 'popup_closed') {
          reject(new Error('popup-closed-by-user: חלון ההרשאה נסגר לפני השלמת האישור.'));
        } else {
          reject(new Error(err?.message || t || 'שגיאה בקבלת הרשאה לאנשי קשר ב-Google'));
        }
      },
    });

    client.requestAccessToken({
      prompt: 'consent',
      ...(userEmail ? { hint: userEmail } : {}),
    });
  });
}

export async function logoutUser(): Promise<void> {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedContactsToken = null;
  cachedContactsScopeMode = null;
  cachedContactsExpiresAt = 0;
  if (auth) {
    await signOut(auth);
  }
}
