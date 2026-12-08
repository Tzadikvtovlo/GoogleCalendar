import { HDate, Locale, gematriya, gematriyaStrToNum, isLeapYear, months } from '@hebcal/hdate';
import { Sedra } from '@hebcal/core';
import {
  AdarPreference,
  ComputedOccurrence,
  DEFAULT_TEMPLATES,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
  MilestoneType,
  TemplatePair,
} from '../types/calendar';

const CUSTOM_MARKER_PREFIX = '[[CUSTOM:';
const CUSTOM_MARKER_SUFFIX = ']]';

export interface DecodedEventNotes {
  cleanNotes: string;
  customTitle: string;
  customDescription: string;
  sourceGoogleEventIds: string[];
}

export function decodeEventNotes(rawNotes?: string): DecodedEventNotes {
  const raw = String(rawNotes || '');
  const startIdx = raw.lastIndexOf(CUSTOM_MARKER_PREFIX);
  if (startIdx === -1) {
    return {
      cleanNotes: raw,
      customTitle: '',
      customDescription: '',
      sourceGoogleEventIds: [],
    };
  }
  const endIdx = raw.indexOf(CUSTOM_MARKER_SUFFIX, startIdx + CUSTOM_MARKER_PREFIX.length);
  if (endIdx === -1) {
    return {
      cleanNotes: raw,
      customTitle: '',
      customDescription: '',
      sourceGoogleEventIds: [],
    };
  }
  const jsonPart = raw.slice(startIdx + CUSTOM_MARKER_PREFIX.length, endIdx);
  const before = raw.slice(0, startIdx).trim();
  const after = raw.slice(endIdx + CUSTOM_MARKER_SUFFIX.length).trim();
  const cleanNotes = [before, after].filter(Boolean).join(' ').trim();
  try {
    const parsed = JSON.parse(jsonPart) as {
      t?: unknown;
      d?: unknown;
      g?: unknown;
      gs?: unknown;
    };
    const gids: string[] = [];
    if (typeof parsed.g === 'string' && parsed.g.trim()) {
      gids.push(parsed.g.trim());
    }
    if (Array.isArray(parsed.gs)) {
      for (const item of parsed.gs) {
        if (typeof item === 'string' && item.trim() && !gids.includes(item.trim())) {
          gids.push(item.trim());
        }
      }
    }
    return {
      cleanNotes,
      customTitle: typeof parsed.t === 'string' ? parsed.t : '',
      customDescription: typeof parsed.d === 'string' ? parsed.d : '',
      sourceGoogleEventIds: gids,
    };
  } catch {
    return {
      cleanNotes: raw,
      customTitle: '',
      customDescription: '',
      sourceGoogleEventIds: [],
    };
  }
}

export function encodeEventNotes(
  cleanNotes: string,
  customTitle: string,
  customDescription: string,
  sourceGoogleEventIds?: string[]
): string {
  const clean = cleanNotes.trim();
  const t = customTitle.trim();
  const d = customDescription.trim();
  const gs = Array.from(
    new Set((sourceGoogleEventIds || []).map((id) => id.trim()).filter(Boolean))
  );

  if (!t && !d && gs.length === 0) {
    return clean.slice(0, 500);
  }

  const buildMarker = (gids: string[]) => {
    const payload: { t?: string; d?: string; g?: string; gs?: string[] } = {};
    if (t) payload.t = t;
    if (d) payload.d = d;
    if (gids.length === 1) payload.g = gids[0];
    else if (gids.length > 1) payload.gs = gids;
    return `${CUSTOM_MARKER_PREFIX}${JSON.stringify(payload)}${CUSTOM_MARKER_SUFFIX}`;
  };

  let fittedGs = [...gs];
  let marker = buildMarker(fittedGs);
  while (marker.length > 460 && fittedGs.length > 1) {
    fittedGs.pop();
    marker = buildMarker(fittedGs);
  }
  if (marker.length > 495 && fittedGs.length > 0) {
    fittedGs = [];
    marker = buildMarker(fittedGs);
  }
  if (marker.length > 500) {
    return clean.slice(0, 500);
  }

  if (!clean) {
    return marker;
  }
  const maxCleanLen = Math.max(0, 500 - marker.length - 1);
  if (maxCleanLen === 0) {
    return marker;
  }
  return `${clean.slice(0, maxCleanLen)} ${marker}`.trim();
}

export function isRegularAdarEvent(hebMonth: number, hebYear: number = 0): boolean {
  if (hebMonth !== months.ADAR_I) return false;
  if (hebYear > 0 && isLeapYear(hebYear)) return false;
  return true;
}

