import { months } from '@hebcal/hdate';
import {
  AdarPreference,
  EventType,
  Gender,
  HebrewEventDoc,
} from '../types/calendar';
import {
  convertGregorianToHebrew,
  decodeEventNotes,
  encodeEventNotes,
  formatHebrewDate,
} from './hebrewEngine';
import { GoogleCalendarRawEvent } from './googleCalendarSync';

export interface RawCalendarEvent {
  sourceId: string;
  uid?: string;
  recurringEventId?: string;
  summary: string;
  description: string;
  categories?: string;
  startYear: number;
  startMonth: number;
  startDay: number;
  hasEveningTime: boolean;
  isRecurring: boolean;
  extendedPrivate?: Record<string, string>;
}

export interface ImportedEventCandidate {
  tempId: string;
  selected: boolean;
  firstName: string;
  lastName: string;
  eventType: EventType;
  gender: Gender;
  sourceCalendar: 'gregorian' | 'hebrew';
  gregYear: number;
  gregMonth: number;
  gregDay: number;
  afterSunset: boolean;
  hebDay: number;
  hebMonth: number;
  hebYear: number;
  adarPreference: AdarPreference;
  enableMilestones: boolean;
  cleanNotes: string;
  sourceGoogleEventIds: string[];
  originalSummary: string;
  occurrenceCountMerged: number;
  hasLosslessMetadata: boolean;
}

function unescapeIcsText(val: string): string {
  return (val || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateValue(rawVal: string): {
  year: number;
  month: number;
  day: number;
  hasEveningTime: boolean;
} | null {
  const clean = (rawVal || '').trim();
  // YYYYMMDD or YYYYMMDDTHHMMSS(Z)
  const compact = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
  if (compact) {
    const year = Number(compact[1]);
    const month = Number(compact[2]);
    const day = Number(compact[3]);
    let hasEveningTime = false;
    if (compact[4] !== undefined && compact[5] !== undefined) {
      const hour = Number(compact[4]);
      const minute = Number(compact[5]);
      hasEveningTime = hour > 18 || (hour === 18 && minute >= 30);
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, hasEveningTime };
    }
  }
  // YYYY-MM-DD(THH:MM:SS)
  const iso = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{2}):(\d{2}))?/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    let hasEveningTime = false;
    if (iso[4] !== undefined && iso[5] !== undefined) {
      const hour = Number(iso[4]);
      const minute = Number(iso[5]);
      hasEveningTime = hour > 18 || (hour === 18 && minute >= 30);
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, hasEveningTime };
    }
  }
  return null;
}

export function parseIcsFileContent(icsText: string): {
  calendarName: string;
  rawEvents: RawCalendarEvent[];
} {
  // Unfold RFC 5545 folded lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  let calendarName = '';
  const rawEvents: RawCalendarEvent[] = [];

  let inEvent = false;
  let alarmDepth = 0;
  let current: {
    uid: string;
    summary: string;
    description: string;
    categories: string;
    dtStartRaw: string;
    isRecurring: boolean;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (!line) continue;

    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      inEvent = true;
      alarmDepth = 0;
      current = {
        uid: '',
        summary: '',
        description: '',
        categories: '',
        dtStartRaw: '',
        isRecurring: false,
      };
      continue;
    }

    if (upper === 'END:VEVENT') {
      if (inEvent && current && current.dtStartRaw) {
        const parsedDate = parseIcsDateValue(current.dtStartRaw);
        if (parsedDate) {
          rawEvents.push({
            sourceId: current.uid || `ics_${rawEvents.length}`,
            uid: current.uid || undefined,
            summary: unescapeIcsText(current.summary),
            description: unescapeIcsText(current.description),
            categories: unescapeIcsText(current.categories),
            startYear: parsedDate.year,
            startMonth: parsedDate.month,
            startDay: parsedDate.day,
            hasEveningTime: parsedDate.hasEveningTime,
            isRecurring: current.isRecurring,
          });
        }
      }
      inEvent = false;
      alarmDepth = 0;
      current = null;
      continue;
    }

    if (inEvent) {
      if (upper === 'BEGIN:VALARM') {
        alarmDepth++;
        continue;
      }
      if (upper === 'END:VALARM') {
        alarmDepth = Math.max(0, alarmDepth - 1);
        continue;
      }
      if (alarmDepth > 0 || !current) continue;

      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx).toUpperCase();
      const propName = rawKey.split(';')[0];
      const propValue = line.slice(colonIdx + 1);

      if (propName === 'UID') current.uid = propValue.trim();
      else if (propName === 'SUMMARY') current.summary = propValue;
      else if (propName === 'DESCRIPTION') current.description = propValue;
      else if (propName === 'CATEGORIES') current.categories = propValue;
      else if (propName === 'DTSTART') current.dtStartRaw = propValue.trim();
      else if (propName === 'RRULE') current.isRecurring = true;
    } else {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx).toUpperCase();
      const propName = rawKey.split(';')[0];
      const propValue = line.slice(colonIdx + 1);
      if (propName === 'X-WR-CALNAME' && !calendarName) {
        calendarName = unescapeIcsText(propValue);
      }
    }
  }

  return { calendarName, rawEvents };
}

