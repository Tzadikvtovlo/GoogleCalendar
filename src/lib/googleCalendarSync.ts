import { ComputedOccurrence, DEFAULT_REMINDER_SETTINGS, EventListDoc, ReminderSettings } from '../types/calendar';
import { computeReminderForDate, decodeEventNotes, isValidTimeHHMM } from './hebrewEngine';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export interface GoogleCalendarSummaryItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
}

export interface GoogleCalendarRawEvent {
  googleEventId: string;
  recurringEventId?: string;
  summary: string;
  description: string;
  startRaw: string;
  hasEveningTime: boolean;
  isRecurring: boolean;
  extendedPrivate?: Record<string, string>;
}

export interface SyncDiffItem {
  occurrence: ComputedOccurrence;
  existingEventId?: string;
}

export interface CalendarSyncPlan {
  calendarId: string;
  calendarSummary: string;
  toCreate: ComputedOccurrence[];
  toUpdate: SyncDiffItem[];
  toDelete: Array<{ googleEventId: string; summary: string; startDate: string }>;
  unchangedCount: number;
}

function formatDateIso(dObj: Date): string {
  const y = dObj.getFullYear();
  const m = String(dObj.getMonth() + 1).padStart(2, '0');
  const d = String(dObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveTimedEndGoogle(
  startDate: Date,
  startHHMM: string,
  endHHMM?: string
): { endIsoDate: string; endHHMM: string } {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const startTotal = sh * 60 + sm;
  if (isValidTimeHHMM(endHHMM)) {
    const [eh, em] = endHHMM.trim().split(':').map(Number);
    const endTotal = eh * 60 + em;
    const endObj = new Date(startDate);
    if (endTotal <= startTotal) {
      endObj.setDate(endObj.getDate() + 1);
    }
    return { endIsoDate: formatDateIso(endObj), endHHMM: endHHMM.trim() };
  }
  const endTotal = startTotal + 60;
  const endObj = new Date(startDate);
  if (endTotal >= 24 * 60) {
    endObj.setDate(endObj.getDate() + 1);
  }
  const normTotal = endTotal % (24 * 60);
  const eh = String(Math.floor(normTotal / 60)).padStart(2, '0');
  const em = String(normTotal % 60).padStart(2, '0');
  return { endIsoDate: formatDateIso(endObj), endHHMM: `${eh}:${em}` };
}

function getOccurrenceTimeKey(occ: ComputedOccurrence): string {
  if (!occ.isTimed || !isValidTimeHHMM(occ.startTime)) return '';
  const s = occ.startTime.trim();
  const e = isValidTimeHHMM(occ.endTime) ? occ.endTime.trim() : '';
  return `${s}-${e}`;
}

function getReminderMinutesForOccurrence(
  occ: ComputedOccurrence,
  reminderSettings?: ReminderSettings
): number | null {
  const cfg = reminderSettings || DEFAULT_REMINDER_SETTINGS;
  const effectivePreset = (occ.event.eventType && cfg.perTypePresets?.[occ.event.eventType]) || cfg.preset;
  if (!cfg.enabled || effectivePreset === 'none') return null;
  const info =
    occ.reminderInfo ||
    computeReminderForDate(
      occ.gregorianDate,
      cfg,
      occ.isTimed && isValidTimeHHMM(occ.startTime) ? occ.startTime : undefined,
      occ.event.eventType
    );
  return info ? info.minutesBeforeStart : null;
}

function buildCalendarEventPayload(
  listId: string,
  occ: ComputedOccurrence,
  reminderSettings?: ReminderSettings
) {
  const startDate = occ.gregorianIso;
  const isTimed = Boolean(occ.isTimed && isValidTimeHHMM(occ.startTime));

  let startField: { date?: string; dateTime?: string; timeZone?: string };
  let endField: { date?: string; dateTime?: string; timeZone?: string };

  if (isTimed && occ.startTime) {
    const startHHMM = occ.startTime.trim();
    const { endIsoDate, endHHMM } = resolveTimedEndGoogle(
      occ.gregorianDate,
      startHHMM,
      occ.endTime
    );
    startField = {
      dateTime: `${startDate}T${startHHMM}:00`,
      timeZone: 'Asia/Jerusalem',
    };
    endField = {
      dateTime: `${endIsoDate}T${endHHMM}:00`,
      timeZone: 'Asia/Jerusalem',
    };
  } else {
    const endObj = new Date(occ.gregorianDate);
    endObj.setDate(endObj.getDate() + 1);
    startField = { date: startDate };
    endField = { date: formatDateIso(endObj) };
  }

  const remMinutes = getReminderMinutesForOccurrence(occ, reminderSettings);
  const reminders =
    remMinutes !== null
      ? {
          useDefault: false,
          overrides: [{ method: 'popup', minutes: remMinutes }],
        }
      : {
          useDefault: false,
          overrides: [],
        };

  return {
    summary: occ.renderedTitle,
    description: occ.renderedDescription,
    start: startField,
    end: endField,
    ...(occ.milestone === 'roundYear' ? { colorId: '5' } : {}),
    transparency: isTimed ? 'opaque' : 'transparent',
    reminders,
    extendedProperties: {
      private: {
        hebrewListId: listId,
        hebrewOccKey: occ.occurrenceKey,
        hebrewEventId: occ.eventId,
        hebrewDay: String(occ.event.hebDay),
        hebrewMonth: String(occ.event.hebMonth),
        hebrewYear: String(occ.event.hebYear || 0),
        hebrewEventType: occ.event.eventType,
        hebrewFirstName: occ.event.firstName.slice(0, 80),
        hebrewLastName: occ.event.lastName.slice(0, 80),
        hebrewTimeKey: getOccurrenceTimeKey(occ),
        hebrewReminderMin: remMinutes !== null ? String(remMinutes) : 'none',
      },
    },
  };
}

export async function fetchWritableCalendars(
  accessToken: string
): Promise<GoogleCalendarSummaryItem[]> {
  const res = await fetch(
    `${CALENDAR_API_BASE}/users/me/calendarList?minAccessRole=writer&maxResults=100`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`שגיאה בטעינת יומני גוגל (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.items || []).map((item: any) => ({
    id: item.id,
    summary: item.summaryOverride || item.summary || item.id,
    primary: Boolean(item.primary),
    accessRole: item.accessRole,
  }));
}

export async function fetchReadableCalendars(
  accessToken: string
): Promise<GoogleCalendarSummaryItem[]> {
  const res = await fetch(
    `${CALENDAR_API_BASE}/users/me/calendarList?maxResults=100`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`שגיאה בטעינת יומני גוגל (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.items || []).map((item: any) => ({
    id: item.id,
    summary: item.summaryOverride || item.summary || item.id,
    primary: Boolean(item.primary),
    accessRole: item.accessRole,
  }));
}

function checkGoogleDateTimeEvening(dateTime?: string): boolean {
  if (!dateTime) return false;
  const match = dateTime.match(/T(\d{2}):(\d{2})/);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour > 18 || (hour === 18 && minute >= 30);
}

export async function fetchGoogleCalendarEventsForImport(
  accessToken: string,
  calendarId: string
): Promise<GoogleCalendarRawEvent[]> {
  const items: GoogleCalendarRawEvent[] = [];
  let pageToken: string | undefined;
  let pages = 0;

  do {
    const params = new URLSearchParams({
      maxResults: '250',
      singleEvents: 'false',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(
      `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`שגיאה בקריאת אירועי היומן (${res.status}): ${errText}`);
    }
    const data = await res.json();
    for (const ev of data.items || []) {
      if (ev.status === 'cancelled') continue;
      const startDate: string = ev.start?.date || ev.start?.dateTime || '';
      if (!startDate) continue;
      items.push({
        googleEventId: ev.id,
        recurringEventId: ev.recurringEventId || undefined,
        summary: ev.summary || '',
        description: ev.description || '',
        startRaw: startDate,
        hasEveningTime: checkGoogleDateTimeEvening(ev.start?.dateTime),
        isRecurring: Array.isArray(ev.recurrence) && ev.recurrence.length > 0,
        extendedPrivate: ev.extendedProperties?.private || undefined,
      });
    }
    pageToken = data.nextPageToken;
    pages++;
  } while (pageToken && pages < 12);

  return items;
}

export async function createDedicatedCalendar(
  accessToken: string,
  summary: string,
  description?: string
): Promise<GoogleCalendarSummaryItem> {
  const res = await fetch(`${CALENDAR_API_BASE}/calendars`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary,
      description: description || 'יומן אירועים ותאריכים עבריים שנוצר אוטומטית',
      timeZone: 'Asia/Jerusalem',
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`לא ניתן ליצור יומן חדש (${res.status}): ${errText}`);
  }
  const created = await res.json();
  return {
    id: created.id,
    summary: created.summary,
    primary: false,
    accessRole: 'owner',
  };
}

export async function planCalendarSync(
  accessToken: string,
  calendarId: string,
  calendarSummary: string,
  list: EventListDoc,
  occurrences: ComputedOccurrence[]
): Promise<CalendarSyncPlan> {
  // Collect any original Google Calendar event IDs linked to imported events in this list
  const legacyGoogleIds = new Set<string>();
  const seenEventIds = new Set<string>();
  for (const occ of occurrences) {
    if (seenEventIds.has(occ.eventId)) continue;
    seenEventIds.add(occ.eventId);
    const decoded = decodeEventNotes(occ.event.notes);
    for (const gid of decoded.sourceGoogleEventIds) {
      legacyGoogleIds.add(gid);
    }
  }

  // Fetch existing events tagged with this hebrewListId
  const existingMap = new Map<
    string,
    {
      id: string;
      summary: string;
      description: string;
      startDate: string;
      isTimed: boolean;
      timeKey?: string;
      reminderMin?: string;
    }
  >();
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      maxResults: '250',
      singleEvents: 'false',
      privateExtendedProperty: `hebrewListId=${list.id}`,
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(
      `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`שגיאה בקריאת אירועי היומן (${res.status}): ${errText}`);
    }

    const data = await res.json();
    for (const item of data.items || []) {
      const occKey = item.extendedProperties?.private?.hebrewOccKey;
      if (occKey) {
        const startDateStr =
          item.start?.date || (item.start?.dateTime ? String(item.start.dateTime).slice(0, 10) : '');
        existingMap.set(occKey, {
          id: item.id,
          summary: item.summary || '',
          description: item.description || '',
          startDate: startDateStr,
          isTimed: Boolean(item.start?.dateTime),
          timeKey: item.extendedProperties?.private?.hebrewTimeKey,
          reminderMin: item.extendedProperties?.private?.hebrewReminderMin,
        });
      }
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  const desiredKeys = new Set<string>();
  const toCreate: ComputedOccurrence[] = [];
  const toUpdate: SyncDiffItem[] = [];
  let unchangedCount = 0;

  for (const occ of occurrences) {
    desiredKeys.add(occ.occurrenceKey);
    const existing = existingMap.get(occ.occurrenceKey);
    const remMin = getReminderMinutesForOccurrence(occ, list.reminderSettings);
    const desiredRemTag = remMin !== null ? String(remMin) : 'none';
    const desiredTimeKey = getOccurrenceTimeKey(occ);
    const desiredIsTimed = Boolean(occ.isTimed && isValidTimeHHMM(occ.startTime));
    if (!existing) {
      toCreate.push(occ);
    } else if (
      existing.summary !== occ.renderedTitle ||
      existing.description !== occ.renderedDescription ||
      existing.startDate !== occ.gregorianIso ||
      existing.isTimed !== desiredIsTimed ||
      (existing.timeKey !== undefined ? existing.timeKey !== desiredTimeKey : desiredTimeKey !== '') ||
      (existing.reminderMin !== undefined && existing.reminderMin !== desiredRemTag) ||
      (existing.reminderMin === undefined && remMin !== null)
    ) {
      toUpdate.push({ occurrence: occ, existingEventId: existing.id });
    } else {
      unchangedCount++;
    }
  }

  const toDelete: Array<{ googleEventId: string; summary: string; startDate: string }> = [];
  const scheduledDeleteIds = new Set<string>();
  for (const [occKey, existing] of existingMap.entries()) {
    if (!desiredKeys.has(occKey)) {
      toDelete.push({
        googleEventId: existing.id,
        summary: existing.summary,
        startDate: existing.startDate,
      });
      scheduledDeleteIds.add(existing.id);
    }
  }

  // If this list includes events imported directly from this Google Calendar (without hebrewListId tags yet),
  // look up those exact legacy Google event IDs so they get replaced cleanly instead of duplicated.
  if (legacyGoogleIds.size > 0) {
    const existingTaggedIds = new Set(Array.from(existingMap.values()).map((x) => x.id));
    const unresolvedIds = Array.from(legacyGoogleIds).filter(
      (gid) => !existingTaggedIds.has(gid) && !scheduledDeleteIds.has(gid)
    );
    if (unresolvedIds.length > 0) {
      let scanToken: string | undefined;
      let pages = 0;
      const unresolvedSet = new Set(unresolvedIds);
      do {
        const params = new URLSearchParams({
          maxResults: '250',
          singleEvents: 'false',
        });
        if (scanToken) params.set('pageToken', scanToken);
        const res = await fetch(
          `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!res.ok) break;
        const data = await res.json();
        for (const ev of data.items || []) {
          if (ev.status === 'cancelled') continue;
          if (unresolvedSet.has(ev.id) && !scheduledDeleteIds.has(ev.id)) {
            toDelete.push({
              googleEventId: ev.id,
              summary: `${ev.summary || 'אירוע מקורי'} (יוחלף בגרסה עברית)`,
              startDate: ev.start?.date || ev.start?.dateTime || '',
            });
            scheduledDeleteIds.add(ev.id);
          }
        }
        scanToken = data.nextPageToken;
        pages++;
      } while (scanToken && scheduledDeleteIds.size < existingMap.size + unresolvedSet.size && pages < 12);
    }
  }

  return {
    calendarId,
    calendarSummary,
    toCreate,
    toUpdate,
    toDelete,
    unchangedCount,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function executeCalendarSync(
  accessToken: string,
  listId: string,
  plan: CalendarSyncPlan,
  onProgress?: (done: number, total: number, currentLabel: string) => void,
  reminderSettings?: ReminderSettings
): Promise<{ created: number; updated: number; deleted: number; errors: string[] }> {
  const total = plan.toCreate.length + plan.toUpdate.length + plan.toDelete.length;
  let done = 0;
  let created = 0;
  let updated = 0;
  let deleted = 0;
  const errors: string[] = [];
  const baseUrl = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(plan.calendarId)}/events`;

  for (const occ of plan.toCreate) {
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildCalendarEventPayload(listId, occ, reminderSettings)),
      });
      if (!res.ok) {
        errors.push(`יצירה נכשלה (${occ.renderedTitle}): ${res.status}`);
      } else {
        created++;
      }
    } catch (e: any) {
      errors.push(`שגיאה ביצירה (${occ.renderedTitle}): ${e?.message || 'שגיאת רשת'}`);
    }
    done++;
    onProgress?.(done, total, `מוסיף: ${occ.renderedTitle}`);
    await sleep(110);
  }

  for (const item of plan.toUpdate) {
    if (!item.existingEventId) continue;
    try {
      const res = await fetch(`${baseUrl}/${encodeURIComponent(item.existingEventId)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildCalendarEventPayload(listId, item.occurrence, reminderSettings)),
      });
      if (!res.ok) {
        errors.push(`עדכון נכשל (${item.occurrence.renderedTitle}): ${res.status}`);
      } else {
        updated++;
      }
    } catch (e: any) {
      errors.push(`שגיאה בעדכון (${item.occurrence.renderedTitle}): ${e?.message || 'שגיאת רשת'}`);
    }
    done++;
    onProgress?.(done, total, `מעדכן: ${item.occurrence.renderedTitle}`);
    await sleep(110);
  }

  for (const del of plan.toDelete) {
    try {
      const res = await fetch(`${baseUrl}/${encodeURIComponent(del.googleEventId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok && res.status !== 404 && res.status !== 410) {
        errors.push(`מחיקה נכשלה (${del.summary}): ${res.status}`);
      } else {
        deleted++;
      }
    } catch (e: any) {
      errors.push(`שגיאה במחיקה (${del.summary}): ${e?.message || 'שגיאת רשת'}`);
    }
    done++;
    onProgress?.(done, total, `מסיר אירוע ישן: ${del.summary}`);
    await sleep(110);
  }

  return { created, updated, deleted, errors };
}
