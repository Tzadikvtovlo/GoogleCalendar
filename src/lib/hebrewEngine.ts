import { HDate, Locale, gematriya, gematriyaStrToNum, isLeapYear, months } from '@hebcal/hdate';
import { flags, HebrewCalendar, Sedra } from '@hebcal/core';
import {
  AdarPreference,
  ComputedOccurrence,
  ContactDoc,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  Gender,
  HebrewEventDoc,
  MilestoneSettings,
  MilestoneType,
  OccurrenceReminderInfo,
  ReminderSettings,
  TemplatePair,
  Yahrzeit11MonthTiming,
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
    const safeJson = JSON.stringify(payload).replace(/\]\]/g, '\\u005d\\u005d');
    return `${CUSTOM_MARKER_PREFIX}${safeJson}${CUSTOM_MARKER_SUFFIX}`;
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

export function isValidTimeHHMM(val?: string): val is string {
  if (!val || typeof val !== 'string') return false;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

export function formatTimeRange(startTime?: string, endTime?: string): string {
  const s = isValidTimeHHMM(startTime) ? startTime.trim() : '';
  if (!s) return '';
  const e = isValidTimeHHMM(endTime) ? endTime.trim() : '';
  return e && e !== s ? `${s}–${e}` : s;
}

export function stepHebrewMonth(
  hebMonth: number,
  hebYear: number
): { month: number; year: number } {
  if (hebMonth === months.ELUL) {
    return { month: months.TISHREI, year: hebYear + 1 };
  }
  if (hebMonth === months.ADAR_I) {
    return {
      month: isLeapYear(hebYear) ? months.ADAR_II : months.NISAN,
      year: hebYear,
    };
  }
  if (hebMonth === months.ADAR_II) {
    return { month: months.NISAN, year: hebYear };
  }
  return { month: hebMonth + 1, year: hebYear };
}

export function compute11MonthYahrzeitDate(
  hebDay: number,
  hebMonth: number,
  hebYear: number,
  timing: Yahrzeit11MonthTiming = 'exact'
): { day: number; month: number; year: number } | null {
  if (!hebYear || hebYear <= 0) return null;
  let curMonth = hebMonth;
  let curYear = hebYear;
  for (let i = 0; i < 11; i++) {
    const next = stepHebrewMonth(curMonth, curYear);
    curMonth = next.month;
    curYear = next.year;
  }
  const maxDays = getDaysInHebrewMonthSafe(curMonth, curYear);
  const safeDay = Math.min(Math.max(1, hebDay), maxDays);
  if (timing === 'day_before') {
    const prevHd = new HDate(safeDay, curMonth, curYear).prev();
    return {
      day: prevHd.getDate(),
      month: prevHd.getMonth(),
      year: prevHd.getFullYear(),
    };
  }
  return { day: safeDay, month: curMonth, year: curYear };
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

export function daysInGregorianMonth(month: number, year: number = 0): number {
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month || 1)));
  // When year is unknown (0), use leap year 2024 so Feb 29 remains valid
  const safeYear = year > 0 ? Math.floor(year) : 2024;
  return new Date(safeYear, safeMonth, 0).getDate();
}

export function clampGregorianDay(day: number, month: number, year: number = 0): number {
  const maxDay = daysInGregorianMonth(month, year);
  return Math.max(1, Math.min(maxDay, Math.floor(day || 1)));
}