export interface HebrewMonthOption {
  value: number;
  label: string;
  leapOnly?: boolean;
}

export const HEBREW_MONTHS: HebrewMonthOption[] = [
  { value: months.TISHREI, label: 'תשרי' },
  { value: months.CHESHVAN, label: 'חשוון' },
  { value: months.KISLEV, label: 'כסלו' },
  { value: months.TEVET, label: 'טבת' },
  { value: months.SHVAT, label: 'שבט' },
  { value: months.ADAR_I, label: "אדר / אדר א'" },
  { value: months.ADAR_II, label: "אדר ב' (שנה מעוברת)", leapOnly: true },
  { value: months.NISAN, label: 'ניסן' },
  { value: months.IYYAR, label: 'אייר' },
  { value: months.SIVAN, label: 'סיוון' },
  { value: months.TAMUZ, label: 'תמוז' },
  { value: months.AV, label: 'אב' },
  { value: months.ELUL, label: 'אלול' },
];

const MONTH_NAME_MAP: Record<number, string> = {
  [months.NISAN]: 'ניסן',
  [months.IYYAR]: 'אייר',
  [months.SIVAN]: 'סיוון',
  [months.TAMUZ]: 'תמוז',
  [months.AV]: 'אב',
  [months.ELUL]: 'אלול',
  [months.TISHREI]: 'תשרי',
  [months.CHESHVAN]: 'חשוון',
  [months.KISLEV]: 'כסלו',
  [months.TEVET]: 'טבת',
  [months.SHVAT]: 'שבט',
  [months.ADAR_I]: "אדר א'",
  [months.ADAR_II]: "אדר ב'",
};

export function getHebrewMonthName(monthNum: number, hebYear?: number): string {
  if (monthNum === months.ADAR_I) {
    if (hebYear && hebYear > 0 && !isLeapYear(hebYear)) {
      return 'אדר';
    }
    if (!hebYear || hebYear === 0) {
      return 'אדר';
    }
    return "אדר א'";
  }
  return MONTH_NAME_MAP[monthNum] || '';
}

export function formatHebrewDate(day: number, month: number, year: number = 0): string {
  const dayStr = gematriya(day);
  const monthStr = getHebrewMonthName(month, year);
  if (year && year > 0) {
    return `${dayStr} ב${monthStr} ${gematriya(year)}`;
  }
  return `${dayStr} ב${monthStr}`;
}

export function getCurrentHebrewYear(): number {
  return new HDate(new Date()).getFullYear();
}

export function convertGregorianToHebrew(
  year: number,
  month: number,
  day: number,
  afterSunset: boolean
): { hebDay: number; hebMonth: number; hebYear: number; hasYear: boolean } {
  const hasYear = year > 0;
  // Use 2000 as a leap-ish reference or current year if year is unknown
  const safeYear = hasYear ? year : new Date().getFullYear();
  const dateObj = new Date(safeYear, month - 1, day, 12, 0, 0);
  if (afterSunset) {
    dateObj.setDate(dateObj.getDate() + 1);
  }
  const hd = new HDate(dateObj);
  return {
    hebDay: hd.getDate(),
    hebMonth: hd.getMonth(),
    hebYear: hasYear ? hd.getFullYear() : 0,
    hasYear,
  };
}

export function formatGregorianDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysInHebrewMonthSafe(hebMonth: number, hebYear: number): number {
  const hd = new HDate(1, hebMonth, hebYear);
  return hd.daysInMonth();
}

function resolveTargetMonthsForYear(
  event: HebrewEventDoc,
  targetHebYear: number,
  defaultAdarPref: AdarPreference
): number[] {
  const targetIsLeap = isLeapYear(targetHebYear);
  const origYearKnown = event.hebYear > 0;
  const origIsLeap = origYearKnown ? isLeapYear(event.hebYear) : false;
  const adarPref = event.adarPreference || defaultAdarPref || 'adar_b';

  // Not an Adar month
  if (event.hebMonth !== months.ADAR_I && event.hebMonth !== months.ADAR_II) {
    return [event.hebMonth];
  }

  // Original date was in a NON-LEAP year's Adar (or year is unknown and user picked regular Adar)
  if (!origYearKnown || !origIsLeap) {
    if (!targetIsLeap) {
      return [months.ADAR_I]; // Regular Adar in common year
    }
    if (adarPref === 'both') {
      return [months.ADAR_I, months.ADAR_II];
    }
    if (adarPref === 'adar_a') {
      return [months.ADAR_I];
    }
    return [months.ADAR_II];
  }

  // Original date WAS in a LEAP year (stays in Adar I or Adar II in leap years, regular Adar in common years)
  if (event.hebMonth === months.ADAR_I) {
    return [months.ADAR_I];
  }

  // Original was ADAR_II in a leap year
  if (targetIsLeap) {
    return [months.ADAR_II];
  }
  return [months.ADAR_I];
}