export function googleRawEventsToRawCalendarEvents(
  items: GoogleCalendarRawEvent[]
): RawCalendarEvent[] {
  const result: RawCalendarEvent[] = [];
  for (const ev of items) {
    const parsedDate = parseIcsDateValue(ev.startRaw);
    if (!parsedDate) continue;
    result.push({
      sourceId: ev.googleEventId,
      recurringEventId: ev.recurringEventId,
      summary: ev.summary,
      description: ev.description,
      startYear: parsedDate.year,
      startMonth: parsedDate.month,
      startDay: parsedDate.day,
      hasEveningTime: ev.hasEveningTime || parsedDate.hasEveningTime,
      isRecurring: ev.isRecurring,
      extendedPrivate: ev.extendedPrivate,
    });
  }
  return result;
}

function detectEventType(
  summary: string,
  description: string,
  categories: string = ''
): EventType {
  const combined = `${categories} ${summary} ${description}`.toLowerCase();
  if (
    combined.includes('יארצייט') ||
    combined.includes('פטירה') ||
    combined.includes('אזכרה') ||
    combined.includes('לעילוי נשמת') ||
    combined.includes('ז"ל') ||
    combined.includes('ז״ל') ||
    combined.includes('ע"ה') ||
    combined.includes('ע״ה') ||
    combined.includes('yahrzeit') ||
    combined.includes('memorial')
  ) {
    return 'yahrzeit';
  }
  if (
    combined.includes('נישואין') ||
    combined.includes('נישואים') ||
    combined.includes('חתונה') ||
    combined.includes('anniversary') ||
    combined.includes('wedding')
  ) {
    return 'anniversary';
  }
  if (
    combined.includes('הולדת') ||
    combined.includes('יומולדת') ||
    combined.includes('מומולדת') ||
    combined.includes('מזל טוב') ||
    combined.includes('בר מצווה') ||
    combined.includes('בת מצווה') ||
    combined.includes('חלאקה') ||
    combined.includes('לרגל הגיע') ||
    combined.includes('מלאו לו') ||
    combined.includes('מלאו לה') ||
    /\bbirthday\b|\bbday\b|\bhbd\b/i.test(combined)
  ) {
    return 'birthday';
  }
  return 'unspecified';
}

function detectGender(summary: string, description: string): Gender {
  const combined = `${summary} ${description}`;
  const hasStandaloneToken = (tok: string) =>
    new RegExp(`(^|[\\s/\\-_.,()"'״׳])${tok}($|[\\s/\\-_.,()"'״׳])`, 'i').test(combined);
  if (
    combined.includes('בת מצווה') ||
    combined.includes('לרגל הגיעה') ||
    combined.includes('מלאו לה') ||
    (!combined.includes('בת זוג') && (hasStandaloneToken('בת') || hasStandaloneToken('הבת')))
  ) {
    return 'female';
  }
  if (
    combined.includes('בר מצווה') ||
    combined.includes('חלאקה') ||
    combined.includes('לרגל הגיעו') ||
    combined.includes('מלאו לו') ||
    (!combined.includes('בן זוג') && (hasStandaloneToken('בן') || hasStandaloneToken('הבן')))
  ) {
    return 'male';
  }
  return 'unspecified';
}

function extractAgeFromTexts(summary: string, description: string): number | null {
  const combined = `${summary} ${description}`;
  const patterns = [
    /\((?:גיל|שנה)?\s*(\d{1,3})\)/,
    /גיל\s+(\d{1,3})/,
    /שנה\s+(\d{1,3})/,
    /(\d{1,3})\s+שנות נישואין/,
    /מלאו\s+(?:לו|לה)\s+(\d{1,3})/,
    /turning\s+(\d{1,3})/i,
  ];
  for (const re of patterns) {
    const m = combined.match(re);
    if (m) {
      const val = Number(m[1]);
      if (!isNaN(val) && val >= 1 && val <= 125) {
        return val;
      }
    }
  }
  return null;
}

