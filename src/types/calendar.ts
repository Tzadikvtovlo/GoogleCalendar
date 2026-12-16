export type EventType = 'birthday' | 'anniversary' | 'yahrzeit' | 'unspecified';

export type Gender = 'male' | 'female' | 'unspecified';

export type AdarPreference = 'adar_b' | 'adar_a' | 'both';

export type SourceCalendar = 'gregorian' | 'hebrew';

export type RecurrenceFrequency = 'yearly' | 'monthly';

export type ReminderTimingPreset =
  | 'none'
  | 'same_day_midnight'
  | 'evening_before_21'
  | 'evening_before_20'
  | 'evening_before_18'
  | 'afternoon_before_14'
  | 'two_days_before_20'
  | 'week_before_10';

export type YahrzeitDay30Rule = 'day29' | 'rosh_chodesh' | 'first_year_rosh_chodesh';
export type GeneralDay30Rule = 'rosh_chodesh' | 'day29';
export type Yahrzeit11MonthTiming = 'exact' | 'day_before';

export const YAHRZEIT_DAY30_LABELS: Record<YahrzeitDay30Rule, string> = {
  day29: 'תמיד כ״ט בחודש (המנהג המקובל ביארצייט)',
  rosh_chodesh: 'תמיד א׳ בחודש הבא (כסלו / טבת / ניסן)',
  first_year_rosh_chodesh: 'בשנה הראשונה א׳ בחודש הבא, ולאחר מכן כ״ט בחודש',
};

export const GENERAL_DAY30_LABELS: Record<GeneralDay30Rule, string> = {
  rosh_chodesh: 'א׳ בחודש הבא (כסלו / טבת / ניסן — ברירת מחדל)',
  day29: 'כ״ט בחודש (סוף החודש החסר)',
};

export const YAHRZEIT_11M_TIMING_LABELS: Record<Yahrzeit11MonthTiming, string> = {
  exact: 'בתאריך המלא (השלמת י״א חודש)',
  day_before: 'יום קודם (הנוהגים להפסיק קדיש יום לפני תום י״א חודש)',
};

export interface ReminderSettings {
  enabled: boolean;
  preset: ReminderTimingPreset;
  perTypePresets?: Partial<Record<EventType, ReminderTimingPreset>>;
  advanceBeforeShabbatChag: boolean;
  erevShabbatChagHour: number; // 8..16 (e.g. 13 => 13:00 on Erev Shabbat/Chag)
  browserDigestEnabled?: boolean;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  preset: 'evening_before_20',
  advanceBeforeShabbatChag: true,
  erevShabbatChagHour: 13,
  browserDigestEnabled: false,
};

export const REMINDER_PRESET_LABELS: Record<ReminderTimingPreset, string> = {
  none: 'ללא תזכורת אוטומטית',
  evening_before_20: 'ערב קודם ב־20:00 (כניסת היום העברי — מומלץ)',
  evening_before_21: 'ערב קודם ב־21:00',
  evening_before_18: 'ערב קודם ב־18:00',
  afternoon_before_14: 'צהרי היום שלפני (14:00)',
  same_day_midnight: 'בחצות כניסת היום (00:00)',
  two_days_before_20: 'יומיים קודם ב־20:00',
  week_before_10: 'שבוע קודם ב־10:00',
};

export interface TemplatePair {
  title: string;
  description: string;
}

export interface EventTemplates {
  birthday: TemplatePair;
  anniversary: TemplatePair;
  yahrzeit: TemplatePair;
  unspecified?: TemplatePair;
  chalakah: TemplatePair;
  batMitzvah: TemplatePair;
  barMitzvah: TemplatePair;
  yahrzeit11Months?: TemplatePair;
  roundBirthday?: TemplatePair;
  roundAnniversary?: TemplatePair;
}

export interface MilestoneSettings {
  chalakah: boolean;
  batMitzvah: boolean;
  barMitzvah: boolean;
  yahrzeit11Months?: boolean;
  yahrzeit11MonthTiming?: Yahrzeit11MonthTiming;
  roundYears?: boolean;
  yahrzeitDay30Rule?: YahrzeitDay30Rule;
  generalDay30Rule?: GeneralDay30Rule;
}