export function convertGregorianToHebrew(
  year: number,
  month: number,
  day: number,
  afterSunset: boolean
): { hebDay: number; hebMonth: number; hebYear: number; hasYear: boolean } {
  const hasYear = year > 0;
  const safeYear = hasYear ? year : new Date().getFullYear();
  const clampedDay = clampGregorianDay(day, month, hasYear ? year : 0);
  const dateObj = new Date(safeYear, month - 1, clampedDay, 12, 0, 0);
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

export function toIsoDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Checks strictly whether the given Gregorian date is Shabbat OR one of the 8 specific Yom Tov days:
 * Rosh Hashanah (1-2 Tishrei), Yom Kippur (10 Tishrei), Sukkot I (15 Tishrei),
 * Simchat Torah / Shemini Atzeret (22 Tishrei), Pesach I (15 Nisan), Pesach VII (21 Nisan), Shavuot (6 Sivan).
 * Explicitly excludes Chol HaMoed, Yom HaAtzmaut, Chanukah, and Purim.
 */
export function isShabbatOrSpecifiedChag(date: Date): {
  isShabbat: boolean;
  isChag: boolean;
  label: string | null;
} {
  const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const isShabbat = noon.getDay() === 6;
  const hd = new HDate(noon);
  const m = hd.getMonth();
  const day = hd.getDate();

  let chagName: string | null = null;
  if (m === months.TISHREI && day === 1) chagName = "ראש השנה א'";
  else if (m === months.TISHREI && day === 2) chagName = "ראש השנה ב'";
  else if (m === months.TISHREI && day === 10) chagName = 'יום כיפור';
  else if (m === months.TISHREI && day === 15) chagName = "יום א' דסוכות";
  else if (m === months.TISHREI && day === 22) chagName = 'שמחת תורה';
  else if (m === months.NISAN && day === 15) chagName = "יום א' דפסח";
  else if (m === months.NISAN && day === 21) chagName = 'שביעי של פסח';
  else if (m === months.SIVAN && day === 6) chagName = 'שבועות';

  const isChag = Boolean(chagName);
  let label: string | null = null;
  if (isShabbat && chagName) label = `שבת · ${chagName}`;
  else if (isShabbat) label = 'שבת';
  else if (chagName) label = chagName;

  return { isShabbat, isChag, label };
}

export function computeReminderForDate(
  eventDate: Date,
  settings?: ReminderSettings,
  startTime?: string,
  eventType?: EventType
): OccurrenceReminderInfo | null {
  const cfg = settings || DEFAULT_REMINDER_SETTINGS;
  const effectivePreset = (eventType && cfg.perTypePresets?.[eventType]) || cfg.preset;
  if (!cfg.enabled || effectivePreset === 'none') return null;

  const eventMidnight = new Date(
    eventDate.getFullYear(),
    eventDate.getMonth(),
    eventDate.getDate(),
    0,
    0,
    0,
    0
  );

  let anchorHour = 0;
  let anchorMin = 0;
  if (isValidTimeHHMM(startTime)) {
    const [hh, mm] = startTime.trim().split(':').map(Number);
    anchorHour = hh;
    anchorMin = mm;
  }
  const eventAnchor = new Date(
    eventDate.getFullYear(),
    eventDate.getMonth(),
    eventDate.getDate(),
    anchorHour,
    anchorMin,
    0,
    0
  );

  let daysBefore = 1;
  let hour = 20;
  switch (effectivePreset) {
    case 'same_day_midnight':
      daysBefore = 0;
      hour = 0;
      break;
    case 'evening_before_21':
      daysBefore = 1;
      hour = 21;
      break;
    case 'evening_before_20':
      daysBefore = 1;
      hour = 20;
      break;
    case 'evening_before_18':
      daysBefore = 1;
      hour = 18;
      break;
    case 'afternoon_before_14':
      daysBefore = 1;
      hour = 14;
      break;
    case 'two_days_before_20':
      daysBefore = 2;
      hour = 20;
      break;
    case 'week_before_10':
      daysBefore = 7;
      hour = 10;
      break;
  }

  let rem = new Date(
    eventMidnight.getFullYear(),
    eventMidnight.getMonth(),
    eventMidnight.getDate() - daysBefore,
    hour,
    0,
    0,
    0
  );

  const isHolyMoment = (dt: Date): boolean => {
    const info = isShabbatOrSpecifiedChag(dt);
    if (info.isShabbat || info.isChag) return true;
    const tomorrow = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1, 12, 0, 0, 0);
    const tomorrowInfo = isShabbatOrSpecifiedChag(tomorrow);
    if ((tomorrowInfo.isShabbat || tomorrowInfo.isChag) && dt.getHours() >= 17) {
      return true;
    }
    return false;
  };

  let shiftedForShabbatChag = false;
  if (cfg.advanceBeforeShabbatChag) {
    const safeErevHour = Math.max(8, Math.min(16, Math.floor(cfg.erevShabbatChagHour || 13)));
    let guard = 0;
    while (isHolyMoment(rem) && guard < 10) {
      rem = new Date(
        rem.getFullYear(),
        rem.getMonth(),
        rem.getDate() - 1,
        safeErevHour,
        0,
        0,
        0
      );
      shiftedForShabbatChag = true;
      guard++;
    }
  }

  const rawMinutes = Math.round((eventAnchor.getTime() - rem.getTime()) / 60000);
  const minutesBeforeStart = Math.max(0, Math.min(40320, rawMinutes));
  const hh = String(rem.getHours()).padStart(2, '0');
  const reminderDateLabel = `${formatGregorianDate(rem)} בשעה ${hh}:00`;
  const reminderIso = `${toIsoDateString(rem)}T${hh}:00`;

  return {
    minutesBeforeStart,
    shiftedForShabbatChag,
    reminderDateLabel,
    reminderIso,
  };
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

  if (event.hebMonth !== months.ADAR_I && event.hebMonth !== months.ADAR_II) {
    return [event.hebMonth];
  }

  if (!origYearKnown || !origIsLeap) {
    if (!targetIsLeap) {
      return [months.ADAR_I];
    }
    if (adarPref === 'both') {
      return [months.ADAR_I, months.ADAR_II];
    }
    if (adarPref === 'adar_a') {
      return [months.ADAR_I];
    }
    return [months.ADAR_II];
  }

  if (event.hebMonth === months.ADAR_I) {
    return [months.ADAR_I];
  }

  if (targetIsLeap) {
    return [months.ADAR_II];
  }
  return [months.ADAR_I];
}

