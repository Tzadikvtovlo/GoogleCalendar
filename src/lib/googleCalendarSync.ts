import { ComputedOccurrence, EventListDoc } from '../types/calendar';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export interface GoogleCalendarSummaryItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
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

function buildCalendarEventPayload(listId: string, occ: ComputedOccurrence) {
  const startDate = occ.gregorianIso;
  const endObj = new Date(occ.gregorianDate);
  endObj.setDate(endObj.getDate() + 1);
  const y = endObj.getFullYear();
  const m = String(endObj.getMonth() + 1).padStart(2, '0');
  const d = String(endObj.getDate()).padStart(2, '0');
  const endDate = `${y}-${m}-${d}`;

  return {
    summary: occ.renderedTitle,
    description: occ.renderedDescription,
    start: { date: startDate },
    end: { date: endDate },
    transparency: 'transparent',
    extendedProperties: {
      private: {
        hebrewListId: listId,
        hebrewOccKey: occ.occurrenceKey,
        hebrewEventId: occ.eventId,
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
  // Fetch all existing events tagged with this hebrewListId
  const existingMap = new Map<
    string,
    { id: string; summary: string; description: string; startDate: string }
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
        existingMap.set(occKey, {
          id: item.id,
          summary: item.summary || '',
          description: item.description || '',
          startDate: item.start?.date || '',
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
    if (!existing) {
      toCreate.push(occ);
    } else if (
      existing.summary !== occ.renderedTitle ||
      existing.description !== occ.renderedDescription ||
      existing.startDate !== occ.gregorianIso
    ) {
      toUpdate.push({ occurrence: occ, existingEventId: existing.id });
    } else {
      unchangedCount++;
    }
  }

  const toDelete: Array<{ googleEventId: string; summary: string; startDate: string }> = [];
  for (const [occKey, existing] of existingMap.entries()) {
    if (!desiredKeys.has(occKey)) {
      toDelete.push({
        googleEventId: existing.id,
        summary: existing.summary,
        startDate: existing.startDate,
      });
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
  onProgress?: (done: number, total: number, currentLabel: string) => void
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
        body: JSON.stringify(buildCalendarEventPayload(listId, occ)),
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
        body: JSON.stringify(buildCalendarEventPayload(listId, item.occurrence)),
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
