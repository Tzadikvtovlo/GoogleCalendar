import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdarPreference,
  ContactDoc,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EventListDoc,
  EventSubmissionDoc,
  EventTemplates,
  EventType,
  HebrewEventDoc,
  MilestoneSettings,
  ReminderSettings,
  SubmissionStatus,
  UserProfileDoc,
} from '../types/calendar';
import { OperationType, auth, handleFirestoreError } from './firebase';

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const DOC_PREFIX = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const REST_BASE = `https://firestore.googleapis.com/v1/${DOC_PREFIX}`;
const REQUEST_TIMEOUT_MS = 15000;

type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

interface FirestoreRestDoc {
  name: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

interface FirestoreWriteOp {
  update?: {
    name: string;
    fields: Record<string, FirestoreRestValue>;
  };
  updateMask?: {
    fieldPaths: string[];
  };
  currentDocument?: {
    exists: boolean;
  };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue: 'REQUEST_TIME';
  }>;
  delete?: string;
}

function randomAlphanumeric(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let rand = '';
  for (let i = 0; i < length; i++) {
    rand += chars.charAt(bytes[i] % chars.length);
  }
  return rand;
}

function generateId(prefix: string = 'id'): string {
  return `${prefix}_${randomAlphanumeric(16)}`;
}

export function generateShareToken(): string {
  return `sh_${randomAlphanumeric(24)}`;
}

function encodeValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeValue(item)) } };
  }
  if (typeof val === 'object') {
    return { mapValue: { fields: encodeFields(val as Record<string, unknown>) } };
  }
  return { stringValue: String(val) };
}

function encodeFields(obj: Record<string, unknown>): Record<string, FirestoreRestValue> {
  const out: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    out[k] = encodeValue(v);
  }
  return out;
}