function resolveDayAndMonth(
  origDay: number,
  targetMonth: number,
  targetYear: number,
  eventType: EventType,
  options?: { milestones?: MilestoneSettings; origHebYear?: number }
): { day: number; month: number } {
  const maxDays = getDaysInHebrewMonthSafe(targetMonth, targetYear);
  if (origDay <= maxDays) {
    return { day: origDay, month: targetMonth };
  }
  const nextMonthMap: Record<number, number> = {
    [months.CHESHVAN]: months.KISLEV,
    [months.KISLEV]: months.TEVET,
    [months.ADAR_I]: isLeapYear(targetYear) ? months.ADAR_II : months.NISAN,
  };
  const nextMonth = nextMonthMap[targetMonth] || targetMonth;
  if (eventType === 'yahrzeit') {
    const rule = options?.milestones?.yahrzeitDay30Rule || 'day29';
    if (rule === 'rosh_chodesh') {
      return { day: 1, month: nextMonth };
    }
    if (rule === 'first_year_rosh_chodesh') {
      const origYear = options?.origHebYear || 0;
      if (origYear > 0 && targetYear === origYear + 1) {
        return { day: 1, month: nextMonth };
      }
    }
    return { day: maxDays, month: targetMonth };
  }
  const genRule = options?.milestones?.generalDay30Rule || 'rosh_chodesh';
  if (genRule === 'day29') {
    return { day: maxDays, month: targetMonth };
  }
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

function adaptTemplateForGender(template: string, gender: Gender): string {
  if (gender === 'female') {
    return template.replace(/לרגל הגיעו לגיל/g, 'לרגל הגיעה לגיל');
  }
  if (gender === 'unspecified') {
    return template.replace(/לרגל הגיעו לגיל/g, 'לרגל גיל');
  }
  return template;
}

export function renderTemplateText(
  template: string,
  vars: Record<string, string>,
  gender: Gender = 'unspecified'
): string {
  let result = adaptTemplateForGender(template, gender);
  for (const [key, value] of Object.entries(vars)) {
    result = result.split(`{{${key}}}`).join(value);
  }

  if (!vars['שנה']) {
    result = result
      .replace(/\(\s*שנה\s*\)/g, '')
      .replace(/\(\s*\?\s*\)/g, '')
      .replace(/\(\s*\)/g, '')
      .replace(/,?\s*לרגל\s+(?:הגיעו\s+|הגיעה\s+)?ל?גיל(?=[\s·,]|$)/g, '')
      .replace(/ברכות לרגל\s+שנות נישואין/g, 'ברכות לרגל יום הנישואין')
      .replace(/גיל\s*,/g, ',');
  }

  if (!vars['כתובת מייל']) {
    result = result
      .replace(/[,·\-–|]?\s*(?:ניתן לשלוח ברכות ל[-־]?|ברכות ל[-־]?|כתובת מייל[:：]?|מייל[:：]?|אימייל[:：]?)\s*(?=[·,.\-–]|$)/g, '');
  }
  if (!vars['טלפון']) {
    result = result
      .replace(/[,·\-–|]?\s*(?:להתקשרות[:：]?|בטלפון[:：]?|למספר[:：]?|טלפון[:：]?|נייד[:：]?)\s*(?=[·,.\-–]|$)/g, '');
  }
  return result
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*·/g, ' ·')
    .replace(/·\s*·+/g, '·')
    .replace(/^\s*[·,]\s*/g, '')
    .replace(/(?:\s*[·,]\s*)+$/g, '')
    .trim();
}

export function isRoundMilestoneAge(eventType: EventType, age: number | null): boolean {
  if (age === null || age < 10) return false;
  if (eventType === 'birthday') return age % 10 === 0;
  if (eventType === 'anniversary') return age % 10 === 0 || age === 25;
  if (eventType === 'unspecified') return age % 10 === 0;
  return false;
}

export function formatRoundMilestoneLabel(eventType: EventType, age: number | null): string {
  if (eventType === 'anniversary') {
    if (age === 25) return 'חתונת הכסף (25)';
    if (age === 50) return 'חתונת הזהב (50)';
  }
  return age !== null ? `עגול (${age})` : 'תאריך עגול';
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

  const roundEnabled = list.milestones?.roundYears !== false;
  if (roundEnabled && isRoundMilestoneAge(event.eventType, age)) {
    if (event.eventType === 'birthday' && event.enableMilestones) {
      return {
        pair: list.templates.roundBirthday || DEFAULT_TEMPLATES.roundBirthday!,
        milestone: 'roundYear',
      };
    }
    if (event.eventType === 'anniversary') {
      return {
        pair: list.templates.roundAnniversary || DEFAULT_TEMPLATES.roundAnniversary!,
        milestone: 'roundYear',
      };
    }
    if (event.eventType === 'unspecified') {
      return {
        pair: list.templates.unspecified || DEFAULT_TEMPLATES.unspecified!,
        milestone: 'roundYear',
      };
    }
  }

  return { pair: list.templates[event.eventType] || DEFAULT_TEMPLATES[event.eventType] || DEFAULT_TEMPLATES.birthday, milestone: null };
}

export function resolveEventContact(
  event: HebrewEventDoc,
  contacts?: ContactDoc[]
): { email: string; phone: string; contact?: ContactDoc } {
  const directEmail = (event.email || '').trim();
  const directPhone = (event.phone || '').trim();
  let matched: ContactDoc | undefined;
  if (contacts && contacts.length > 0) {
    if (event.contactId) {
      matched = contacts.find((c) => c.id === event.contactId);
    }
    if (!matched) {
      const fullNameNorm = [event.firstName, event.lastName]
        .filter(Boolean)
        .join(' ')
        .trim()
        .toLowerCase();
      if (fullNameNorm) {
        matched = contacts.find((c) => {
          const cName = [c.firstName, c.lastName].filter(Boolean).join(' ').trim().toLowerCase();
          return cName === fullNameNorm;
        });
      }
    }
  }
  return {
    email: directEmail || (matched?.email || '').trim(),
    phone: directPhone || (matched?.phone || '').trim(),
    contact: matched,
  };
}