function resolveDayAndMonth(
  origDay: number,
  targetMonth: number,
  targetYear: number,
  eventType: EventType
): { day: number; month: number } {
  const maxDays = getDaysInHebrewMonthSafe(targetMonth, targetYear);
  if (origDay <= maxDays) {
    return { day: origDay, month: targetMonth };
  }

  // Day 30 in a 29-day month (30 Cheshvan, 30 Kislev, or 30 Adar I in non-leap)
  if (eventType === 'yahrzeit') {
    // Traditional yahrzeit moves back to 29th of the month (unless Adar I -> 30 Shvat / 29 Adar)
    return { day: maxDays, month: targetMonth };
  }

  // Birthday / Anniversary postpones to 1st of following month (e.g. 1 Tevet / 1 Kislev / 1 Nisan)
  const nextMonthMap: Record<number, number> = {
    [months.CHESHVAN]: months.KISLEV,
    [months.KISLEV]: months.TEVET,
    [months.ADAR_I]: isLeapYear(targetYear) ? months.ADAR_II : months.NISAN,
  };
  const nextMonth = nextMonthMap[targetMonth] || targetMonth;
  return { day: 1, month: nextMonth };
}

export function getParashaForHDate(hd: HDate): string {
  try {
    const sedra = new Sedra(hd.getFullYear(), true);
    const lookup = sedra.lookup(hd);
    if (lookup && lookup.parsha && lookup.parsha.length > 0) {
      return lookup.parsha.map((p) => Locale.gettext(p, 'he').replace(/[\u0591-\u05C7]/g, '')).join(' - ');
    }
  } catch {
    // ignore sedra lookup edge cases
  }
  return 'שבת מועד';
}

export function renderTemplateText(
  template: string,
  vars: Record<string, string>
): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.split(`{{${key}}}`).join(value);
  }
  // Clean duplicate spaces and dangling middot separators if lastName or notes is empty
  return result
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/·\s*·+/g, '·')
    .replace(/^\s*·\s*/g, '')
    .replace(/(?:\s*·\s*)+$/g, '')
    .trim();
}

function selectTemplateForOccurrence(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'templates' | 'milestones'>,
  age: number | null
): { pair: TemplatePair; milestone: MilestoneType } {
  if (event.eventType === 'birthday' && event.enableMilestones && age !== null && age > 0) {
    if (age === 3 && list.milestones.chalakah) {
      return { pair: list.templates.chalakah, milestone: 'chalakah' };
    }
    if (age === 12 && list.milestones.batMitzvah && (event.gender === 'female' || event.gender === 'unspecified')) {
      return { pair: list.templates.batMitzvah, milestone: 'batMitzvah' };
    }
    if (age === 13 && list.milestones.barMitzvah && (event.gender === 'male' || event.gender === 'unspecified')) {
      return { pair: list.templates.barMitzvah, milestone: 'barMitzvah' };
    }
  }
  return { pair: list.templates[event.eventType] || DEFAULT_TEMPLATES[event.eventType] || DEFAULT_TEMPLATES.birthday, milestone: null };
}