function decodeValue(val: FirestoreRestValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((item) => decodeValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeDocument<T>(docObj: FirestoreRestDoc): T & { id: string } {
  const out: Record<string, unknown> = {};
  const fields = docObj.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeValue(v);
  }
  const id = docObj.name.split('/').pop() || '';
  return {
    ...(out as T),
    id,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('הבקשה לשרת הנתונים ארכה זמן רב מדי. אנא נסו שוב.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getAuthHeaders(requireAuth: boolean): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth?.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  } else if (requireAuth) {
    throw new Error('נדרשת התחברות למערכת');
  }
  return headers;
}

function encodeDocPath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function extractErrorMessage(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const parsed = JSON.parse(text) as
      | { error?: { message?: string; status?: string } }
      | Array<{ error?: { message?: string; status?: string } }>;
    const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    if (errObj?.message) {
      return `${errObj.status || res.status}: ${errObj.message}`;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${res.status}: ${text || res.statusText}`;
}

async function restGetDoc<T>(docPath: string, requireAuth: boolean): Promise<(T & { id: string }) | null> {
  const headers = await getAuthHeaders(requireAuth);
  const res = await fetchWithTimeout(`${REST_BASE}/${encodeDocPath(docPath)}`, {
    method: 'GET',
    headers,
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }
  const docObj = (await res.json()) as FirestoreRestDoc;
  return decodeDocument<T>(docObj);
}

interface QueryFilter {
  field: string;
  value: string | boolean | number;
}

async function restRunQuery<T>(
  parentSubpath: string,
  collectionId: string,
  filters: QueryFilter[],
  requireAuth: boolean
): Promise<Array<T & { id: string }>> {
  const headers = await getAuthHeaders(requireAuth);
  const encodedParent = parentSubpath ? `/${encodeDocPath(parentSubpath)}` : '';
  const url = `${REST_BASE}${encodedParent}:runQuery`;

  const fieldFilters = filters.map((f) => ({
    fieldFilter: {
      field: { fieldPath: f.field },
      op: 'EQUAL',
      value: encodeValue(f.value),
    },
  }));

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId }],
  };

  if (fieldFilters.length === 1) {
    structuredQuery.where = fieldFilters[0];
  } else if (fieldFilters.length > 1) {
    structuredQuery.where = {
      compositeFilter: {
        op: 'AND',
        filters: fieldFilters,
      },
    };
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ structuredQuery }),
  });

  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreRestDoc }>;
  const docs: Array<T & { id: string }> = [];
  for (const row of rows) {
    if (row.document) {
      docs.push(decodeDocument<T>(row.document));
    }
  }
  return docs;
}

async function restCommit(writes: FirestoreWriteOp[], requireAuth: boolean = true): Promise<void> {
  if (writes.length === 0) return;
  const headers = await getAuthHeaders(requireAuth);
  for (let i = 0; i < writes.length; i += 400) {
    const chunk = writes.slice(i, i + 400);
    const res = await fetchWithTimeout(`${REST_BASE}:commit`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ writes: chunk }),
    });
    if (!res.ok) {
      throw new Error(await extractErrorMessage(res));
    }
  }
}

function buildCreateWrite(docPath: string, data: Record<string, unknown>): FirestoreWriteOp {
  return {
    update: {
      name: `${DOC_PREFIX}/${docPath}`,
      fields: encodeFields(data),
    },
    currentDocument: { exists: false },
    updateTransforms: [
      { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
  };
}

function buildUpdateWrite(docPath: string, data: Record<string, unknown>): FirestoreWriteOp {
  return {
    update: {
      name: `${DOC_PREFIX}/${docPath}`,
      fields: encodeFields(data),
    },
    updateMask: {
      fieldPaths: Object.keys(data),
    },
    currentDocument: { exists: true },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
  };
}

function buildDeleteWrite(docPath: string): FirestoreWriteOp {
  return {
    delete: `${DOC_PREFIX}/${docPath}`,
  };
}

// ---------- Local Reactive Subscription Hub (over REST) ----------

const listSubscribersByUid = new Map<string, Set<(lists: EventListDoc[]) => void>>();
const eventSubscribersByKey = new Map<string, Set<(events: HebrewEventDoc[]) => void>>();
const contactSubscribersByUid = new Map<string, Set<(contacts: ContactDoc[]) => void>>();
const submissionSubscribersByKey = new Map<string, Set<(subs: EventSubmissionDoc[]) => void>>();

async function refreshUserLists(uid: string): Promise<void> {
  const subs = listSubscribersByUid.get(uid);
  if (!subs || subs.size === 0) return;
  try {
    const items = await restRunQuery<Omit<EventListDoc, 'id'>>(
      '',
      'lists',
      [{ field: 'ownerId', value: uid }],
      true
    );
    items.sort((a, b) => a.name.localeCompare(b.name, 'he'));
    for (const cb of subs) {
      cb(items);
    }
  } catch (error) {
    console.error('Failed refreshing user lists:', error);
  }
}

async function refreshListEvents(listId: string, uid: string): Promise<void> {
  const key = `${uid}::${listId}`;
  const subs = eventSubscribersByKey.get(key);
  if (!subs || subs.size === 0) return;
  try {
    const items = await restRunQuery<Omit<HebrewEventDoc, 'id'>>(
      `lists/${listId}`,
      'events',
      [{ field: 'ownerId', value: uid }],
      true
    );
    for (const cb of subs) {
      cb(items);
    }
  } catch (error) {
    console.error('Failed refreshing list events:', error);
  }
}

function sanitizeMilestones(m?: MilestoneSettings): MilestoneSettings {
  const src = m || ({} as MilestoneSettings);
  const y30 =
    src.yahrzeitDay30Rule === 'rosh_chodesh' ||
    src.yahrzeitDay30Rule === 'first_year_rosh_chodesh'
      ? src.yahrzeitDay30Rule
      : 'day29';
  const g30 = src.generalDay30Rule === 'day29' ? 'day29' : 'rosh_chodesh';
  const y11 = src.yahrzeit11MonthTiming === 'day_before' ? 'day_before' : 'exact';
  return {
    chalakah: src.chalakah !== false,
    batMitzvah: src.batMitzvah !== false,
    barMitzvah: src.barMitzvah !== false,
    yahrzeit11Months: src.yahrzeit11Months !== false,
    yahrzeit11MonthTiming: y11,
    roundYears: src.roundYears !== false,
    yahrzeitDay30Rule: y30,
    generalDay30Rule: g30,
  };
}

function sanitizeReminderSettings(r?: ReminderSettings): ReminderSettings {
  const src = r || DEFAULT_REMINDER_SETTINGS;
  const out: ReminderSettings = {
    enabled: Boolean(src.enabled),
    preset: src.preset || 'evening_before_20',
    advanceBeforeShabbatChag: src.advanceBeforeShabbatChag !== false,
    erevShabbatChagHour: Math.max(8, Math.min(16, Math.floor(Number(src.erevShabbatChagHour) || 13))),
    browserDigestEnabled: Boolean(src.browserDigestEnabled),
  };
  if (src.perTypePresets && typeof src.perTypePresets === 'object') {
    const allowedTypes = ['birthday', 'anniversary', 'yahrzeit', 'unspecified'];
    const cleanedPerType = {};
    for (const t of allowedTypes) {
      const val = src.perTypePresets[t];
      if (val && typeof val === 'string') {
        cleanedPerType[t] = val;
      }
    }
    if (Object.keys(cleanedPerType).length > 0) {
      out.perTypePresets = cleanedPerType;
    }
  }
  return out;
}

function sanitizeTemplates(t: EventTemplates): EventTemplates {
  const cleanPair = (p?: { title: string; description: string }) => ({
    title: String(p?.title || '').slice(0, 200),
    description: String(p?.description || '').slice(0, 1000),
  });
  return {
    birthday: cleanPair(t.birthday || DEFAULT_TEMPLATES.birthday),
    anniversary: cleanPair(t.anniversary || DEFAULT_TEMPLATES.anniversary),
    yahrzeit: cleanPair(t.yahrzeit || DEFAULT_TEMPLATES.yahrzeit),
    unspecified: cleanPair(t.unspecified || DEFAULT_TEMPLATES.unspecified),
    chalakah: cleanPair(t.chalakah || DEFAULT_TEMPLATES.chalakah),
    batMitzvah: cleanPair(t.batMitzvah || DEFAULT_TEMPLATES.batMitzvah),
    barMitzvah: cleanPair(t.barMitzvah || DEFAULT_TEMPLATES.barMitzvah),
    yahrzeit11Months: cleanPair(t.yahrzeit11Months || DEFAULT_TEMPLATES.yahrzeit11Months),
    roundBirthday: cleanPair(t.roundBirthday || DEFAULT_TEMPLATES.roundBirthday),
    roundAnniversary: cleanPair(t.roundAnniversary || DEFAULT_TEMPLATES.roundAnniversary),
  };
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<UserProfileDoc> {
  const path = `users/${params.uid}`;
  try {
    const existing = await restGetDoc<UserProfileDoc>(path, true);
    if (existing) {
      return existing;
    }
    const payload = {
      uid: params.uid,
      displayName: (params.displayName || 'משתמש').slice(0, 120),
      email: (params.email || '').slice(0, 200),
      theme: 'light' as const,
    };
    await restCommit([buildCreateWrite(path, payload)], true);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserTheme(
  uid: string,
  displayName: string,
  email: string,
  theme: 'light' | 'dark'
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await restCommit(
      [
        buildUpdateWrite(path, {
          displayName: (displayName || 'משתמש').slice(0, 120),
          email: (email || '').slice(0, 200),
          theme,
        }),
      ],
      true
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserLists(
  uid: string,
  onData: (lists: EventListDoc[]) => void
) {
  let subs = listSubscribersByUid.get(uid);
  if (!subs) {
    subs = new Set();
    listSubscribersByUid.set(uid, subs);
  }
  subs.add(onData);

  void refreshUserLists(uid);

  const pollId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void refreshUserLists(uid);
    }
  }, 25000);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void refreshUserLists(uid);
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.clearInterval(pollId);
    document.removeEventListener('visibilitychange', handleVisibility);
    const setRef = listSubscribersByUid.get(uid);
    if (setRef) {
      setRef.delete(onData);
      if (setRef.size === 0) {
        listSubscribersByUid.delete(uid);
      }
    }
  };
}

export async function createEventList(
  uid: string,
  input: {
    name: string;
    description?: string;
    yearsAhead?: number;
    defaultAdarPreference?: AdarPreference;
    milestones?: MilestoneSettings;
    templates?: EventTemplates;
    reminderSettings?: ReminderSettings;
  }
): Promise<EventListDoc> {
  const listId = generateId('lst');
  const path = `lists/${listId}`;
  try {
    const cleanName = input.name.trim().slice(0, 100) || 'הרשימה שלי';
    const payload = {
      ownerId: uid,
      name: cleanName,
      description: (input.description || '').trim().slice(0, 500),
      yearsAhead: Math.max(1, Math.min(30, Math.floor(input.yearsAhead || 10))),
      defaultAdarPreference: input.defaultAdarPreference || 'adar_b',
      milestones: sanitizeMilestones(input.milestones),
      templates: sanitizeTemplates(input.templates || DEFAULT_TEMPLATES),
      reminderSettings: sanitizeReminderSettings(input.reminderSettings),
      googleCalendarId: '',
      googleCalendarSummary: '',
      lastSyncedIso: '',
      lastSyncedHash: '',
      shareEnabled: false,
      shareId: '',
    };
    await restCommit([buildCreateWrite(path, payload)], true);
    await refreshUserLists(uid);
    return {
      ...payload,
      id: listId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateListSettings(
  listId: string,
  updates: {
    name: string;
    description: string;
    yearsAhead: number;
    defaultAdarPreference: AdarPreference;
    milestones: MilestoneSettings;
    templates: EventTemplates;
    reminderSettings?: ReminderSettings;
  }
): Promise<void> {
  const path = `lists/${listId}`;
  try {
    await restCommit(
      [
        buildUpdateWrite(path, {
          name: updates.name.trim().slice(0, 100) || 'רשימה',
          description: updates.description.trim().slice(0, 500),
          yearsAhead: Math.max(1, Math.min(30, Math.floor(updates.yearsAhead || 10))),
          defaultAdarPreference: updates.defaultAdarPreference,
          milestones: sanitizeMilestones(updates.milestones),
          templates: sanitizeTemplates(updates.templates),
          ...(updates.reminderSettings
            ? { reminderSettings: sanitizeReminderSettings(updates.reminderSettings) }
            : {}),
        }),
      ],
      true
    );
    const uid = auth?.currentUser?.uid;
    if (uid) {
      await refreshUserLists(uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateListCalendarSync(
  listId: string,
  googleCalendarId: string,
  googleCalendarSummary: string,
  lastSyncedIso: string,
  lastSyncedHash?: string
): Promise<void> {
  const path = `lists/${listId}`;
  try {
    await restCommit(
      [
        buildUpdateWrite(path, {
          googleCalendarId: googleCalendarId.slice(0, 256),
          googleCalendarSummary: googleCalendarSummary.slice(0, 150),
          lastSyncedIso: lastSyncedIso.slice(0, 40),
          ...(lastSyncedHash !== undefined ? { lastSyncedHash: lastSyncedHash.slice(0, 64) } : {}),
        }),
      ],
      true
    );
    const uid = auth?.currentUser?.uid;
    if (uid) {
      await refreshUserLists(uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEventList(listId: string): Promise<void> {
  const path = `lists/${listId}`;
  try {
    const uid = auth?.currentUser?.uid;
    if (!uid) {
      throw new Error('נדרשת התחברות למחיקת רשימה');
    }
    const existingEvents = await restRunQuery<Omit<HebrewEventDoc, 'id'>>(
      `lists/${listId}`,
      'events',
      [{ field: 'ownerId', value: uid }],
      true
    );
    const writes: FirestoreWriteOp[] = existingEvents.map((ev) =>
      buildDeleteWrite(`lists/${listId}/events/${ev.id}`)
    );
    writes.push(buildDeleteWrite(path));
    await restCommit(writes, true);
    await refreshUserLists(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeListEvents(
  listId: string,
  uid: string,
  onData: (events: HebrewEventDoc[]) => void
) {
  const key = `${uid}::${listId}`;
  let subs = eventSubscribersByKey.get(key);
  if (!subs) {
    subs = new Set();
    eventSubscribersByKey.set(key, subs);
  }
  subs.add(onData);

  void refreshListEvents(listId, uid);

  const pollId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void refreshListEvents(listId, uid);
    }
  }, 25000);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void refreshListEvents(listId, uid);
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.clearInterval(pollId);
    document.removeEventListener('visibilitychange', handleVisibility);
    const setRef = eventSubscribersByKey.get(key);
    if (setRef) {
      setRef.delete(onData);
      if (setRef.size === 0) {
        eventSubscribersByKey.delete(key);
      }
    }
  };
}

type EventPayloadInput = Omit<
  HebrewEventDoc,
  'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
>;

function sanitizeTimeField(val?: string): string {
  const clean = typeof val === 'string' ? val.trim() : '';
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(clean) ? clean : '';
}

function sanitizeEventFields(input: EventPayloadInput) {
  const cleanFirst = (input.firstName || '').trim().slice(0, 80);
  const cleanLast = (input.lastName || '').trim().slice(0, 80);
  const startTime = sanitizeTimeField(input.startTime);
  const endTime = startTime ? sanitizeTimeField(input.endTime) : '';
  const recurrenceFrequency: 'yearly' | 'monthly' =
    input.recurrenceFrequency === 'monthly' ? 'monthly' : 'yearly';
  const monthlyCount =
    recurrenceFrequency === 'monthly'
      ? Math.max(1, Math.min(120, Math.floor(Number(input.monthlyCount) || 12)))
      : 12;

  return {
    firstName: cleanFirst || (cleanLast ? '' : 'ללא שם'),
    lastName: cleanLast,
    eventType: input.eventType,
    gender: input.gender || 'unspecified',
    sourceCalendar: input.sourceCalendar,
    gregYear: Math.floor(input.gregYear || 0),
    gregMonth: Math.floor(input.gregMonth || 0),
    gregDay: Math.floor(input.gregDay || 0),
    afterSunset: Boolean(input.afterSunset),
    hebDay: Math.max(1, Math.min(30, Math.floor(input.hebDay))),
    hebMonth: Math.max(1, Math.min(13, Math.floor(input.hebMonth))),
    hebYear: Math.floor(input.hebYear || 0),
    adarPreference: input.adarPreference || 'adar_b',
    enableMilestones: Boolean(input.enableMilestones),
    startTime,
    endTime,
    recurrenceFrequency,
    ...(recurrenceFrequency === 'monthly' ? { monthlyCount } : {}),
    email: (input.email || '').trim().slice(0, 160),
    phone: (input.phone || '').trim().slice(0, 40),
    contactId: (input.contactId || '').trim().slice(0, 128),
    notes: (input.notes || '').trim().slice(0, 500),
  };
}

function sanitizeSharedEventFields(input: EventPayloadInput) {
  const full = sanitizeEventFields(input);
  const { email: _e, phone: _p, contactId: _c, ...publicOnly } = full;
  return publicOnly;
}

export async function addHebrewEvent(
  listId: string,
  ownerId: string,
  input: EventPayloadInput
): Promise<string> {
  const eventId = generateId('ev');
  const path = `lists/${listId}/events/${eventId}`;
  try {
    await restCommit(
      [
        buildCreateWrite(path, {
          listId,
          ownerId,
          ...sanitizeEventFields(input),
        }),
      ],
      true
    );
    await refreshListEvents(listId, ownerId);
    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHebrewEvent(
  listId: string,
  eventId: string,
  input: EventPayloadInput
): Promise<void> {
  const path = `lists/${listId}/events/${eventId}`;
  try {
    await restCommit([buildUpdateWrite(path, sanitizeEventFields(input))], true);
    const uid = auth?.currentUser?.uid;
    if (uid) {
      await refreshListEvents(listId, uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHebrewEvent(listId: string, eventId: string): Promise<void> {
  const path = `lists/${listId}/events/${eventId}`;
  try {
    await restCommit([buildDeleteWrite(path)], true);
    const uid = auth?.currentUser?.uid;
    if (uid) {
      await refreshListEvents(listId, uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkUpdateEventsType(
  listId: string,
  ownerId: string,
  events: HebrewEventDoc[],
  newType: EventType
): Promise<void> {
  const path = `lists/${listId}/events`;
  try {
    const writes: FirestoreWriteOp[] = events.map((ev) =>
      buildUpdateWrite(`lists/${listId}/events/${ev.id}`, {
        ...sanitizeEventFields({
          ...ev,
          eventType: newType,
          enableMilestones: newType === 'birthday' ? ev.enableMilestones : false,
        }),
      })
    );
    await restCommit(writes, true);
    await refreshListEvents(listId, ownerId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bulkTransferEvents(
  sourceListId: string,
  targetListId: string,
  ownerId: string,
  events: HebrewEventDoc[],
  mode: 'move' | 'copy'
): Promise<void> {
  const path = `lists/${targetListId}/events`;
  try {
    const writes: FirestoreWriteOp[] = [];
    for (const ev of events) {
      const newEventId = generateId('ev');
      writes.push(
        buildCreateWrite(`lists/${targetListId}/events/${newEventId}`, {
          listId: targetListId,
          ownerId,
          ...sanitizeEventFields(ev),
        })
      );
      if (mode === 'move' && sourceListId !== targetListId) {
        writes.push(buildDeleteWrite(`lists/${sourceListId}/events/${ev.id}`));
      }
    }
    await restCommit(writes, true);
    await refreshListEvents(sourceListId, ownerId);
    if (targetListId !== sourceListId) {
      await refreshListEvents(targetListId, ownerId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bulkImportEvents(
  listId: string,
  ownerId: string,
  itemsToAdd: EventPayloadInput[],
  itemsToUpdate: Array<{ eventId: string; data: EventPayloadInput }>
): Promise<{ added: number; updated: number }> {
  const path = `lists/${listId}/events`;
  try {
    const writes: FirestoreWriteOp[] = [];
    for (const item of itemsToAdd) {
      const eventId = generateId('ev');
      writes.push(
        buildCreateWrite(`lists/${listId}/events/${eventId}`, {
          listId,
          ownerId,
          ...sanitizeEventFields(item),
        })
      );
    }
    for (const upd of itemsToUpdate) {
      writes.push(
        buildUpdateWrite(
          `lists/${listId}/events/${upd.eventId}`,
          sanitizeEventFields(upd.data)
        )
      );
    }
    await restCommit(writes, true);
    await refreshListEvents(listId, ownerId);
    return { added: itemsToAdd.length, updated: itemsToUpdate.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Public Read-Only Share Projection ----------

export async function syncSharedListSnapshot(
  list: EventListDoc,
  events: HebrewEventDoc[],
  enableShare: boolean,
  allowSubmissions?: boolean
): Promise<string> {
  const shareId = list.shareId || generateShareToken();
  const listPath = `lists/${list.id}`;
  const sharedPath = `sharedLists/${shareId}`;
  const effectiveAllowSubmissions =
    allowSubmissions !== undefined ? Boolean(allowSubmissions) : Boolean(list.allowSubmissions);

  try {
    // 1. Update private list share flag
    await restCommit(
      [
        buildUpdateWrite(listPath, {
          shareEnabled: enableShare,
          shareId,
          allowSubmissions: effectiveAllowSubmissions,
        }),
      ],
      true
    );

    // 2. Create or update sharedLists/{shareId}
    const existingShared = await restGetDoc<Record<string, unknown>>(sharedPath, true);
    if (!existingShared) {
      await restCommit(
        [
          buildCreateWrite(sharedPath, {
            shareId,
            ownerId: list.ownerId,
            listId: list.id,
            title: list.name.slice(0, 100),
            description: list.description.slice(0, 500),
            yearsAhead: list.yearsAhead,
            defaultAdarPreference: list.defaultAdarPreference,
            milestones: sanitizeMilestones(list.milestones),
            templates: sanitizeTemplates(list.templates),
            active: enableShare,
            allowSubmissions: effectiveAllowSubmissions,
          }),
        ],
        true
      );
    } else {
      await restCommit(
        [
          buildUpdateWrite(sharedPath, {
            title: list.name.slice(0, 100),
            description: list.description.slice(0, 500),
            yearsAhead: list.yearsAhead,
            defaultAdarPreference: list.defaultAdarPreference,
            milestones: sanitizeMilestones(list.milestones),
            templates: sanitizeTemplates(list.templates),
            active: enableShare,
            allowSubmissions: effectiveAllowSubmissions,
          }),
        ],
        true
      );
    }

    // 3. Sync shared events subcollection when enabled
    if (enableShare) {
      const existingSharedEvents = await restRunQuery<Record<string, unknown>>(
        sharedPath,
        'events',
        [
          { field: 'shareId', value: shareId },
          { field: 'isPublic', value: true },
        ],
        true
      );
      const existingIds = new Set(existingSharedEvents.map((d) => d.id));
      const currentIds = new Set(events.map((e) => e.id));

      const writes: FirestoreWriteOp[] = [];
      for (const d of existingSharedEvents) {
        if (!currentIds.has(d.id)) {
          writes.push(buildDeleteWrite(`${sharedPath}/events/${d.id}`));
        }
      }
      for (const ev of events) {
        const sanitized = sanitizeSharedEventFields(ev);
        if (existingIds.has(ev.id)) {
          writes.push(
            buildUpdateWrite(`${sharedPath}/events/${ev.id}`, {
              isPublic: true,
              ...sanitized,
            })
          );
        } else {
          writes.push(
            buildCreateWrite(`${sharedPath}/events/${ev.id}`, {
              shareId,
              ownerId: list.ownerId,
              isPublic: true,
              ...sanitized,
            })
          );
        }
      }
      await restCommit(writes, true);
    }

    const uid = auth?.currentUser?.uid;
    if (uid) {
      await refreshUserLists(uid);
    }
    return shareId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${listPath} / ${sharedPath}`);
  }
}

export async function fetchSharedListPublic(shareId: string): Promise<{
  list: EventListDoc;
  events: HebrewEventDoc[];
} | null> {
  const path = `sharedLists/${shareId}`;
  try {
    const data = await restGetDoc<any>(path, false);
    if (!data || !data.active) return null;

    const evDocs = await restRunQuery<any>(
      path,
      'events',
      [
        { field: 'shareId', value: shareId },
        { field: 'isPublic', value: true },
      ],
      false
    );

    const list: EventListDoc = {
      id: data.listId || shareId,
      ownerId: '',
      name: data.title,
      description: data.description || '',
      yearsAhead: data.yearsAhead || 10,
      defaultAdarPreference: data.defaultAdarPreference || 'adar_b',
      milestones: {
        chalakah: true,
        batMitzvah: true,
        barMitzvah: true,
        yahrzeit11Months: true,
        roundYears: true,
        ...(data.milestones || {}),
      },
      templates: data.templates,
      googleCalendarId: '',
      googleCalendarSummary: '',
      lastSyncedIso: '',
      shareEnabled: true,
      shareId,
      allowSubmissions: Boolean(data.allowSubmissions),
    };

    const events: HebrewEventDoc[] = evDocs.map((ed) => ({
      id: ed.id,
      listId: list.id,
      ownerId: '',
      firstName: ed.firstName || '',
      lastName: ed.lastName || '',
      eventType: ed.eventType,
      gender: ed.gender || 'unspecified',
      sourceCalendar: ed.sourceCalendar,
      gregYear: ed.gregYear || 0,
      gregMonth: ed.gregMonth || 0,
      gregDay: ed.gregDay || 0,
      afterSunset: Boolean(ed.afterSunset),
      hebDay: ed.hebDay,
      hebMonth: ed.hebMonth,
      hebYear: ed.hebYear || 0,
      adarPreference: ed.adarPreference || 'adar_b',
      enableMilestones: Boolean(ed.enableMilestones),
      startTime: ed.startTime || '',
      endTime: ed.endTime || '',
      recurrenceFrequency: ed.recurrenceFrequency === 'monthly' ? 'monthly' : 'yearly',
      monthlyCount: typeof ed.monthlyCount === 'number' && ed.monthlyCount > 0 ? ed.monthlyCount : undefined,
      notes: ed.notes || '',
    }));

    return { list, events };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ---------- Private User Contacts Directory ----------

async function refreshUserContacts(uid: string): Promise<void> {
  const subs = contactSubscribersByUid.get(uid);
  if (!subs || subs.size === 0) return;
  try {
    const items = await restRunQuery<Omit<ContactDoc, 'id'>>(
      `users/${uid}`,
      'contacts',
      [{ field: 'ownerId', value: uid }],
      true
    );
    items.sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'he')
    );
    for (const cb of subs) {
      cb(items);
    }
  } catch (error) {
    console.error('Failed refreshing user contacts:', error);
  }
}

export function subscribeUserContacts(
  uid: string,
  onChange: (contacts: ContactDoc[]) => void
): () => void {
  let setRef = contactSubscribersByUid.get(uid);
  if (!setRef) {
    setRef = new Set();
    contactSubscribersByUid.set(uid, setRef);
  }
  setRef.add(onChange);
  void refreshUserContacts(uid);

  const pollId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void refreshUserContacts(uid);
    }
  }, 25000);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void refreshUserContacts(uid);
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.clearInterval(pollId);
    document.removeEventListener('visibilitychange', handleVisibility);
    const cur = contactSubscribersByUid.get(uid);
    if (cur) {
      cur.delete(onChange);
      if (cur.size === 0) contactSubscribersByUid.delete(uid);
    }
  };
}

