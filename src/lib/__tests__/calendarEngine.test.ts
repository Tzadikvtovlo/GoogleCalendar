import { describe, expect, it } from 'vitest';
import { months } from '@hebcal/hdate';
import {
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EventListDoc,
  HebrewEventDoc,
} from '../../types/calendar';
import {
  buildGreetingMessage,
  clampGregorianDay,
  computeAllUpcomingOccurrences,
  computeReminderForDate,
  convertGregorianToHebrew,
  decodeEventNotes,
  encodeEventNotes,
  findDuplicateContactGroups,
  findDuplicateEventGroups,
} from '../hebrewEngine';
import { generateIcsContent } from '../icsGenerator';
import {
  buildImportPayloadFromCandidates,
  parseIcsFileContent,
  parseRawEventsToCandidates,
} from '../calendarImportParser';
import { buildImportPreview } from '../excelParser';

function makeList(overrides: Partial<EventListDoc> = {}): EventListDoc {
  return {
    id: 'list_1',
    ownerId: 'user_1',
    name: 'משפחה',
    description: '',
    yearsAhead: 2,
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
    reminderSettings: { ...DEFAULT_REMINDER_SETTINGS },
    shareEnabled: false,
    shareId: '',
    ...overrides,
  };
}

function makeEvent(overrides: Partial<HebrewEventDoc> = {}): HebrewEventDoc {
  return {
    id: 'ev_1',
    listId: 'list_1',
    ownerId: 'user_1',
    firstName: 'דוד',
    lastName: 'כהן',
    eventType: 'birthday',
    gender: 'male',
    sourceCalendar: 'gregorian',
    gregYear: 1996,
    gregMonth: 5,
    gregDay: 14,
    afterSunset: false,
    hebDay: 25,
    hebMonth: months.IYYAR,
    hebYear: 5756,
    adarPreference: 'adar_b',
    enableMilestones: true,
    notes: '',
    ...overrides,
  };
}

describe('hebrewEngine: encodeEventNotes & decodeEventNotes', () => {
  it('round-trips customTitle, customDescription, cleanNotes, and multiple sourceGoogleEventIds even with brackets', () => {
    const encoded = encodeEventNotes(
      'הערה חופשית [[בדיקה]] עם סוגריים',
      'כותרת [מיוחדת]]',
      'תיאור ארוך [[עם]] תווים',
      ['g_id_1', 'g_id_2', 'g_id_1']
    );
    expect(encoded.length).toBeLessThanOrEqual(500);
    const decoded = decodeEventNotes(encoded);
    expect(decoded.cleanNotes).toContain('הערה חופשית');
    expect(decoded.customTitle).toBe('כותרת [מיוחדת]]');
    expect(decoded.customDescription).toBe('תיאור ארוך [[עם]] תווים');
    expect(decoded.sourceGoogleEventIds).toEqual(['g_id_1', 'g_id_2']);
  });
});

describe('hebrewEngine: Gregorian clamping & sunset conversion', () => {
  it('clamps impossible Gregorian days safely without rolling into next month', () => {
    expect(clampGregorianDay(31, 2, 2023)).toBe(28);
    expect(clampGregorianDay(31, 2, 2024)).toBe(29);
    expect(clampGregorianDay(31, 4, 2025)).toBe(30);
    const conv = convertGregorianToHebrew(2023, 2, 31, false);
    expect(conv.hebDay).toBeGreaterThan(0);
    expect(conv.hebMonth).toBe(months.ADAR_I);
  });

  it('advances Hebrew date by one day when afterSunset is true', () => {
    const before = convertGregorianToHebrew(2025, 5, 14, false);
    const after = convertGregorianToHebrew(2025, 5, 14, true);
    expect(after.hebDay).not.toBe(before.hebDay);
  });
});

describe('hebrewEngine: gender-aware greetings & duplicate detection', () => {
  it('uses feminine, masculine, and plural grammar for yahrzeit greetings', () => {
    const baseOcc = {
      occurrenceKey: 'y1',
      eventId: 'y_ev',
      targetHebYear: 5786,
      targetHebMonth: months.TEVET,
      targetHebDay: 10,
      gregorianDate: new Date(2025, 11, 30),
      gregorianIso: '2025-12-30',
      gregorianFormatted: '30/12/2025',
      hebrewDateFormatted: 'י׳ טבת תשפ״ו',
      parasha: 'ויגש',
      age: 5,
      ageHebrew: 'ה׳',
      milestone: null,
      isTimed: false,
      renderedTitle: 'יארצייט שרה לוי',
      renderedDescription: '',
      daysFromToday: 0,
    };

    const femaleOcc = {
      ...baseOcc,
      event: makeEvent({ id: 'y_ev', eventType: 'yahrzeit', gender: 'female', firstName: 'שרה', lastName: 'לוי' }),
    };
    const maleOcc = {
      ...baseOcc,
      event: makeEvent({ id: 'y_ev', eventType: 'yahrzeit', gender: 'male', firstName: 'אברהם', lastName: 'לוי' }),
    };
    const unspecOcc = {
      ...baseOcc,
      event: makeEvent({ id: 'y_ev', eventType: 'yahrzeit', gender: 'unspecified', firstName: 'משה', lastName: 'לוי' }),
    };

    expect(buildGreetingMessage(femaleOcc).body).toContain('יהי זכרה ברוך.');
    expect(buildGreetingMessage(maleOcc).body).toContain('יהי זכרו ברוך.');
    expect(buildGreetingMessage(unspecOcc).body).toContain('יהי זכרם ברוך.');
  });

  it('detects duplicate events & duplicate contacts cleanly', () => {
    const events = [
      makeEvent({ id: 'e1', firstName: 'דוד', lastName: 'כהן', eventType: 'birthday' }),
      makeEvent({ id: 'e2', firstName: ' דוד ', lastName: 'כהן', eventType: 'birthday' }),
      makeEvent({ id: 'e3', firstName: 'דוד', lastName: 'כהן', eventType: 'yahrzeit' }),
    ];
    const groups = findDuplicateEventGroups(events);
    expect(groups).toHaveLength(1);
    expect(groups[0].events.map((e) => e.id)).toEqual(['e1', 'e2']);

    const contactGroups = findDuplicateContactGroups([
      { id: 'c1', ownerId: 'u', firstName: 'יוסי', lastName: 'לוי', email: 'y@test.com', phone: '050-1234567', tags: [], notes: '' },
      { id: 'c2', ownerId: 'u', firstName: 'יוסי', lastName: 'לוי', email: 'Y@TEST.COM', phone: '0501234567', tags: [], notes: '' },
    ]);
    expect(contactGroups).toHaveLength(1);
  });
});