export function computeOccurrencesForEvent(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates'>,
  startHebYear?: number
): ComputedOccurrence[] {
  const baseHebYear = startHebYear ?? getCurrentHebrewYear();
  const yearsCount = Math.max(1, Math.min(30, list.yearsAhead || 10));
  const results: ComputedOccurrence[] = [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = 0; offset < yearsCount; offset++) {
    const targetYear = baseHebYear + offset;
    if (event.hebYear > 0 && targetYear < event.hebYear) {
      continue;
    }

    const targetMonths = resolveTargetMonthsForYear(
      event,
      targetYear,
      list.defaultAdarPreference
    );

    targetMonths.forEach((rawMonth, idx) => {
      const { day, month } = resolveDayAndMonth(
        event.hebDay,
        rawMonth,
        targetYear,
        event.eventType
      );
      const hd = new HDate(day, month, targetYear);
      const greg = hd.greg();
      greg.setHours(0, 0, 0, 0);

      const diffMs = greg.getTime() - today.getTime();
      const daysFromToday = Math.round(diffMs / (1000 * 60 * 60 * 24));

      const age = event.hebYear > 0 ? targetYear - event.hebYear : null;
      const ageStr = age !== null ? String(age) : '';
      const ageHebrew = age !== null && age > 0 ? gematriya(age) : '';

      const { pair, milestone } = selectTemplateForOccurrence(event, list, age);
      const fullName = [event.firstName, event.lastName].filter(Boolean).join(' ').trim();
      const hebFormatted = formatHebrewDate(day, month, targetYear);
      const sourceFormatted = formatHebrewDate(event.hebDay, event.hebMonth, event.hebYear);
      const gregFormatted = formatGregorianDate(greg);
      const parasha = getParashaForHDate(hd);

      const { cleanNotes, customTitle, customDescription } = decodeEventNotes(event.notes);

      const templateVars: Record<string, string> = {
        'שם פרטי': event.firstName || '',
        'שם משפחה': event.lastName || '',
        'שם מלא': fullName,
        'שנה': ageStr || '?',
        'גיל': ageStr || '?',
        'גיל_באותיות': ageHebrew || '?',
        'תאריך_עברי': hebFormatted,
        'תאריך_מקור': sourceFormatted,
        'תאריך_לועזי': gregFormatted,
        'פרשה': parasha,
        'סוג_אירוע': EVENT_TYPE_LABELS[event.eventType],
        'הערות': cleanNotes,
      };

      const titleTemplate = customTitle.trim() ? customTitle : pair.title;
      const descTemplate = customDescription.trim() ? customDescription : pair.description;

      const renderedTitle = renderTemplateText(titleTemplate, templateVars);
      let renderedDescription = renderTemplateText(descTemplate, templateVars);
      if (!customDescription.trim() && cleanNotes.trim() && !descTemplate.includes('{{הערות}}')) {
        renderedDescription = renderedDescription
          ? `${renderedDescription} · ${cleanNotes.trim()}`
          : cleanNotes.trim();
      }

      results.push({
        occurrenceKey: `${event.id}_${targetYear}_${month}_${day}`,
        eventId: event.id,
        event,
        targetHebYear: targetYear,
        targetHebMonth: month,
        targetHebDay: day,
        hebrewDateFormatted: hebFormatted,
        gregorianDate: greg,
        gregorianIso: toIsoDateString(greg),
        gregorianFormatted: gregFormatted,
        daysFromToday,
        age,
        ageHebrew,
        milestone,
        parasha,
        renderedTitle,
        renderedDescription,
        isAdarDuplicate: targetMonths.length > 1 && idx > 0,
      });
    });
  }

  return results;
}

export function getNextOccurrenceForEvent(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates'>
): ComputedOccurrence | null {
  const currentYear = getCurrentHebrewYear();
  const occs = computeOccurrencesForEvent(
    event,
    { ...list, yearsAhead: Math.max(2, list.yearsAhead) },
    currentYear - 1
  );
  const upcoming = occs.filter((o) => o.daysFromToday >= 0);
  upcoming.sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  return upcoming[0] || occs[occs.length - 1] || null;
}

export function computeAllUpcomingOccurrences(
  events: HebrewEventDoc[],
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates'>
): ComputedOccurrence[] {
  const currentYear = getCurrentHebrewYear();
  const all: ComputedOccurrence[] = [];
  for (const ev of events) {
    const occs = computeOccurrencesForEvent(ev, list, currentYear);
    all.push(...occs);
  }
  all.sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  return all;
}

// ---------- Flexible Parsing Helpers for Excel / CSV Importer ----------

export function parseGregorianFlexible(raw: unknown): {
  year: number;
  month: number;
  day: number;
} | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return {
      year: raw.getFullYear(),
      month: raw.getMonth() + 1,
      day: raw.getDate(),
    };
  }

  // Excel serial number (e.g. 34567)
  if (typeof raw === 'number' && raw > 1000 && raw < 100000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getUTCFullYear())) {
      return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
      };
    }
  }

  const str = String(raw).trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m, day: d };
    }
  }

  // DD/MM/YYYY or DD.MM.YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) {
      y += y > 30 ? 1900 : 2000;
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m, day: d };
    }
  }

  // Partial date: DD/MM or DD.MM
  const partialMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (partialMatch) {
    const d = Number(partialMatch[1]);
    const m = Number(partialMatch[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: 0, month: m, day: d };
    }
  }

  return null;
}

