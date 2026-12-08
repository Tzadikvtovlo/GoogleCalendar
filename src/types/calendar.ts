export type EventType = 'birthday' | 'anniversary' | 'yahrzeit' | 'unspecified';
export type Gender = 'male' | 'female' | 'unspecified';
export type AdarPreference = 'adar_b' | 'adar_a' | 'both';
export type SourceCalendar = 'gregorian' | 'hebrew';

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
}

export interface MilestoneSettings {
  chalakah: boolean;
  batMitzvah: boolean;
  barMitzvah: boolean;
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
  googleCalendarId: string;
  googleCalendarSummary: string;
  lastSyncedIso: string;
  shareEnabled: boolean;
  shareId: string;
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
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MilestoneType = 'chalakah' | 'batMitzvah' | 'barMitzvah' | null;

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
  | 'notes';

export const DEFAULT_TEMPLATES: EventTemplates = {
  birthday: {
    title: 'יום הולדת עברי שמח ל{{שם מלא}} ({{שנה}})',
    description: 'מזל טוב ל{{שם פרטי}} {{שם משפחה}}, לרגל הגיעו לגיל {{שנה}} · תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
  anniversary: {
    title: 'יום נישואין שמח ל{{שם מלא}} ({{שנה}})',
    description: 'ברכות לרגל {{שנה}} שנות נישואין · תאריך עברי: {{תאריך_עברי}} · {{הערות}}',
  },
  yahrzeit: {
    title: 'יארצייט — {{שם מלא}} (שנה {{שנה}})',
    description: 'יום הזיכרון לפטירת {{שם מלא}} · תאריך עברי: {{תאריך_עברי}} · {{הערות}}',
  },
  unspecified: {
    title: '{{שם מלא}}',
    description: 'תאריך עברי: {{תאריך_עברי}} · פרשת {{פרשה}} · {{הערות}}',
  },
  chalakah: {
    title: 'חלאקה ל{{שם פרטי}} {{שם משפחה}} — גיל 3!',
    description: 'מזל טוב לחגיגת החלאקה של {{שם מלא}} בגיל {{שנה}} ({{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
  batMitzvah: {
    title: 'בת מצווה ל{{שם פרטי}} {{שם משפחה}} — גיל 12!',
    description: 'מזל טוב לרגל הגיעה למצוות של {{שם מלא}} (גיל {{שנה}}, {{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
  barMitzvah: {
    title: 'בר מצווה ל{{שם פרטי}} {{שם משפחה}} — גיל 13!',
    description: 'מזל טוב לרגל הגיעו למצוות של {{שם מלא}} (גיל {{שנה}}, {{תאריך_עברי}}) · פרשת {{פרשה}} · {{הערות}}',
  },
};

export const TEMPLATE_TOKENS: { token: string; label: string; example: string }[] = [
  { token: '{{שם פרטי}}', label: 'שם פרטי', example: 'יוסי' },
  { token: '{{שם משפחה}}', label: 'שם משפחה', example: 'כהן' },
  { token: '{{שם מלא}}', label: 'שם מלא', example: 'יוסי כהן' },
  { token: '{{שנה}}', label: 'גיל / מספר שנים', example: '13' },
  { token: '{{גיל_באותיות}}', label: 'גיל בגימטריה', example: 'י״ג' },
  { token: '{{תאריך_עברי}}', label: 'תאריך עברי', example: 'ט״ו באדר תשפ״ז' },
  { token: '{{תאריך_מקור}}', label: 'תאריך לידה/מקור', example: 'ט״ו באדר תשע״ד' },
  { token: '{{פרשה}}', label: 'פרשת השבוע', example: 'תצווה' },
  { token: '{{סוג_אירוע}}', label: 'סוג האירוע', example: 'יום הולדת' },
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