describe('icsGenerator & reminders', () => {
  it('supports per-type reminder override even when default preset is none, and avoids invalid -PT0M', () => {
    const list = makeList({
      yearsAhead: 1,
      reminderSettings: {
        enabled: true,
        preset: 'none',
        perTypePresets: { birthday: 'evening_before_20' },
        advanceBeforeShabbatChag: true,
        erevShabbatChagHour: 13,
      },
    });
    const ev = makeEvent({
      id: 'bday_test',
      eventType: 'birthday',
      sourceCalendar: 'hebrew',
      hebDay: 15,
      hebMonth: months.IYYAR,
      hebYear: 5760,
    });
    const occs = computeAllUpcomingOccurrences([ev], list, []);
    expect(occs.length).toBeGreaterThan(0);

    const ics = generateIcsContent(list.name, occs, list.reminderSettings);
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).not.toContain('-PT0M');
    expect(ics).not.toContain('TRIGGER:PT-');

    const zeroShift = computeReminderForDate(
      new Date(2026, 4, 14),
      {
        enabled: true,
        preset: 'same_day_midnight',
        advanceBeforeShabbatChag: false,
        erevShabbatChagHour: 13,
      },
      '00:00',
      'birthday'
    );
    expect(zeroShift?.minutesBeforeStart).toBe(0);
  });
});

describe('calendarImportParser & excelParser', () => {
  it('parses ICS events and preserves contact/time/recurrence fields on matched updates', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ext-123@example.com',
      'DTSTART;VALUE=DATE:20000514',
      'SUMMARY:יום הולדת דוד כהן',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseIcsFileContent(sampleIcs);
    expect(parsed.rawEvents).toHaveLength(1);

    const existing = makeEvent({
      id: 'existing_1',
      firstName: 'דוד',
      lastName: 'כהן',
      eventType: 'birthday',
      email: 'david@example.com',
      phone: '052-0000000',
      contactId: 'contact_9',
      startTime: '09:30',
      endTime: '10:30',
      recurrenceFrequency: 'monthly',
      monthlyCount: 6,
      enableMilestones: false,
    });

    const candidates = parseRawEventsToCandidates(parsed.rawEvents, {
      deduplicateRecurring: true,
      defaultAfterSunset: false,
      respectEveningTime: true,
      defaultAdarPreference: 'adar_b',
    });
    expect(candidates).toHaveLength(1);

    const payload = buildImportPayloadFromCandidates(candidates, [existing], true);
    expect(payload.toUpdate).toHaveLength(1);
    const updatedData = payload.toUpdate[0].data;
    expect(updatedData.email).toBe('david@example.com');
    expect(updatedData.phone).toBe('052-0000000');
    expect(updatedData.contactId).toBe('contact_9');
    expect(updatedData.startTime).toBe('09:30');
    expect(updatedData.endTime).toBe('10:30');
    expect(updatedData.recurrenceFrequency).toBe('monthly');
    expect(updatedData.monthlyCount).toBe(6);
    expect(updatedData.enableMilestones).toBe(false);
  });

  it('builds Excel preview safely with invalid Gregorian day clamped and time/recurrence mapped', () => {
    const preview = buildImportPreview(
      [
        {
          'שם מלא': 'מיכל אברהמי',
          'תאריך לועזי': '31/02/2022',
          'שעת התחלה': '10:15',
          'תדירות': 'חודשי',
        },
      ],
      {
        'שם מלא': 'fullName',
        'תאריך לועזי': 'gregFullDate',
        'שעת התחלה': 'startTime',
        'תדירות': 'recurrenceFrequency',
      },
      { eventType: 'birthday', adarPreference: 'adar_b', afterSunset: false },
      []
    );
    expect(preview).toHaveLength(1);
    expect(preview[0].valid).toBe(true);
    expect(preview[0].gregDay).toBe(28);
    expect(preview[0].warning).toBeTruthy();
    expect(preview[0].startTime).toBe('10:15');
    expect(preview[0].recurrenceFrequency).toBe('monthly');
  });
});