const HEBREW_MONTH_ALIASES: Array<{ keywords: string[]; month: number }> = [
  { keywords: ['אדר ב', "אדר ב'", 'אדר שני', 'adar ii', 'adar 2', 'adar b'], month: months.ADAR_II },
  { keywords: ['אדר א', "אדר א'", 'אדר ראשון', 'adar i', 'adar 1', 'adar a'], month: months.ADAR_I },
  { keywords: ['אדר', 'adar'], month: months.ADAR_I },
  { keywords: ['תשרי', 'tishrei', 'tishri'], month: months.TISHREI },
  { keywords: ['חשוון', 'חשון', 'מרחשוון', 'cheshvan', 'heshvan'], month: months.CHESHVAN },
  { keywords: ['כסלו', 'כסליו', 'kislev'], month: months.KISLEV },
  { keywords: ['טבת', 'tevet'], month: months.TEVET },
  { keywords: ['שבט', 'shvat', 'shevat'], month: months.SHVAT },
  { keywords: ['ניסן', 'nisan'], month: months.NISAN },
  { keywords: ['אייר', 'איר', 'iyyar', 'iyar'], month: months.IYYAR },
  { keywords: ['סיוון', 'סיון', 'sivan'], month: months.SIVAN },
  { keywords: ['תמוז', 'tamuz', 'tammuz'], month: months.TAMUZ },
  { keywords: ['אב', 'מנחם אב', 'av'], month: months.AV },
  { keywords: ['אלול', 'elul'], month: months.ELUL },
];

export function parseHebrewMonthInput(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase().replace(/^ב/, '');
  if (!s) return null;
  const numeric = Number(s);
  if (!isNaN(numeric) && numeric >= 1 && numeric <= 13) {
    return numeric;
  }
  for (const entry of HEBREW_MONTH_ALIASES) {
    for (const kw of entry.keywords) {
      if (s === kw || s.includes(kw)) {
        return entry.month;
      }
    }
  }
  return null;
}

export function parseHebrewNumberOrGematriya(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && !isNaN(raw)) return Math.floor(raw);
  const str = String(raw).trim();
  const num = Number(str);
  if (!isNaN(num) && num > 0) return Math.floor(num);
  try {
    const clean = str.replace(/[״׳"'`]/g, '');
    const val = gematriyaStrToNum(clean);
    if (val > 0) return val;
  } catch {
    // ignore
  }
  return null;
}

export function parseHebrewYearFlexible(raw: unknown): number {
  const num = parseHebrewNumberOrGematriya(raw);
  if (!num || num <= 0) return 0;
  if (num >= 5000 && num <= 6500) return num;
  if (num >= 400 && num < 1000) return 5000 + num;
  if (num >= 1 && num < 400) return 5000 + num;
  return 0;
}

export function parseHebrewDateString(raw: unknown): {
  hebDay: number;
  hebMonth: number;
  hebYear: number;
} | null {
  if (!raw) return null;
  const str = String(raw)
    .trim()
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/,/g, ' ');
  if (!str) return null;

  const lower = str.toLowerCase();
  let foundMonth: number | null = null;
  let monthMatchedText = '';

  for (const entry of HEBREW_MONTH_ALIASES) {
    for (const kw of entry.keywords) {
      const idx = lower.indexOf(kw);
      if (idx !== -1) {
        foundMonth = entry.month;
        monthMatchedText = str.substring(idx, idx + kw.length);
        break;
      }
    }
    if (foundMonth) break;
  }

  if (!foundMonth) return null;

  // Remove month text and split remaining tokens around it
  const parts = str
    .replace(monthMatchedText, '|')
    .split('|');

  const beforeTokens = (parts[0] || '').trim().split(/\s+/).filter(Boolean);
  const afterTokens = (parts[1] || '').trim().split(/\s+/).filter(Boolean);

  let dayToken = beforeTokens[beforeTokens.length - 1] || '';
  if (dayToken.startsWith('ב') && dayToken.length > 1) {
    // Wait: usually ב is on the month, not day, so keep dayToken
  }
  // Clean leading 'ב' from month token leftover if any
  const hebDay = parseHebrewNumberOrGematriya(dayToken);
  if (!hebDay || hebDay < 1 || hebDay > 30) return null;

  let hebYear = 0;
  if (afterTokens.length > 0) {
    hebYear = parseHebrewYearFlexible(afterTokens.join(' '));
  }

  return { hebDay, hebMonth: foundMonth, hebYear };
}