function buildOccurrenceRecord(params: {
  occurrenceKey: string;
  event: HebrewEventDoc;
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>;
  targetYear: number;
  targetMonth: number;
  targetDay: number;
  age: number | null;
  pair: TemplatePair;
  milestone: MilestoneType;
  today: Date;
  isAdarDuplicate?: boolean;
  recurrenceFrequency?: 'yearly' | 'monthly';
  monthlyIndex?: number;
  monthlyTotal?: number;
  allowCustomOverride?: boolean;
  contacts?: ContactDoc[];
}): ComputedOccurrence {
  const {
    occurrenceKey,
    event,
    list,
    targetYear,
    targetMonth,
    targetDay,
    age,
    pair,
    milestone,
    today,
    isAdarDuplicate,
    recurrenceFrequency,
    monthlyIndex,
    monthlyTotal,
    allowCustomOverride = true,
    contacts,
  } = params;

  const hd = new HDate(targetDay, targetMonth, targetYear);
  const greg = hd.greg();
  greg.setHours(0, 0, 0, 0);

  const diffMs = greg.getTime() - today.getTime();
  const daysFromToday = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const ageStr = age !== null ? String(age) : '';
  const ageHebrew = age !== null ? gematriya(age) : '';

  const fullName = [event.firstName, event.lastName].filter(Boolean).join(' ').trim();
  const hebFormatted = formatHebrewDate(targetDay, targetMonth, targetYear);
  const sourceFormatted = formatHebrewDate(event.hebDay, event.hebMonth, event.hebYear);
  const gregFormatted = formatGregorianDate(greg);
  const parasha = getParashaForHDate(hd);
  const { cleanNotes, customTitle, customDescription } = decodeEventNotes(event.notes);

  const cleanStartTime = isValidTimeHHMM(event.startTime) ? event.startTime.trim() : '';
  const cleanEndTime =
    cleanStartTime && isValidTimeHHMM(event.endTime) ? event.endTime.trim() : '';
  const isTimed = Boolean(cleanStartTime);
  const timeRangeStr = formatTimeRange(cleanStartTime, cleanEndTime);
  const resolvedContact = resolveEventContact(event, contacts);

  const genderPhrase =
    event.gender === 'female'
      ? 'לרגל הגיעה לגיל'
      : event.gender === 'male'
      ? 'לרגל הגיעו לגיל'
      : 'לרגל גיל';
  const arrivedVerb =
    event.gender === 'female' ? 'הגיעה' : event.gender === 'male' ? 'הגיעו' : 'הגעה';
  const benBat =
    event.gender === 'female' ? 'בת' : event.gender === 'male' ? 'בן' : '';
  const hisHer =
    event.gender === 'female' ? 'שלה' : event.gender === 'male' ? 'שלו' : '';

  const templateVars: Record<string, string> = {
    'שם פרטי': event.firstName || '',
    'שם משפחה': event.lastName || '',
    'שם מלא': fullName,
    'שנה': ageStr,
    'גיל': ageStr,
    'גיל_באותיות': ageHebrew,
    'לרגל_גיל': genderPhrase,
    'הגיעו': arrivedVerb,
    'בן_בת': benBat,
    'שלו_שלה': hisHer,
    'תאריך_עברי': hebFormatted,
    'תאריך_מקור': sourceFormatted,
    'תאריך_לועזי': gregFormatted,
    'פרשה': parasha,
    'סוג_אירוע': EVENT_TYPE_LABELS[event.eventType],
    'שעה': timeRangeStr,
    'כתובת מייל': resolvedContact.email,
    'כתובת_מייל': resolvedContact.email,
    'מייל': resolvedContact.email,
    'אימייל': resolvedContact.email,
    'email': resolvedContact.email,
    'טלפון': resolvedContact.phone,
    'נייד': resolvedContact.phone,
    'מספר טלפון': resolvedContact.phone,
    'מספר_טלפון': resolvedContact.phone,
    'phone': resolvedContact.phone,
    'הערות': cleanNotes,
  };

  const useCustomTitle = allowCustomOverride && customTitle.trim().length > 0;
  const useCustomDesc = allowCustomOverride && customDescription.trim().length > 0;
  const titleTemplate = useCustomTitle ? customTitle : pair.title;
  const descTemplate = useCustomDesc ? customDescription : pair.description;

  const renderedTitle = renderTemplateText(titleTemplate, templateVars, event.gender);
  let renderedDescription = renderTemplateText(descTemplate, templateVars, event.gender);
  if (!useCustomDesc && cleanNotes.trim() && !descTemplate.includes('{{הערות}}')) {
    renderedDescription = renderedDescription
      ? `${renderedDescription} · ${cleanNotes.trim()}`
      : cleanNotes.trim();
  }
  if (monthlyTotal && monthlyTotal > 1 && monthlyIndex && !useCustomDesc) {
    const monthlyNote = `מופע חודשי ${monthlyIndex} מתוך ${monthlyTotal}`;
    renderedDescription = renderedDescription
      ? `${renderedDescription} · ${monthlyNote}`
      : monthlyNote;
  }

  const holyInfo = isShabbatOrSpecifiedChag(greg);
  const reminderInfo = computeReminderForDate(
    greg,
    list.reminderSettings,
    isTimed ? cleanStartTime : undefined,
    event.eventType
  );

  return {
    occurrenceKey,
    eventId: event.id,
    event,
    targetHebYear: targetYear,
    targetHebMonth: targetMonth,
    targetHebDay: targetDay,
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
    isAdarDuplicate,
    isTimed,
    startTime: cleanStartTime || undefined,
    endTime: cleanEndTime || undefined,
    recurrenceFrequency,
    monthlyIndex,
    monthlyTotal,
    isShabbatOrChag: holyInfo.isShabbat || holyInfo.isChag,
    holyDayLabel: holyInfo.label,
    reminderInfo,
    resolvedEmail: resolvedContact.email || undefined,
    resolvedPhone: resolvedContact.phone || undefined,
  };
}