function extractNamesFromSummary(summary: string): {
  firstName: string;
  lastName: string;
  stem: string;
} {
  let s = (summary || '').trim();
  if (!s) {
    return { firstName: 'ללא שם', lastName: '', stem: '' };
  }

  // Remove trailing milestone / age suffixes first
  s = s
    .replace(/\s*[—–-]\s*גיל\s+\d{1,3}!?\s*$/g, '')
    .replace(/\s*\((?:גיל|שנה)?\s*\d{1,3}\)\s*$/g, '')
    .replace(/\s*\(?\?\)\s*$/g, '')
    .trim();

  const prefixes = [
    'יום הולדת עברי שמח של ',
    'יום הולדת עברי שמח ל',
    'יום הולדת עברי שמח ',
    'יום הולדת עברי של ',
    'יום הולדת עברי ל',
    'יום הולדת עברי ',
    'יום הולדת שמח של ',
    'יום הולדת שמח ל',
    'יום הולדת שמח ',
    'יום הולדת של ',
    'יום הולדת ל',
    'יום הולדת ',
    'יומולדת של ',
    'יומולדת ל',
    'יומולדת ',
    'בר מצווה של ',
    'בר מצווה ל',
    'בר מצווה ',
    'בת מצווה של ',
    'בת מצווה ל',
    'בת מצווה ',
    'חלאקה של ',
    'חלאקה ל',
    'חלאקה ',
    'יום נישואין שמח של ',
    'יום נישואין שמח ל',
    'יום נישואין שמח ',
    'יום נישואין של ',
    'יום נישואין ל',
    'יום נישואין ',
    'יום הזיכרון לפטירת ',
    'יום הזיכרון ל',
    'יום פטירה של ',
    'יום פטירה ל',
    'אזכרה של ',
    'אזכרה ל',
    'יארצייט של ',
    'יארצייט ל',
    'יארצייט ',
    'happy birthday to ',
    'happy birthday ',
    'birthday - ',
    'birthday: ',
    'birthday ',
    'anniversary - ',
    'anniversary: ',
    'anniversary ',
    'yahrzeit - ',
    'yahrzeit: ',
    'yahrzeit ',
  ];

  let changed = true;
  while (changed) {
    changed = false;
    const lower = s.toLowerCase();
    for (const p of prefixes) {
      if (lower.startsWith(p.toLowerCase())) {
        s = s.slice(p.length).trim();
        changed = true;
        break;
      }
    }
    if (changed) {
      s = s.replace(/^[—–:\-]+\s*/, '').trim();
    }
  }

  s = s.replace(/^[—–:\-]+\s*/, '').replace(/\s*[—–:\-]+$/, '').trim();
  // Remove English trailing "'s birthday"
  s = s.replace(/'s\s+(?:birthday|anniversary)$/i, '').trim();

  if (!s) {
    s = summary.trim();
  }

  const parts = s.split(/\s+/).filter(Boolean);
  let firstName = s;
  let lastName = '';
  if (parts.length >= 2) {
    lastName = parts[parts.length - 1];
    firstName = parts.slice(0, parts.length - 1).join(' ');
  }

  return {
    firstName: firstName.slice(0, 80),
    lastName: lastName.slice(0, 80),
    stem: s.toLowerCase(),
  };
}

function getGroupKey(raw: RawCalendarEvent, deduplicate: boolean): string {
  if (!deduplicate) {
    return `single:${raw.sourceId}:${raw.startYear}-${raw.startMonth}-${raw.startDay}`;
  }
  const privEventId = raw.extendedPrivate?.hebrewEventId;
  if (privEventId) {
    return `eid:${privEventId}`;
  }
  if (raw.uid) {
    const appMatch = raw.uid.match(/^(.+?)_(\d{4})(?:_2)?@luach-ivri\.app$/);
    if (appMatch) {
      return `appuid:${appMatch[1]}`;
    }
  }
  if (raw.recurringEventId) {
    return `grec:${raw.recurringEventId}`;
  }
  const evType = detectEventType(raw.summary, raw.description, raw.categories);
  const { stem } = extractNamesFromSummary(raw.summary);
  if (stem) {
    return `stem:${evType}:${stem}`;
  }
  return `single:${raw.sourceId}`;
}

export function parseRawEventsToCandidates(
  rawEvents: RawCalendarEvent[],
  options: {
    deduplicateRecurring: boolean;
    defaultAfterSunset: boolean;
    respectEveningTime: boolean;
    defaultAdarPreference: AdarPreference;
  }
): ImportedEventCandidate[] {
  const groups = new Map<string, RawCalendarEvent[]>();

  for (const raw of rawEvents) {
    const key = getGroupKey(raw, options.deduplicateRecurring);
    const arr = groups.get(key);
    if (arr) arr.push(raw);
    else groups.set(key, [raw]);
  }

  const currentGregYear = new Date().getFullYear();
  const candidates: ImportedEventCandidate[] = [];
  let idx = 0;

  for (const [, groupItems] of groups.entries()) {
    // Pick best representative event: prefer one with extendedPrivate or extractable age, or earliest occurrence
    const sorted = [...groupItems].sort((a, b) => {
      const aPriv = a.extendedPrivate?.hebrewDay ? 1 : 0;
      const bPriv = b.extendedPrivate?.hebrewDay ? 1 : 0;
      if (aPriv !== bPriv) return bPriv - aPriv;
      const aAge = extractAgeFromTexts(a.summary, a.description) ? 1 : 0;
      const bAge = extractAgeFromTexts(b.summary, b.description) ? 1 : 0;
      if (aAge !== bAge) return bAge - aAge;
      const aKey = a.startYear * 10000 + a.startMonth * 100 + a.startDay;
      const bKey = b.startYear * 10000 + b.startMonth * 100 + b.startDay;
      return aKey - bKey;
    });

    const rep = sorted[0];
    const sourceGoogleEventIds = Array.from(
      new Set(groupItems.map((g) => g.sourceId).filter(Boolean))
    );

    const priv = rep.extendedPrivate;
    const privHebDay = Number(priv?.hebrewDay || 0);
    const privHebMonth = Number(priv?.hebrewMonth || 0);
    const privHebYear = Number(priv?.hebrewYear || 0);
    const privEventType = priv?.hebrewEventType as EventType | undefined;
    const hasLossless =
      privHebDay >= 1 &&
      privHebDay <= 30 &&
      privHebMonth >= 1 &&
      privHebMonth <= 13;

    const eventType: EventType =
      privEventType === 'birthday' ||
      privEventType === 'anniversary' ||
      privEventType === 'yahrzeit' ||
      privEventType === 'unspecified'
        ? privEventType
        : detectEventType(rep.summary, rep.description, rep.categories);

    const gender = detectGender(rep.summary, rep.description);
    const afterSunset = options.respectEveningTime
      ? rep.hasEveningTime
      : options.defaultAfterSunset;

    const extractedName = extractNamesFromSummary(rep.summary);
    const rawFirst = priv?.hebrewFirstName ?? extractedName.firstName ?? '';
    const rawLast = priv?.hebrewLastName ?? extractedName.lastName ?? '';
    const firstName = (!rawFirst.trim() && !rawLast.trim() ? 'ללא שם' : rawFirst).slice(0, 80);
    const lastName = rawLast.slice(0, 80);

    let hebDay: number;
    let hebMonth: number;
    let hebYear: number;
    let gregYear = 0;
    let gregMonth = rep.startMonth;
    let gregDay = rep.startDay;
    let sourceCalendar: 'gregorian' | 'hebrew' = 'gregorian';

    if (hasLossless) {
      hebDay = privHebDay;
      hebMonth = privHebMonth;
      hebYear = privHebYear > 0 ? privHebYear : 0;
      sourceCalendar = 'hebrew';
      gregYear = 0;
      gregMonth = 0;
      gregDay = 0;
    } else {
      const converted = convertGregorianToHebrew(
        rep.startYear,
        rep.startMonth,
        rep.startDay,
        afterSunset
      );
      hebDay = converted.hebDay;
      hebMonth = converted.hebMonth;

      const extractedAge = extractAgeFromTexts(rep.summary, rep.description);
      if (extractedAge !== null && converted.hebYear > extractedAge) {
        hebYear = converted.hebYear - extractedAge;
        // Original Gregorian year isn't guaranteed when derived from future Hebrew occurrence
        gregYear = 0;
        gregMonth = 0;
        gregDay = 0;
        sourceCalendar = 'hebrew';
      } else if (
        rep.isRecurring &&
        rep.startYear >= 1900 &&
        rep.startYear <= currentGregYear - 1
      ) {
        // Recurring Google Calendar birthday/anniversary created in past year
        hebYear = converted.hebYear;
        gregYear = rep.startYear;
      } else if (
        !rep.isRecurring &&
        groupItems.length === 1 &&
        rep.startYear >= 1900 &&
        rep.startYear <= currentGregYear - 2
      ) {
        hebYear = converted.hebYear;
        gregYear = rep.startYear;
      } else {
        // Occurrence in current/future year without explicit age
        hebYear = 0;
        gregYear = 0;
        sourceCalendar = rep.isRecurring ? 'gregorian' : 'hebrew';
        if (sourceCalendar === 'hebrew') {
          gregMonth = 0;
          gregDay = 0;
        }
      }
    }

    // Keep short note if external description adds extra info (avoid copying our own boilerplate description)
    let cleanNotes = '';
    if (rep.description && !rep.description.includes('תאריך עברי:')) {
      cleanNotes = rep.description.replace(/\s+/g, ' ').trim().slice(0, 180);
    }

    candidates.push({
      tempId: `cand_${idx++}`,
      selected: true,
      firstName,
      lastName,
      eventType,
      gender,
      sourceCalendar,
      gregYear,
      gregMonth,
      gregDay,
      afterSunset,
      hebDay,
      hebMonth: hebMonth || months.TISHREI,
      hebYear,
      adarPreference: options.defaultAdarPreference,
      enableMilestones: eventType === 'birthday',
      cleanNotes,
      sourceGoogleEventIds,
      originalSummary: rep.summary || formatHebrewDate(hebDay, hebMonth, hebYear),
      occurrenceCountMerged: groupItems.length,
      hasLosslessMetadata: hasLossless,
    });
  }

  return candidates;
}

export function buildImportPayloadFromCandidates(
  candidates: ImportedEventCandidate[],
  existingEvents: HebrewEventDoc[],
  linkGoogleSourceIds: boolean
): {
  toAdd: Omit<
    HebrewEventDoc,
    'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
  >[];
  toUpdate: Array<{
    eventId: string;
    data: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    >;
  }>;
} {
  const existingMap = new Map<string, HebrewEventDoc>();
  for (const ev of existingEvents) {
    const key = `${ev.firstName.trim().toLowerCase()}|${ev.lastName.trim().toLowerCase()}|${ev.eventType}`;
    existingMap.set(key, ev);
  }

  const toAdd: Omit<
    HebrewEventDoc,
    'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
  >[] = [];
  const toUpdate: Array<{
    eventId: string;
    data: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    >;
  }> = [];

  for (const c of candidates) {
    if (!c.selected || (!c.firstName.trim() && !c.lastName.trim())) continue;
    const key = `${c.firstName.trim().toLowerCase()}|${c.lastName.trim().toLowerCase()}|${c.eventType}`;
    const existing = existingMap.get(key);

    let notes = c.cleanNotes;
    const existingDecoded = existing ? decodeEventNotes(existing.notes) : null;
    const mergedGoogleIds = Array.from(
      new Set([
        ...(existingDecoded?.sourceGoogleEventIds || []),
        ...c.sourceGoogleEventIds,
      ])
    );
    if (linkGoogleSourceIds && mergedGoogleIds.length > 0) {
      notes = encodeEventNotes(
        c.cleanNotes || existingDecoded?.cleanNotes || '',
        existingDecoded?.customTitle || '',
        existingDecoded?.customDescription || '',
        mergedGoogleIds
      );
    } else if (existingDecoded) {
      notes = encodeEventNotes(
        c.cleanNotes || existingDecoded.cleanNotes,
        existingDecoded.customTitle,
        existingDecoded.customDescription,
        existingDecoded.sourceGoogleEventIds
      );
    }

    const data: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    > = {
      firstName: c.firstName.trim().slice(0, 80),
      lastName: c.lastName.trim().slice(0, 80),
      eventType: c.eventType,
      gender: c.gender,
      sourceCalendar: c.sourceCalendar,
      gregYear: c.sourceCalendar === 'gregorian' ? c.gregYear : 0,
      gregMonth: c.sourceCalendar === 'gregorian' ? c.gregMonth : 0,
      gregDay: c.sourceCalendar === 'gregorian' ? c.gregDay : 0,
      afterSunset: c.afterSunset,
      hebDay: c.hebDay,
      hebMonth: c.hebMonth,
      hebYear: c.hebYear,
      adarPreference: c.adarPreference,
      enableMilestones: existing
        ? c.eventType === 'birthday'
          ? existing.enableMilestones
          : false
        : c.enableMilestones,
      ...(existing
        ? {
            startTime: existing.startTime || '',
            endTime: existing.endTime || '',
            recurrenceFrequency: existing.recurrenceFrequency || 'yearly',
            ...(existing.recurrenceFrequency === 'monthly' && existing.monthlyCount
              ? { monthlyCount: existing.monthlyCount }
              : {}),
            email: existing.email || '',
            phone: existing.phone || '',
            contactId: existing.contactId || '',
          }
        : {}),
      notes,
    };

    if (existing) {
      toUpdate.push({ eventId: existing.id, data });
    } else {
      toAdd.push(data);
    }
  }

  return { toAdd, toUpdate };
}