export type ContactPayloadInput = Omit<
  ContactDoc,
  'id' | 'ownerId' | 'createdAt' | 'updatedAt'
>;

function sanitizeContactFields(input: ContactPayloadInput) {
  const cleanFirst = (input.firstName || '').trim().slice(0, 80);
  const cleanLast = (input.lastName || '').trim().slice(0, 80);
  const cleanTags = Array.from(
    new Set((input.tags || []).map((t) => String(t).trim().slice(0, 40)).filter(Boolean))
  ).slice(0, 25);
  return {
    firstName: cleanFirst || (cleanLast ? '' : 'ללא שם'),
    lastName: cleanLast,
    email: (input.email || '').trim().slice(0, 160),
    phone: (input.phone || '').trim().slice(0, 40),
    tags: cleanTags,
    notes: (input.notes || '').trim().slice(0, 500),
    ...(input.googleResourceName
      ? { googleResourceName: input.googleResourceName.trim().slice(0, 160) }
      : {}),
    ...(input.googleEtag
      ? { googleEtag: input.googleEtag.trim().slice(0, 160) }
      : {}),
  };
}

export async function addUserContact(
  uid: string,
  input: ContactPayloadInput
): Promise<string> {
  const contactId = generateId('ct');
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await restCommit(
      [
        buildCreateWrite(path, {
          ownerId: uid,
          ...sanitizeContactFields(input),
        }),
      ],
      true
    );
    await refreshUserContacts(uid);
    return contactId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserContact(
  uid: string,
  contactId: string,
  input: ContactPayloadInput
): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await restCommit(
      [
        buildUpdateWrite(path, {
          ...sanitizeContactFields(input),
        }),
      ],
      true
    );
    await refreshUserContacts(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await restCommit([buildDeleteWrite(path)], true);
    await refreshUserContacts(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reassignContactAcrossUserLists(
  uid: string,
  oldContactIds: string[],
  newContactId: string
): Promise<void> {
  const targetSet = new Set(oldContactIds.filter(Boolean));
  if (targetSet.size === 0) return;
  try {
    const userLists = await restRunQuery<Omit<EventListDoc, 'id'>>(
      '',
      'lists',
      [{ field: 'ownerId', value: uid }],
      true
    );
    for (const lst of userLists) {
      const listEvents = await restRunQuery<Omit<HebrewEventDoc, 'id'>>(
        `lists/${lst.id}`,
        'events',
        [{ field: 'ownerId', value: uid }],
        true
      );
      const writes = listEvents
        .filter((ev) => ev.contactId && targetSet.has(ev.contactId))
        .map((ev) =>
          buildUpdateWrite(`lists/${lst.id}/events/${ev.id}`, {
            contactId: newContactId.trim().slice(0, 128),
          })
        );
      if (writes.length > 0) {
        await restCommit(writes, true);
        await refreshListEvents(lst.id, uid);
      }
    }
  } catch (error) {
    console.error('Failed reassigning contact across user lists:', error);
  }
}

export async function bulkUpsertUserContacts(
  uid: string,
  toCreate: ContactPayloadInput[],
  toUpdate: Array<{ id: string; data: ContactPayloadInput }> = []
): Promise<{ added: number; updated: number }> {
  const path = `users/${uid}/contacts`;
  try {
    const writes: FirestoreWriteOp[] = [];
    for (const item of toCreate) {
      const contactId = generateId('ct');
      writes.push(
        buildCreateWrite(`users/${uid}/contacts/${contactId}`, {
          ownerId: uid,
          ...sanitizeContactFields(item),
        })
      );
    }
    for (const item of toUpdate) {
      writes.push(
        buildUpdateWrite(`users/${uid}/contacts/${item.id}`, {
          ...sanitizeContactFields(item.data),
        })
      );
    }
    await restCommit(writes, true);
    await refreshUserContacts(uid);
    return { added: toCreate.length, updated: toUpdate.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Public Submissions Queue ----------

export interface PublicSubmissionInput {
  submitterName: string;
  firstName: string;
  lastName: string;
  eventType: HebrewEventDoc['eventType'];
  gender: HebrewEventDoc['gender'];
  sourceCalendar: HebrewEventDoc['sourceCalendar'];
  gregYear: number;
  gregMonth: number;
  gregDay: number;
  afterSunset: boolean;
  hebDay: number;
  hebMonth: number;
  hebYear: number;
  adarPreference: AdarPreference;
  startTime?: string;
  endTime?: string;
  email?: string;
  phone?: string;
  notes: string;
}

export async function submitPublicEvent(
  shareId: string,
  input: PublicSubmissionInput
): Promise<string> {
  const sharedPath = `sharedLists/${shareId}`;
  const sharedDoc = await restGetDoc<Record<string, unknown>>(sharedPath, false);
  if (!sharedDoc || !sharedDoc.active || !sharedDoc.allowSubmissions) {
    throw new Error('שליחת תאריכים אינה זמינה עבור קישור זה.');
  }
  const ownerId = String(sharedDoc.ownerId || '');
  const listId = String(sharedDoc.listId || '');
  if (!ownerId || !listId) {
    throw new Error('הרשימה המשותפת אינה תקינה לשליחת הצעות.');
  }

  const subId = generateId('sub');
  const subPath = `sharedLists/${shareId}/submissions/${subId}`;
  const cleanStartTime = sanitizeTimeField(input.startTime);
  const cleanEndTime = cleanStartTime ? sanitizeTimeField(input.endTime) : '';
  const cleanFirst = (input.firstName || '').trim().slice(0, 80);
  const cleanLast = (input.lastName || '').trim().slice(0, 80);

  await restCommit(
    [
      buildCreateWrite(subPath, {
        shareId,
        listId,
        ownerId,
        submitterName: (input.submitterName || cleanFirst || 'אורח').trim().slice(0, 100),
        firstName: cleanFirst || (cleanLast ? '' : 'ללא שם'),
        lastName: cleanLast,
        eventType: input.eventType,
        gender: input.gender || 'unspecified',
        sourceCalendar: input.sourceCalendar,
        gregYear: Math.floor(input.gregYear || 0),
        gregMonth: Math.floor(input.gregMonth || 0),
        gregDay: Math.floor(input.gregDay || 0),
        afterSunset: Boolean(input.afterSunset),
        hebDay: Math.max(1, Math.min(30, Math.floor(input.hebDay))),
        hebMonth: Math.max(1, Math.min(13, Math.floor(input.hebMonth))),
        hebYear: Math.floor(input.hebYear || 0),
        adarPreference: input.adarPreference || 'adar_b',
        startTime: cleanStartTime,
        endTime: cleanEndTime,
        email: (input.email || '').trim().slice(0, 160),
        phone: (input.phone || '').trim().slice(0, 40),
        notes: (input.notes || '').trim().slice(0, 500),
        status: 'pending',
      }),
    ],
    false
  );
  return subId;
}

export async function refreshShareSubmissions(shareId: string, uid: string): Promise<void> {
  const key = `${uid}::${shareId}`;
  const subs = submissionSubscribersByKey.get(key);
  if (!subs || subs.size === 0) return;
  try {
    const items = await restRunQuery<Omit<EventSubmissionDoc, 'id'>>(
      `sharedLists/${shareId}`,
      'submissions',
      [{ field: 'ownerId', value: uid }],
      true
    );
    for (const cb of subs) {
      cb(items);
    }
  } catch (error) {
    console.error('Failed refreshing share submissions:', error);
  }
}

export function subscribeShareSubmissions(
  shareId: string,
  uid: string,
  onChange: (subs: EventSubmissionDoc[]) => void
): () => void {
  const key = `${uid}::${shareId}`;
  let setRef = submissionSubscribersByKey.get(key);
  if (!setRef) {
    setRef = new Set();
    submissionSubscribersByKey.set(key, setRef);
  }
  setRef.add(onChange);
  void refreshShareSubmissions(shareId, uid);

  const pollId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void refreshShareSubmissions(shareId, uid);
    }
  }, 25000);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void refreshShareSubmissions(shareId, uid);
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.clearInterval(pollId);
    document.removeEventListener('visibilitychange', handleVisibility);
    const cur = submissionSubscribersByKey.get(key);
    if (cur) {
      cur.delete(onChange);
      if (cur.size === 0) submissionSubscribersByKey.delete(key);
    }
  };
}

export async function updateSubmissionStatus(
  shareId: string,
  submissionId: string,
  status: SubmissionStatus,
  uid: string
): Promise<void> {
  const path = `sharedLists/${shareId}/submissions/${submissionId}`;
  try {
    await restCommit([buildUpdateWrite(path, { status })], true);
    await refreshShareSubmissions(shareId, uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShareSubmission(
  shareId: string,
  submissionId: string,
  uid: string
): Promise<void> {
  const path = `sharedLists/${shareId}/submissions/${submissionId}`;
  try {
    await restCommit([buildDeleteWrite(path)], true);
    await refreshShareSubmissions(shareId, uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