export interface EventListDoc {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  yearsAhead: number;
  defaultAdarPreference: AdarPreference;
  milestones: MilestoneSettings;
  templates: EventTemplates;
  reminderSettings?: ReminderSettings;
  googleCalendarId: string;
  googleCalendarSummary: string;
  lastSyncedIso: string;
  lastSyncedHash?: string;
  shareEnabled: boolean;
  shareId: string;
  allowSubmissions?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HebrewEventDoc {
  id: string;
  listId: string;
  ownerId: string;
  firstName: string;
  lastName: string;
  eventType: EventType;
  gender: Gender;
  sourceCalendar: SourceCalendar;
  gregYear: number; // 0 if unknown
  gregMonth: number; // 0 if unknown
  gregDay: number; // 0 if unknown
  afterSunset: boolean;
  hebDay: number; // 1..30
  hebMonth: number; // @hebcal/hdate months enum (1..13)
  hebYear: number; // 0 if unknown
  adarPreference: AdarPreference;
  enableMilestones: boolean;
  startTime?: string; // "HH:MM" (24h) or ""
  endTime?: string; // "HH:MM" (24h) or ""
  recurrenceFrequency?: RecurrenceFrequency; // default 'yearly'
  monthlyCount?: number; // 1..120 months when recurrenceFrequency === 'monthly'
  email?: string;
  phone?: string;
  contactId?: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactDoc {
  id: string;
  ownerId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  tags: string[];
  notes: string;
  googleResourceName?: string;
  googleEtag?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface EventSubmissionDoc {
  id: string;
  shareId: string;
  listId: string;
  ownerId: string;
  submitterName: string;
  firstName: string;
  lastName: string;
  eventType: EventType;
  gender: Gender;
  sourceCalendar: SourceCalendar;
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
  status: SubmissionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MilestoneType =
  | 'chalakah'
  | 'batMitzvah'
  | 'barMitzvah'
  | 'yahrzeit11Months'
  | 'roundYear'
  | null;

export interface OccurrenceReminderInfo {
  minutesBeforeStart: number;
  shiftedForShabbatChag: boolean;
  reminderDateLabel: string;
  reminderIso: string;
}

export interface ComputedOccurrence {
  occurrenceKey: string;
  eventId: string;
  event: HebrewEventDoc;
  targetHebYear: number;
  targetHebMonth: number;
  targetHebDay: number;
  hebrewDateFormatted: string;
  gregorianDate: Date;
  gregorianIso: string; // YYYY-MM-DD
  gregorianFormatted: string;
  daysFromToday: number;
  age: number | null;
  ageHebrew: string;
  milestone: MilestoneType;
  parasha: string;
  renderedTitle: string;
  renderedDescription: string;
  isAdarDuplicate?: boolean;
  isTimed?: boolean;
  startTime?: string;
  endTime?: string;
  recurrenceFrequency?: RecurrenceFrequency;
  monthlyIndex?: number;
  monthlyTotal?: number;
  isShabbatOrChag?: boolean;
  holyDayLabel?: string | null;
  reminderInfo?: OccurrenceReminderInfo | null;
  resolvedEmail?: string;
  resolvedPhone?: string;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  theme: 'light' | 'dark';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExcelColumnField =
  | 'ignore'
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'eventType'
  | 'gender'
  | 'gregFullDate'
  | 'gregPartialDate'
  | 'gregDay'
  | 'gregMonth'
  | 'gregYear'
  | 'hebFullDate'
  | 'hebDay'
  | 'hebMonth'
  | 'hebYear'
  | 'afterSunset'
  | 'adarPreference'
  | 'startTime'
  | 'endTime'
  | 'recurrenceFrequency'
  | 'email'
  | 'phone'
  | 'notes';

export const DEFAULT_TEMPLATES: EventTemplates = {
  birthday: {
    title: 'יום הולדת עברי שמח ל{{שם מלא}} ({{שנה}})',
    description:
      'מזל טוב ל{{שם פרטי}} {{שם משפחה}}, {{לרגל_גיל}} {{שנה}} · תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
  anniversary: {
    title: 'יום נישואין שמח ל{{שם מלא}} ({{שנה}})',
    description:
      'ברכות לרגל {{שנה}} שנות נישואין · תאריך עברי: {{תאריך_עברי}} · {{הערות}}',
  },
  yahrzeit: {
    title: 'יארצייט — {{שם מלא}} (שנה {{שנה}})',
    description:
      'יום הזיכרון לפטירת {{שם מלא}} · תאריך עברי: {{תאריך_עברי}} · {{הערות}}',
  },
  unspecified: {
    title: '{{שם מלא}}',
    description:
      'תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
  chalakah: {
    title: 'חלאקה ל{{שם פרטי}} {{שם משפחה}} — גיל 3!',
    description:
      'מזל טוב לחגיגת החלאקה של {{שם מלא}} בגיל {{שנה}} ({{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
  batMitzvah: {
    title: 'בת מצווה ל{{שם פרטי}} {{שם משפחה}} — גיל 12!',
    description:
      'מזל טוב לרגל הגיעה למצוות של {{שם מלא}} (גיל {{שנה}}, {{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
  barMitzvah: {
    title: 'בר מצווה ל{{שם פרטי}} {{שם משפחה}} — גיל 13!',
    description:
      'מזל טוב לרגל הגיעו למצוות של {{שם מלא}} (גיל {{שנה}}, {{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
  yahrzeit11Months: {
    title: 'סיום י״א חודש — {{שם מלא}}',
    description:
      'סיום אמירת קדיש (י״א חודש מפטירת {{שם מלא}}) · תאריך עברי: {{תאריך_עברי}} · (יש הנוהגים להפסיק יום קודם) · {{הערות}}',
  },
  roundBirthday: {
    title: 'יום הולדת עגול {{שנה}} ל{{שם מלא}}!',
    description:
      'חוגגים עשור עגול! מזל טוב ל{{שם מלא}} {{לרגל_גיל}} {{שנה}} ({{גיל_באותיות}}) · תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
  roundAnniversary: {
    title: 'יום נישואין עגול ({{שנה}} שנים) — {{שם מלא}}!',
    description:
      'ברכות חמות לרגל {{שנה}} שנות נישואין ({{גיל_באותיות}}) · תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
};

export const TEMPLATE_TOKENS: { token: string; label: string; example: string }[] = [
  { token: '{{שם פרטי}}', label: 'שם פרטי', example: 'יוסי' },
  { token: '{{שם משפחה}}', label: 'שם משפחה', example: 'כהן' },
  { token: '{{שם מלא}}', label: 'שם מלא', example: 'יוסי כהן' },
  { token: '{{שנה}}', label: 'גיל / מספר שנים', example: '13' },
  { token: '{{גיל_באותיות}}', label: 'גיל בגימטריה', example: 'י״ג' },
  { token: '{{לרגל_גיל}}', label: 'ניסוח גיל לפי מגדר', example: 'לרגל הגיעו/הגיעה לגיל' },
  { token: '{{הגיעו}}', label: 'הגיעו / הגיעה', example: 'הגיעו' },
  { token: '{{בן_בת}}', label: 'בן / בת', example: 'בן' },
  { token: '{{תאריך_עברי}}', label: 'תאריך עברי', example: 'ט״ו באדר תשפ״ז' },
  { token: '{{תאריך_מקור}}', label: 'תאריך לידה/מקור', example: 'ט״ו באדר תשע״ד' },
  { token: '{{פרשה}}', label: 'פרשת השבוע', example: 'תצווה' },
  { token: '{{סוג_אירוע}}', label: 'סוג האירוע', example: 'יום הולדת' },
  { token: '{{שעה}}', label: 'שעת האירוע', example: '18:00–19:30' },
  { token: '{{כתובת מייל}}', label: 'כתובת מייל', example: 'yossi@example.com' },
  { token: '{{טלפון}}', label: 'טלפון', example: '050-1234567' },
  { token: '{{הערות}}', label: 'הערות', example: 'נולד בבוקר' },
];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  birthday: 'יום הולדת',
  anniversary: 'יום נישואין',
  yahrzeit: 'יום פטירה (יארצייט)',
  unspecified: 'לא מוגדר',
};

export const ADAR_PREFERENCE_LABELS: Record<AdarPreference, string> = {
  adar_b: "אדר ב' (ברירת מחדל)",
  adar_a: "אדר א'",
  both: "שניהם (אדר א' ואדר ב')",
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'זכר',
  female: 'נקבה',
  unspecified: 'לא צוין',
};
