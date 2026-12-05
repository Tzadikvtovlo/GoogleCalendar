import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdarPreference,
  DEFAULT_TEMPLATES,
  EventListDoc,
  EventTemplates,
  HebrewEventDoc,
  MilestoneSettings,
  UserProfileDoc,
} from '../types/calendar';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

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

function sanitizeTemplates(t: EventTemplates): EventTemplates {
  const cleanPair = (p: { title: string; description: string }) => ({
    title: String(p.title || '').slice(0, 200),
    description: String(p.description || '').slice(0, 1000),
  });
  return {
    birthday: cleanPair(t.birthday),
    anniversary: cleanPair(t.anniversary),
    yahrzeit: cleanPair(t.yahrzeit),
    chalakah: cleanPair(t.chalakah),
    batMitzvah: cleanPair(t.batMitzvah),
    barMitzvah: cleanPair(t.barMitzvah),
  };
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<UserProfileDoc> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfileDoc;
      return data;
    }
    const payload = {
      uid: params.uid,
      displayName: (params.displayName || 'משתמש').slice(0, 120),
      email: (params.email || '').slice(0, 200),
      theme: 'light' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      email: payload.email,
      theme: 'light',
    };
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
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      displayName: (displayName || 'משתמש').slice(0, 120),
      email: (email || '').slice(0, 200),
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserLists(
  uid: string,
  onData: (lists: EventListDoc[]) => void
) {
  const path = 'lists';
  const q = query(collection(db, 'lists'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: EventListDoc[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<EventListDoc, 'id'>),
        id: d.id,
      }));
      items.sort((a, b) => a.name.localeCompare(b.name, 'he'));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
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
      milestones: input.milestones || {
        chalakah: true,
        batMitzvah: true,
        barMitzvah: true,
      },
      templates: sanitizeTemplates(input.templates || DEFAULT_TEMPLATES),
      googleCalendarId: '',
      googleCalendarSummary: '',
      lastSyncedIso: '',
      shareEnabled: false,
      shareId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'lists', listId), payload);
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
  }
): Promise<void> {
  const path = `lists/${listId}`;
  try {
    await updateDoc(doc(db, 'lists', listId), {
      name: updates.name.trim().slice(0, 100) || 'רשימה',
      description: updates.description.trim().slice(0, 500),
      yearsAhead: Math.max(1, Math.min(30, Math.floor(updates.yearsAhead || 10))),
      defaultAdarPreference: updates.defaultAdarPreference,
      milestones: updates.milestones,
      templates: sanitizeTemplates(updates.templates),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateListCalendarSync(
  listId: string,
  googleCalendarId: string,
  googleCalendarSummary: string,
  lastSyncedIso: string
): Promise<void> {
  const path = `lists/${listId}`;
  try {
    await updateDoc(doc(db, 'lists', listId), {
      googleCalendarId: googleCalendarId.slice(0, 256),
      googleCalendarSummary: googleCalendarSummary.slice(0, 150),
      lastSyncedIso: lastSyncedIso.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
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
    const eventsSnap = await getDocs(
      query(collection(db, 'lists', listId, 'events'), where('ownerId', '==', uid))
    );
    let batch = writeBatch(db);
    let count = 0;
    for (const d of eventsSnap.docs) {
      batch.delete(d.ref);
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    batch.delete(doc(db, 'lists', listId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeListEvents(
  listId: string,
  uid: string,
  onData: (events: HebrewEventDoc[]) => void
) {
  const path = `lists/${listId}/events`;
  const q = query(
    collection(db, 'lists', listId, 'events'),
    where('ownerId', '==', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: HebrewEventDoc[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<HebrewEventDoc, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

type EventPayloadInput = Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>;

function sanitizeEventFields(input: EventPayloadInput) {
  return {
    firstName: input.firstName.trim().slice(0, 80) || 'ללא שם',
    lastName: (input.lastName || '').trim().slice(0, 80),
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
    notes: (input.notes || '').trim().slice(0, 500),
  };
}

export async function addHebrewEvent(
  listId: string,
  ownerId: string,
  input: EventPayloadInput
): Promise<string> {
  const eventId = generateId('ev');
  const path = `lists/${listId}/events/${eventId}`;
  try {
    await setDoc(doc(db, 'lists', listId, 'events', eventId), {
      listId,
      ownerId,
      ...sanitizeEventFields(input),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
    await updateDoc(doc(db, 'lists', listId, 'events', eventId), {
      ...sanitizeEventFields(input),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHebrewEvent(listId: string, eventId: string): Promise<void> {
  const path = `lists/${listId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'lists', listId, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
    // Firestore batch limit is 500 operations; chunk safely at 400
    const ops: Array<() => void> = [];
    let batch = writeBatch(db);
    let countInBatch = 0;

    const commitIfNeeded = async () => {
      if (countInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        countInBatch = 0;
      }
    };

    for (const item of itemsToAdd) {
      const eventId = generateId('ev');
      const ref = doc(db, 'lists', listId, 'events', eventId);
      batch.set(ref, {
        listId,
        ownerId,
        ...sanitizeEventFields(item),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      countInBatch++;
      await commitIfNeeded();
    }

    for (const upd of itemsToUpdate) {
      const ref = doc(db, 'lists', listId, 'events', upd.eventId);
      batch.update(ref, {
        ...sanitizeEventFields(upd.data),
        updatedAt: serverTimestamp(),
      });
      countInBatch++;
      await commitIfNeeded();
    }

    if (countInBatch > 0) {
      await batch.commit();
    }
    void ops;
    return { added: itemsToAdd.length, updated: itemsToUpdate.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Public Read-Only Share Projection ----------

export async function syncSharedListSnapshot(
  list: EventListDoc,
  events: HebrewEventDoc[],
  enableShare: boolean
): Promise<string> {
  const shareId = list.shareId || generateShareToken();
  const listPath = `lists/${list.id}`;
  const sharedPath = `sharedLists/${shareId}`;

  try {
    // 1. Update private list share flag
    await updateDoc(doc(db, 'lists', list.id), {
      shareEnabled: enableShare,
      shareId,
      updatedAt: serverTimestamp(),
    });

    // 2. Create or update sharedLists/{shareId}
    const sharedRef = doc(db, 'sharedLists', shareId);
    let exists = false;
    try {
      const existingSnap = await getDoc(sharedRef);
      exists = existingSnap.exists();
    } catch {
      exists = false;
    }

    if (!exists) {
      await setDoc(sharedRef, {
        shareId,
        ownerId: list.ownerId,
        listId: list.id,
        title: list.name.slice(0, 100),
        description: list.description.slice(0, 500),
        yearsAhead: list.yearsAhead,
        defaultAdarPreference: list.defaultAdarPreference,
        milestones: list.milestones,
        templates: sanitizeTemplates(list.templates),
        active: enableShare,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(sharedRef, {
        title: list.name.slice(0, 100),
        description: list.description.slice(0, 500),
        yearsAhead: list.yearsAhead,
        defaultAdarPreference: list.defaultAdarPreference,
        milestones: list.milestones,
        templates: sanitizeTemplates(list.templates),
        active: enableShare,
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Sync shared events subcollection when enabled
    if (enableShare) {
      const existingSharedEvents = await getDocs(
        query(
          collection(db, 'sharedLists', shareId, 'events'),
          where('shareId', '==', shareId),
          where('isPublic', '==', true)
        )
      );
      const existingIds = new Set(existingSharedEvents.docs.map((d) => d.id));
      const currentIds = new Set(events.map((e) => e.id));

      let batch = writeBatch(db);
      let count = 0;

      for (const d of existingSharedEvents.docs) {
        if (!currentIds.has(d.id)) {
          batch.delete(d.ref);
          count++;
          if (count >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            count = 0;
          }
        }
      }

      for (const ev of events) {
        const ref = doc(db, 'sharedLists', shareId, 'events', ev.id);
        const sanitized = sanitizeEventFields(ev);
        if (existingIds.has(ev.id)) {
          batch.update(ref, {
            isPublic: true,
            ...sanitized,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            shareId,
            ownerId: list.ownerId,
            isPublic: true,
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        count++;
        if (count >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }

      if (count > 0) {
        await batch.commit();
      }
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
    const snap = await getDoc(doc(db, 'sharedLists', shareId));
    if (!snap.exists()) return null;
    const data = snap.data() as any;
    if (!data.active) return null;

    const evSnap = await getDocs(
      query(
        collection(db, 'sharedLists', shareId, 'events'),
        where('shareId', '==', shareId),
        where('isPublic', '==', true)
      )
    );

    const list: EventListDoc = {
      id: data.listId || shareId,
      ownerId: '',
      name: data.title,
      description: data.description || '',
      yearsAhead: data.yearsAhead || 10,
      defaultAdarPreference: data.defaultAdarPreference || 'adar_b',
      milestones: data.milestones,
      templates: data.templates,
      googleCalendarId: '',
      googleCalendarSummary: '',
      lastSyncedIso: '',
      shareEnabled: true,
      shareId,
    };

    const events: HebrewEventDoc[] = evSnap.docs.map((d) => {
      const ed = d.data() as any;
      return {
        id: d.id,
        listId: list.id,
        ownerId: '',
        firstName: ed.firstName,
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
        notes: ed.notes || '',
      };
    });

    return { list, events };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