export function computeOccurrencesForEvent(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
  startHebYear?: number,
  contacts?: ContactDoc[]
): ComputedOccurrence[] {
  const baseHebYear = startHebYear ?? getCurrentHebrewYear();
  const yearsCount = Math.max(1, Math.min(30, list.yearsAhead || 10));
  const results: ComputedOccurrence[] = [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Branch A: Monthly Hebrew Recurrence
  if (event.recurrenceFrequency === 'monthly') {
    const totalMonths = Math.max(1, Math.min(120, Math.floor(event.monthlyCount || 12)));
    let curMonth = event.hebMonth;
    let curYear = event.hebYear > 0 ? event.hebYear : baseHebYear;
    const basePair =
      list.templates[event.eventType] ||
      DEFAULT_TEMPLATES[event.eventType] ||
      DEFAULT_TEMPLATES.birthday;

    for (let i = 0; i < totalMonths; i++) {
      const maxDays = getDaysInHebrewMonthSafe(curMonth, curYear);
      const day = Math.min(Math.max(1, event.hebDay), maxDays);
      results.push(
        buildOccurrenceRecord({
          occurrenceKey: `${event.id}_m_${curYear}_${curMonth}_${day}`,
          event,
          list,
          targetYear: curYear,
          targetMonth: curMonth,
          targetDay: day,
          age: null,
          pair: basePair,
          milestone: null,
          today,
          recurrenceFrequency: 'monthly',
          monthlyIndex: i + 1,
          monthlyTotal: totalMonths,
          contacts,
        })
      );
      const next = stepHebrewMonth(curMonth, curYear);
      curMonth = next.month;
      curYear = next.year;
    }

    return results;
  }

  // Branch B: 11-Hebrew-Month Siyum Kaddish milestone for recent Yahrzeit
  const allow11Months =
    event.eventType === 'yahrzeit' &&
    event.hebYear > 0 &&
    list.milestones?.yahrzeit11Months !== false;
  if (allow11Months) {
    const m11 = compute11MonthYahrzeitDate(
      event.hebDay,
      event.hebMonth,
      event.hebYear,
      list.milestones?.yahrzeit11MonthTiming || 'exact'
    );
    if (m11) {
      const hd11 = new HDate(m11.day, m11.month, m11.year);
      const greg11 = hd11.greg();
      greg11.setHours(0, 0, 0, 0);
      const daysFromToday11 = Math.round((greg11.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysFromToday11 >= 0) {
        const pair11 = list.templates.yahrzeit11Months || DEFAULT_TEMPLATES.yahrzeit11Months!;
        results.push(
          buildOccurrenceRecord({
            occurrenceKey: `${event.id}_11m_${m11.year}_${m11.month}_${m11.day}`,
            event,
            list,
            targetYear: m11.year,
            targetMonth: m11.month,
            targetDay: m11.day,
            age: null,
            pair: pair11,
            milestone: 'yahrzeit11Months',
            today,
            recurrenceFrequency: 'yearly',
            allowCustomOverride: false,
            contacts,
          })
        );
      }
    }
  }

  // Branch C: Yearly Hebrew Recurrence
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
        event.eventType,
        { milestones: list.milestones, origHebYear: event.hebYear }
      );
      const rawAge = event.hebYear > 0 ? targetYear - event.hebYear : null;
      const age = rawAge !== null && rawAge > 0 ? rawAge : null;
      const { pair, milestone } = selectTemplateForOccurrence(event, list, age);

      results.push(
        buildOccurrenceRecord({
          occurrenceKey: `${event.id}_${targetYear}_${month}_${day}`,
          event,
          list,
          targetYear,
          targetMonth: month,
          targetDay: day,
          age,
          pair,
          milestone,
          today,
          isAdarDuplicate: targetMonths.length > 1 && idx > 0,
          recurrenceFrequency: 'yearly',
          contacts,
        })
      );
    });
  }

  results.sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  return results;
}

export function getNextOccurrenceForEvent(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
  contacts?: ContactDoc[]
): ComputedOccurrence | null {
  const currentYear = getCurrentHebrewYear();
  const startYr = event.recurrenceFrequency === 'monthly' ? currentYear : currentYear - 1;
  const occs = computeOccurrencesForEvent(
    event,
    { ...list, yearsAhead: Math.max(2, list.yearsAhead) },
    startYr,
    contacts
  );
  const upcoming = occs.filter((o) => o.daysFromToday >= 0);
  upcoming.sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  return upcoming[0] || occs[occs.length - 1] || null;
}

export function computeAllUpcomingOccurrences(
  events: HebrewEventDoc[],
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
  contacts?: ContactDoc[]
): ComputedOccurrence[] {
  const currentYear = getCurrentHebrewYear();
  const all: ComputedOccurrence[] = [];
  for (const ev of events) {
    const occs = computeOccurrencesForEvent(ev, list, currentYear, contacts);
    all.push(...occs);
  }
  all.sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  return all;
}

