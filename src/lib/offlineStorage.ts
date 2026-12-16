import { months } from '@hebcal/hdate';
import {
  ContactDoc,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EventListDoc,
  HebrewEventDoc,
} from '../types/calendar';

export const OFFLINE_LISTS_KEY = 'luach_ivri_offline_lists_v1';
export const OFFLINE_EVENTS_KEY = 'luach_ivri_offline_events_v1';
export const OFFLINE_CONTACTS_KEY = 'luach_ivri_offline_contacts_v1';

export const DEMO_LIST: EventListDoc = {
  id: 'offline_list_default',
  ownerId: 'offline',
  name: 'רשימה מקומית (אופליין)',
  description: 'נשמרת במחשב שלך לעבודה מלאה גם ללא חיבור לאינטרנט',
  yearsAhead: 10,
  defaultAdarPreference: 'adar_b',
  milestones: {
    chalakah: true,
    batMitzvah: true,
    barMitzvah: true,
    yahrzeit11Months: true,
    roundYears: true,
  },
  templates: DEFAULT_TEMPLATES,
  googleCalendarId: '',
  googleCalendarSummary: '',
  lastSyncedIso: '',
  lastSyncedHash: '',
  reminderSettings: DEFAULT_REMINDER_SETTINGS,
  shareEnabled: false,
  shareId: '',
};

export const DEMO_EVENTS: HebrewEventDoc[] = [
  {
    id: 'demo_1',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'יוסי',
    lastName: 'כהן',
    eventType: 'birthday',
    gender: 'male',
    sourceCalendar: 'gregorian',
    gregYear: 2014,
    gregMonth: 3,
    gregDay: 14,
    afterSunset: false,
    hebDay: 12,
    hebMonth: months.ADAR_II,
    hebYear: 5774,
    adarPreference: 'adar_b',
    enableMilestones: true,
    notes: 'עלייה לתורה',
  },
  {
    id: 'demo_2',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'נועה',
    lastName: 'ישראלי',
    eventType: 'birthday',
    gender: 'female',
    sourceCalendar: 'gregorian',
    gregYear: 2015,
    gregMonth: 1,
    gregDay: 30,
    afterSunset: true,
    hebDay: 11,
    hebMonth: months.SHVAT,
    hebYear: 5775,
    adarPreference: 'adar_b',
    enableMilestones: true,
    notes: '',
  },
  {
    id: 'demo_3',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'דוד ושרה',
    lastName: 'לוי',
    eventType: 'anniversary',
    gender: 'unspecified',
    sourceCalendar: 'hebrew',
    gregYear: 0,
    gregMonth: 0,
    gregDay: 0,
    afterSunset: false,
    hebDay: 15,
    hebMonth: months.AV,
    hebYear: 5772,
    adarPreference: 'adar_b',
    enableMilestones: false,
    notes: 'ט״ו באב',
  },
  {
    id: 'demo_4',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'אברהם בן יצחק',
    lastName: 'מזרחי',
    eventType: 'yahrzeit',
    gender: 'male',
    sourceCalendar: 'hebrew',
    gregYear: 0,
    gregMonth: 0,
    gregDay: 0,
    afterSunset: false,
    hebDay: 18,
    hebMonth: months.ADAR_I,
    hebYear: 5765,
    adarPreference: 'adar_a',
    enableMilestones: false,
    notes: 'סבא ז״ל',
  },
];

export function loadOfflineLists(): EventListDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_LISTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as EventListDoc[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((l) => ({
          ...DEMO_LIST,
          ...l,
          milestones: {
            ...DEMO_LIST.milestones,
            ...(l.milestones || {}),
          },
          reminderSettings: {
            ...DEFAULT_REMINDER_SETTINGS,
            ...(l.reminderSettings || {}),
          },
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [DEMO_LIST];
}

export function loadOfflineContacts(): ContactDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_CONTACTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ContactDoc[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function loadOfflineEvents(): HebrewEventDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_EVENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HebrewEventDoc[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEMO_EVENTS;
}

export function saveOfflineLists(lists: EventListDoc[]): void {
  try {
    localStorage.setItem(OFFLINE_LISTS_KEY, JSON.stringify(lists));
  } catch {
    // ignore storage quota errors
  }
}

export function saveOfflineEvents(events: HebrewEventDoc[]): void {
  try {
    localStorage.setItem(OFFLINE_EVENTS_KEY, JSON.stringify(events));
  } catch {
    // ignore storage quota errors
  }
}

export function saveOfflineContacts(contacts: ContactDoc[]): void {
  try {
    localStorage.setItem(OFFLINE_CONTACTS_KEY, JSON.stringify(contacts));
  } catch {
    // ignore storage quota errors
  }
}
