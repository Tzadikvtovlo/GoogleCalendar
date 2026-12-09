import { HDate, Locale, gematriya, gematriyaStrToNum, isLeapYear, months } from '@hebcal/hdate';
import { Sedra } from '@hebcal/core';
import {
  AdarPreference,
  ComputedOccurrence,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  Gender,
  HebrewEventDoc,
  MilestoneType,
  OccurrenceReminderInfo,
  ReminderSettings,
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
  settings?: ReminderSettings
): OccurrenceReminderInfo | null {
  const cfg = settings || DEFAULT_REMINDER_SETTINGS;
  if (!cfg.enabled || cfg.preset === 'none') return null;

  const eventMidnight = new Date(
    eventDate.getFullYear(),
    eventDate.getMonth(),
    eventDate.getDate(),
    0,
    0,
    0,
    0
  );

  let daysBefore = 1;
  let hour = 20;
  switch (cfg.preset) {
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

  const rawMinutes = Math.round((eventMidnight.getTime() - rem.getTime()) / 60000);
  const minutesBeforeMidnight = Math.max(0, Math.min(40320, rawMinutes));
  const hh = String(rem.getHours()).padStart(2, '0');
  const reminderDateLabel = `${formatGregorianDate(rem)} בשעה ${hh}:00`;
  const reminderIso = `${toIsoDateString(rem)}T${hh}:00`;

  return {
    minutesBeforeMidnight,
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
  eventType: EventType
): { day: number; month: number } {
  const maxDays = getDaysInHebrewMonthSafe(targetMonth, targetYear);
  if (origDay <= maxDays) {
    return { day: origDay, month: targetMonth };
  }

  if (eventType === 'yahrzeit') {
    return { day: maxDays, month: targetMonth };
  }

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

  return result
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*·/g, ' ·')
    .replace(/·\s*·+/g, '·')
    .replace(/^\s*[·,]\s*/g, '')
    .replace(/(?:\s*[·,]\s*)+$/g, '')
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
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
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

      const rawAge = event.hebYear > 0 ? targetYear - event.hebYear : null;
      const age = rawAge !== null && rawAge > 0 ? rawAge : null;
      const ageStr = age !== null ? String(age) : '';
      const ageHebrew = age !== null ? gematriya(age) : '';
      const { pair, milestone } = selectTemplateForOccurrence(event, list, age);

      const fullName = [event.firstName, event.lastName].filter(Boolean).join(' ').trim();
      const hebFormatted = formatHebrewDate(day, month, targetYear);
      const sourceFormatted = formatHebrewDate(event.hebDay, event.hebMonth, event.hebYear);
      const gregFormatted = formatGregorianDate(greg);
      const parasha = getParashaForHDate(hd);
      const { cleanNotes, customTitle, customDescription } = decodeEventNotes(event.notes);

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
        'הערות': cleanNotes,
      };

      const titleTemplate = customTitle.trim() ? customTitle : pair.title;
      const descTemplate = customDescription.trim() ? customDescription : pair.description;

      const renderedTitle = renderTemplateText(titleTemplate, templateVars, event.gender);
      let renderedDescription = renderTemplateText(descTemplate, templateVars, event.gender);
      if (!customDescription.trim() && cleanNotes.trim() && !descTemplate.includes('{{הערות}}')) {
        renderedDescription = renderedDescription
          ? `${renderedDescription} · ${cleanNotes.trim()}`
          : cleanNotes.trim();
      }

      const holyInfo = isShabbatOrSpecifiedChag(greg);
      const reminderInfo = computeReminderForDate(greg, list.reminderSettings);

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
        isShabbatOrChag: holyInfo.isShabbat || holyInfo.isChag,
        holyDayLabel: holyInfo.label,
        reminderInfo,
      });
    });
  }

  return results;
}

export function getNextOccurrenceForEvent(
  event: HebrewEventDoc,
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>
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
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>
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

export function computeListSyncSignature(
  list: Pick<EventListDoc, 'yearsAhead' | 'defaultAdarPreference' | 'milestones' | 'templates' | 'reminderSettings'>,
  events: HebrewEventDoc[]
): string {
  const sortedEvents = [...events]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((e) => ({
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
      n: e.notes,
    }));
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