export function computeListSyncSignature(
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
  events: HebrewEventDoc[],
  contacts?: ContactDoc[]
): string {
  const sortedEvents = [...events]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((e) => {
      const rc = resolveEventContact(e, contacts);
      return {
        id: e.id,
        fn: e.firstName,
        ln: e.lastName,
        t: e.eventType,
        g: e.gender,
        hd: e.hebDay,
        hm: e.hebMonth,
        hy: e.hebYear,
        ap: e.adarPreference,
        m: e.enableMilestones,
        st: e.startTime || '',
        et: e.endTime || '',
        rf: e.recurrenceFrequency || 'yearly',
        mc: e.monthlyCount || 0,
        em: rc.email,
        ph: rc.phone,
        n: e.notes,
      };
    });
  const payload = JSON.stringify({
    y: list.yearsAhead,
    ap: list.defaultAdarPreference,
    m: list.milestones,
    tpl: list.templates,
    rem: list.reminderSettings || DEFAULT_REMINDER_SETTINGS,
    ev: sortedEvents,
  });
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h_${(hash >>> 0).toString(36)}_${sortedEvents.length}`;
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

  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m, day: d };
    }
  }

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
    const clean = str.replace(/[״׳"'\`]/g, '');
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

  const parts = str.replace(monthMatchedText, '|').split('|');
  const beforeTokens = (parts[0] || '').trim().split(/\s+/).filter(Boolean);
  const afterTokens = (parts[1] || '').trim().split(/\s+/).filter(Boolean);

  const dayToken = beforeTokens[beforeTokens.length - 1] || '';
  const hebDay = parseHebrewNumberOrGematriya(dayToken);
  if (!hebDay || hebDay < 1 || hebDay > 30) return null;

  let hebYear = 0;
  if (afterTokens.length > 0) {
    hebYear = parseHebrewYearFlexible(afterTokens.join(' '));
  }

  return { hebDay, hebMonth: foundMonth, hebYear };
}

// ---------- Greeting Composer & Monthly Digest Helpers ----------

export function buildGreetingMessage(occ: ComputedOccurrence): {
  subject: string;
  body: string;
} {
  const fullName = [occ.event.firstName, occ.event.lastName].filter(Boolean).join(' ').trim();
  const parashaPart = occ.parasha ? ` (פרשת ${occ.parasha})` : '';
  if (occ.event.eventType === 'yahrzeit') {
    const soulBlessing =
      occ.event.gender === 'female'
        ? 'תהא נשמתה צרורה בצרור החיים.'
        : occ.event.gender === 'male'
        ? 'תהא נשמתו צרורה בצרור החיים.'
        : 'תהא נשמתם צרורה בצרור החיים.';
    const memoryBlessing =
      occ.event.gender === 'female'
        ? 'יהי זכרה ברוך.'
        : occ.event.gender === 'male'
        ? 'יהי זכרו ברוך.'
        : 'יהי זכרם ברוך.';
    if (occ.milestone === 'yahrzeit11Months') {
      return {
        subject: `סיום י״א חודש — ${fullName}`,
        body: `תנחומים וזיכרון מכבד לציון סיום י״א החודש מפטירת ${fullName}, החל ב${occ.hebrewDateFormatted}${parashaPart} (${occ.gregorianFormatted}). ${soulBlessing}`,
      };
    }
    const yrStr = occ.age ? ` (שנה ${occ.age})` : '';
    return {
      subject: `לזכר ${fullName} — יום השנה${yrStr}`,
      body: `ביום הזיכרון${yrStr} לפטירת ${fullName}, החל ב${occ.hebrewDateFormatted}${parashaPart} (${occ.gregorianFormatted}), שולחים חיבוק וניחומים. ${memoryBlessing}`,
    };
  }
  if (occ.event.eventType === 'anniversary') {
    const special =
      occ.milestone === 'roundYear'
        ? ` (${formatRoundMilestoneLabel('anniversary', occ.age)})`
        : occ.age
        ? ` לרגל ${occ.age} שנות נישואין`
        : '';
    return {
      subject: `מזל טוב ליום הנישואין${special ? ' — ' + fullName : ''}`,
      body: `מזל טוב וברכות חמות ל${fullName}${special}, החל ב${occ.hebrewDateFormatted}${parashaPart} (${occ.gregorianFormatted})! שתזכו לעוד שנים רבות של שמחה, בריאות ושלווה.`,
    };
  }
  if (occ.event.eventType === 'birthday') {
    let milestoneLine = '';
    if (occ.milestone === 'barMitzvah') {
      milestoneLine = ' לרגל הגיעו למצוות (בר מצווה, גיל 13)';
    } else if (occ.milestone === 'batMitzvah') {
      milestoneLine = ' לרגל הגיעה למצוות (בת מצווה, גיל 12)';
    } else if (occ.milestone === 'chalakah') {
      milestoneLine = ' לרגל חגיגת החלאקה (גיל 3)';
    } else if (occ.milestone === 'roundYear' && occ.age) {
      milestoneLine = ` לרגל חגיגת גיל ${occ.age} העגול`;
    } else if (occ.age) {
      const verb = occ.event.gender === 'female' ? 'הגיעה' : occ.event.gender === 'male' ? 'הגיעו' : '';
      milestoneLine = verb ? ` לרגל ${verb} לגיל ${occ.age}` : ` לגיל ${occ.age}`;
    }
    return {
      subject: `מזל טוב ל${fullName}!`,
      body: `יום הולדת עברי שמח ומזל טוב ל${fullName}${milestoneLine}, החל ב${occ.hebrewDateFormatted}${parashaPart} (${occ.gregorianFormatted})! ברכות לבריאות, הצלחה ושנים טובות ומתוקות.`,
    };
  }
  return {
    subject: `תזכורת למועד: ${occ.renderedTitle}`,
    body: `תזכורת עבור ${occ.renderedTitle} בתאריך ${occ.hebrewDateFormatted}${parashaPart} (${occ.gregorianFormatted}).${occ.renderedDescription ? ' ' + occ.renderedDescription : ''}`,
  };
}

export function buildMonthlyDigestText(
  listName: string,
  occurrences: ComputedOccurrence[],
  daysWindow: number = 30
): { subject: string; body: string } {
  const upcoming = occurrences
    .filter((o) => o.daysFromToday >= 0 && o.daysFromToday <= daysWindow)
    .sort((a, b) => a.gregorianDate.getTime() - b.gregorianDate.getTime());
  const subject = `סיכום מועדים עבריים ל-${daysWindow} הימים הקרובים — ${listName}`;
  if (upcoming.length === 0) {
    return {
      subject,
      body: `רשימה: ${listName}\nאין אירועים מתוכננים ב-${daysWindow} הימים הקרובים.`,
    };
  }
  const lines = upcoming.map((o, idx) => {
    const when =
      o.daysFromToday === 0
        ? 'היום'
        : o.daysFromToday === 1
        ? 'מחר'
        : `בעוד ${o.daysFromToday} ימים`;
    const contactParts = [
      o.resolvedEmail ? `מייל: ${o.resolvedEmail}` : '',
      o.resolvedPhone ? `טלפון: ${o.resolvedPhone}` : '',
    ].filter(Boolean);
    return `${idx + 1}. ${o.renderedTitle} | ${o.hebrewDateFormatted} (${o.gregorianFormatted}) — ${when}${
      contactParts.length > 0 ? ` [${contactParts.join(' · ')}]` : ''
    }`;
  });
  return {
    subject,
    body: `סיכום מועדים עבריים — ${listName} (${upcoming.length} אירועים ב-${daysWindow} הימים הקרובים):\n\n${lines.join('\n')}`,
  };
}


// ---------- Hebrew Monthly Calendar Grid Helper ----------

export interface HebrewCalendarDayCell {
  hebDay: number;
  hebDayGematriya: string;
  gregDate: Date;
  gregIso: string;
  gregFormatted: string;
  weekday: number;
  parasha: string | null;
  holidayLabels: string[];
  isChag: boolean;
  isRoshChodesh: boolean;
  isToday: boolean;
}

export interface HebrewMonthCalendarData {
  hebYear: number;
  hebMonth: number;
  monthName: string;
  yearGematriya: string;
  monthTitle: string;
  daysInMonth: number;
  firstWeekday: number;
  cells: HebrewCalendarDayCell[];
  prevMonth: { month: number; year: number };
  nextMonth: { month: number; year: number };
}

export function stepHebrewMonthBackward(
  hebMonth: number,
  hebYear: number
): { month: number; year: number } {
  if (hebMonth === months.TISHREI) {
    return { month: months.ELUL, year: hebYear - 1 };
  }
  if (hebMonth === months.NISAN) {
    return {
      month: isLeapYear(hebYear) ? months.ADAR_II : months.ADAR_I,
      year: hebYear,
    };
  }
  if (hebMonth === months.ADAR_II) {
    return { month: months.ADAR_I, year: hebYear };
  }
  return { month: hebMonth - 1, year: hebYear };
}

export function getHebrewMonthCalendarData(
  hebYear: number,
  hebMonth: number
): HebrewMonthCalendarData {
  let safeMonth = hebMonth;
  if (safeMonth === months.ADAR_II && !isLeapYear(hebYear)) {
    safeMonth = months.ADAR_I;
  }
  const daysInMonth = getDaysInHebrewMonthSafe(safeMonth, hebYear);
  const firstHd = new HDate(1, safeMonth, hebYear);
  const firstGreg = firstHd.greg();
  const firstWeekday = firstGreg.getDay();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = toIsoDateString(today);

  const calEvents = HebrewCalendar.calendar({
    year: hebYear,
    month: safeMonth,
    isHebrewYear: true,
    il: true,
    sedrot: true,
  });

  const byDay = new Map<number, { parasha: string | null; holidayLabels: string[]; isChag: boolean; isRoshChodesh: boolean }>();
  for (const ce of calEvents) {
    const mask = ce.getFlags();
    if (
      mask &
      (flags.LIGHT_CANDLES |
        flags.LIGHT_CANDLES_TZEIS |
        flags.YOM_TOV_ENDS |
        flags.OMER_COUNT |
        flags.SHABBAT_MEVARCHIM |
        flags.MOLAD |
        flags.DAILY_LEARNING |
        flags.DAF_YOMI |
        flags.MISHNA_YOMI |
        flags.YERUSHALMI_YOMI |
        flags.NACH_YOMI |
        flags.KIDDUSH_LEVANA)
    ) {
      continue;
    }
    const ceDate = ce.getDate();
    if (ceDate.getMonth() !== safeMonth || ceDate.getFullYear() !== hebYear) continue;
    const day = ceDate.getDate();
    const text = ce.render('he').replace(/[\u0591-\u05C7]/g, '').trim();
    if (!text) continue;
    let entry = byDay.get(day);
    if (!entry) {
      entry = { parasha: null, holidayLabels: [], isChag: false, isRoshChodesh: false };
      byDay.set(day, entry);
    }
    if (mask & flags.PARSHA_HASHAVUA) {
      entry.parasha = text;
    } else {
      if (mask & flags.CHAG) entry.isChag = true;
      if (mask & flags.ROSH_CHODESH) entry.isRoshChodesh = true;
      if (!entry.holidayLabels.includes(text)) {
        entry.holidayLabels.push(text);
      }
    }
  }

  const cells: HebrewCalendarDayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const hd = new HDate(d, safeMonth, hebYear);
    const gregDate = hd.greg();
    gregDate.setHours(0, 0, 0, 0);
    const gregIso = toIsoDateString(gregDate);
    const info = byDay.get(d);
    cells.push({
      hebDay: d,
      hebDayGematriya: gematriya(d),
      gregDate,
      gregIso,
      gregFormatted: `${String(gregDate.getDate()).padStart(2, '0')}/${String(gregDate.getMonth() + 1).padStart(2, '0')}`,
      weekday: gregDate.getDay(),
      parasha: info?.parasha || null,
      holidayLabels: info?.holidayLabels || [],
      isChag: Boolean(info?.isChag),
      isRoshChodesh: Boolean(info?.isRoshChodesh),
      isToday: gregIso === todayIso,
    });
  }

  const monthName = getHebrewMonthName(safeMonth, hebYear);
  const yearGematriya = gematriya(hebYear);
  return {
    hebYear,
    hebMonth: safeMonth,
    monthName,
    yearGematriya,
    monthTitle: `${monthName} ${yearGematriya}`,
    daysInMonth,
    firstWeekday,
    cells,
    prevMonth: stepHebrewMonthBackward(safeMonth, hebYear),
    nextMonth: stepHebrewMonth(safeMonth, hebYear),
  };
}

// ---------- Duplicate Detection Helpers (Events & Contacts) ----------

export interface DuplicateEventGroup {
  id: string;
  reason: string;
  events: HebrewEventDoc[];
  suggestedKeepId: string;
}

export interface DuplicateContactGroup {
  id: string;
  reason: string;
  contacts: ContactDoc[];
  suggestedKeepId: string;
}

function normalizeNameForDup(first: string, last: string): string {
  return `${first || ''} ${last || ''}`
    .trim()
    .toLowerCase()
    .replace(/[\u0591-\u05C7״׳"'\`\-.,]/g, '')
    .replace(/\s+/g, ' ');
}

function scoreEventRichness(ev: HebrewEventDoc): number {
  let score = 0;
  if (ev.hebYear > 0) score += 4;
  if (ev.gregYear > 0) score += 2;
  if (ev.email?.trim()) score += 3;
  if (ev.phone?.trim()) score += 3;
  if (ev.contactId) score += 2;
  if (ev.notes?.trim()) score += 1;
  if (ev.startTime?.trim()) score += 1;
  return score;
}

export function findDuplicateEventGroups(events: HebrewEventDoc[]): DuplicateEventGroup[] {
  const usedIds = new Set<string>();
  const groups: DuplicateEventGroup[] = [];

  const exactMap = new Map<string, HebrewEventDoc[]>();
  for (const ev of events) {
    const norm = normalizeNameForDup(ev.firstName, ev.lastName);
    if (!norm) continue;
    const key = `${norm}::${ev.eventType}::${ev.hebMonth}::${ev.hebDay}`;
    const arr = exactMap.get(key) || [];
    arr.push(ev);
    exactMap.set(key, arr);
  }
  for (const [key, list] of exactMap.entries()) {
    if (list.length > 1) {
      const sorted = [...list].sort((a, b) => scoreEventRichness(b) - scoreEventRichness(a));
      groups.push({
        id: `exact_${key}`,
        reason: 'שם, סוג ותאריך עברי זהים',
        events: sorted,
        suggestedKeepId: sorted[0].id,
      });
      for (const e of sorted) usedIds.add(e.id);
    }
  }

  const nameMap = new Map<string, HebrewEventDoc[]>();
  for (const ev of events) {
    if (usedIds.has(ev.id)) continue;
    const norm = normalizeNameForDup(ev.firstName, ev.lastName);
    if (!norm) continue;
    const key = `${norm}::${ev.eventType}`;
    const arr = nameMap.get(key) || [];
    arr.push(ev);
    nameMap.set(key, arr);
  }
  for (const [key, list] of nameMap.entries()) {
    if (list.length > 1) {
      const sorted = [...list].sort((a, b) => scoreEventRichness(b) - scoreEventRichness(a));
      groups.push({
        id: `name_${key}`,
        reason: 'אותו שם וסוג אירוע (תאריך שונה — ייתכן הפרש שקיעה/הקלדה)',
        events: sorted,
        suggestedKeepId: sorted[0].id,
      });
    }
  }

  return groups;
}

function normalizePhoneDigits(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length > 9 ? digits.slice(-9) : digits;
}

function scoreContactRichness(c: ContactDoc): number {
  let score = 0;
  if (c.email?.trim()) score += 4;
  if (c.phone?.trim()) score += 4;
  if (c.googleResourceName) score += 3;
  if (c.tags?.length) score += 2;
  if (c.notes?.trim()) score += 1;
  return score;
}

export function findDuplicateContactGroups(contacts: ContactDoc[]): DuplicateContactGroup[] {
  const n = contacts.length;
  if (n < 2) return [];
  const parent = Array.from({ length: n }, (_, i) => i);
  const reasons = new Map<number, Set<string>>();

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number, reason: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
    const root = find(ra);
    if (!reasons.has(root)) reasons.set(root, new Set());
    reasons.get(root).add(reason);
  };

  const emailIdx = new Map<string, number>();
  const phoneIdx = new Map<string, number>();
  const nameIdx = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const c = contacts[i];
    const em = (c.email || '').trim().toLowerCase();
    if (em) {
      if (emailIdx.has(em)) unite(emailIdx.get(em), i, 'אימייל זהה');
      else emailIdx.set(em, i);
    }
    const ph = normalizePhoneDigits(c.phone || '');
    if (ph) {
      if (phoneIdx.has(ph)) unite(phoneIdx.get(ph), i, 'טלפון זהה');
      else phoneIdx.set(ph, i);
    }
    const nm = normalizeNameForDup(c.firstName, c.lastName);
    if (nm) {
      if (nameIdx.has(nm)) unite(nameIdx.get(nm), i, 'שם זהה');
      else nameIdx.set(nm, i);
    }
  }

  const buckets = new Map<number, ContactDoc[]>();
  const bucketReasons = new Map<number, Set<string>>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const arr = buckets.get(root) || [];
    arr.push(contacts[i]);
    buckets.set(root, arr);
    const r = reasons.get(i);
    if (r) {
      if (!bucketReasons.has(root)) bucketReasons.set(root, new Set());
      for (const item of r) bucketReasons.get(root).add(item);
    }
  }

  const result: DuplicateContactGroup[] = [];
  for (const [root, list] of buckets.entries()) {
    if (list.length > 1) {
      const sorted = [...list].sort((a, b) => scoreContactRichness(b) - scoreContactRichness(a));
      const rList = Array.from(bucketReasons.get(root) || ['רשומות תואמות']);
      result.push({
        id: `cdup_${sorted[0].id}`,
        reason: rList.join(' · '),
        contacts: sorted,
        suggestedKeepId: sorted[0].id,
      });
    }
  }
  return result;
}
