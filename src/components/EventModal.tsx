import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Mail, Moon, Phone, Repeat, Sparkles, Sun, Users, X } from 'lucide-react';
import { isLeapYear, months } from '@hebcal/hdate';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  ContactDoc,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  GENDER_LABELS,
  Gender,
  HebrewEventDoc,
  RecurrenceFrequency,
  SourceCalendar,
  TEMPLATE_TOKENS,
} from '../types/calendar';
import {
  HEBREW_MONTHS,
  compute11MonthYahrzeitDate,
  computeOccurrencesForEvent,
  clampGregorianDay,
  convertGregorianToHebrew,
  daysInGregorianMonth,
  decodeEventNotes,
  encodeEventNotes,
  formatGregorianDate,
  formatHebrewDate,
  formatRoundMilestoneLabel,
  formatTimeRange,
  getCurrentHebrewYear,
  isRegularAdarEvent,
  isValidTimeHHMM,
} from '../lib/hebrewEngine';
import { HDate } from '@hebcal/hdate';
import { useModalEscape } from '../lib/useModalEffects';

interface EventModalProps {
  open: boolean;
  list: EventListDoc;
  editingEvent: HebrewEventDoc | null;
  contacts?: ContactDoc[];
  prefillContact?: ContactDoc | null;
  onSaveContact?: (input: {
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    notes?: string;
    tags?: string[];
  }) => Promise<string | void>;
  onClose: () => void;
  onSave: (
    data: Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
}

export const EventModal: React.FC<EventModalProps> = ({
  open,
  list,
  editingEvent,
  contacts = [],
  prefillContact = null,
  onSaveContact,
  onClose,
  onSave,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [eventType, setEventType] = useState<EventType>('birthday');
  const [gender, setGender] = useState<Gender>('unspecified');
  const [sourceCalendar, setSourceCalendar] = useState<SourceCalendar>('gregorian');

  const [gregDay, setGregDay] = useState<number>(1);
  const [gregMonth, setGregMonth] = useState<number>(1);
  const [gregYear, setGregYear] = useState<string>('2000');
  const [afterSunset, setAfterSunset] = useState<boolean>(false);

  const [hebDay, setHebDay] = useState<number>(1);
  const [hebMonth, setHebMonth] = useState<number>(months.TISHREI);
  const [hebYear, setHebYear] = useState<string>('');

  const [adarPreference, setAdarPreference] = useState<AdarPreference>(
    list.defaultAdarPreference
  );
  const [enableMilestones, setEnableMilestones] = useState<boolean>(true);
  const [isTimed, setIsTimed] = useState<boolean>(false);
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('10:00');
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency>('yearly');
  const [monthlyCount, setMonthlyCount] = useState<number>(12);
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [contactId, setContactId] = useState<string>('');
  const [saveToContacts, setSaveToContacts] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');
  const [sourceGoogleEventIds, setSourceGoogleEventIds] = useState<string[]>([]);
  const [showCustomWording, setShowCustomWording] = useState<boolean>(false);
  const [activeCustomField, setActiveCustomField] = useState<'title' | 'description'>('title');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingEvent) {
      const decoded = decodeEventNotes(editingEvent.notes);
      setFirstName(editingEvent.firstName);
      setLastName(editingEvent.lastName);
      setEventType(editingEvent.eventType);
      setGender(editingEvent.gender);
      setSourceCalendar(editingEvent.sourceCalendar);
      setGregDay(editingEvent.gregDay || 1);
      setGregMonth(editingEvent.gregMonth || 1);
      setGregYear(editingEvent.gregYear > 0 ? String(editingEvent.gregYear) : '');
      setAfterSunset(editingEvent.afterSunset);
      setHebDay(editingEvent.hebDay || 1);
      setHebMonth(editingEvent.hebMonth || months.TISHREI);
      setHebYear(editingEvent.hebYear > 0 ? String(editingEvent.hebYear) : '');
      setAdarPreference(editingEvent.adarPreference || list.defaultAdarPreference);
      setEnableMilestones(editingEvent.enableMilestones);
      const hasTime = isValidTimeHHMM(editingEvent.startTime);
      setIsTimed(hasTime);
      setStartTime(hasTime ? editingEvent.startTime!.trim() : '09:00');
      setEndTime(
        hasTime && isValidTimeHHMM(editingEvent.endTime)
          ? editingEvent.endTime!.trim()
          : '10:00'
      );
      setRecurrenceFrequency(
        editingEvent.recurrenceFrequency === 'monthly' ? 'monthly' : 'yearly'
      );
      setMonthlyCount(
        editingEvent.monthlyCount && editingEvent.monthlyCount > 0
          ? editingEvent.monthlyCount
          : 12
      );
      setEmail(editingEvent.email || '');
      setPhone(editingEvent.phone || '');
      setContactId(editingEvent.contactId || '');
      setSaveToContacts(false);
      setNotes(decoded.cleanNotes);
      setCustomTitle(decoded.customTitle);
      setCustomDescription(decoded.customDescription);
      setSourceGoogleEventIds(decoded.sourceGoogleEventIds);
      setShowCustomWording(Boolean(decoded.customTitle || decoded.customDescription));
    } else {
      const today = new Date();
      setFirstName(prefillContact?.firstName || '');
      setLastName(prefillContact?.lastName || '');
      setEmail(prefillContact?.email || '');
      setPhone(prefillContact?.phone || '');
      setContactId(prefillContact?.id || '');
      setSaveToContacts(false);
      setEventType('birthday');
      setGender('unspecified');
      setSourceCalendar('gregorian');
      setGregDay(today.getDate());
      setGregMonth(today.getMonth() + 1);
      setGregYear(String(today.getFullYear()));
      setAfterSunset(false);
      setHebDay(1);
      setHebMonth(months.TISHREI);
      setHebYear(String(getCurrentHebrewYear()));
      setAdarPreference(list.defaultAdarPreference);
      setEnableMilestones(true);
      setIsTimed(false);
      setStartTime('09:00');
      setEndTime('10:00');
      setRecurrenceFrequency('yearly');
      setMonthlyCount(12);
      setNotes('');
      setCustomTitle('');
      setCustomDescription('');
      setSourceGoogleEventIds([]);
      setShowCustomWording(false);
    }
  }, [open, editingEvent, prefillContact, list.defaultAdarPreference]);

  const parsedGregYear = useMemo(() => {
    const n = Number(gregYear.trim());
    return !isNaN(n) && n >= 1800 && n <= 2200 ? Math.floor(n) : 0;
  }, [gregYear]);

  const parsedHebYear = useMemo(() => {
    const n = Number(hebYear.trim());
    return !isNaN(n) && n >= 5000 && n <= 6500 ? Math.floor(n) : 0;
  }, [hebYear]);

  useModalEscape(open, onClose, isSaving);

  const maxGregDays = useMemo(
    () => daysInGregorianMonth(gregMonth, parsedGregYear),
    [gregMonth, parsedGregYear]
  );

  useEffect(() => {
    setGregDay((prev) => clampGregorianDay(prev, gregMonth, parsedGregYear));
  }, [gregMonth, parsedGregYear]);

  const beforeSunsetPreview = useMemo(() => {
    return convertGregorianToHebrew(parsedGregYear, gregMonth, gregDay, false);
  }, [parsedGregYear, gregMonth, gregDay]);

  const afterSunsetPreview = useMemo(() => {
    return convertGregorianToHebrew(parsedGregYear, gregMonth, gregDay, true);
  }, [parsedGregYear, gregMonth, gregDay]);

  const resolvedHeb = useMemo(() => {
    if (sourceCalendar === 'gregorian') {
      return afterSunset ? afterSunsetPreview : beforeSunsetPreview;
    }
    return {
      hebDay,
      hebMonth,
      hebYear: parsedHebYear,
      hasYear: parsedHebYear > 0,
    };
  }, [
    sourceCalendar,
    afterSunset,
    afterSunsetPreview,
    beforeSunsetPreview,
    hebDay,
    hebMonth,
    parsedHebYear,
  ]);

  const isRegularAdarBirthday = isRegularAdarEvent(resolvedHeb.hebMonth, resolvedHeb.hebYear);

  const isLeapYearAdar =
    (resolvedHeb.hebMonth === months.ADAR_I || resolvedHeb.hebMonth === months.ADAR_II) &&
    resolvedHeb.hebYear > 0 &&
    isLeapYear(resolvedHeb.hebYear);

  const encodedNotes = useMemo(
    () => encodeEventNotes(notes, customTitle, customDescription, sourceGoogleEventIds),
    [notes, customTitle, customDescription, sourceGoogleEventIds]
  );

  const yahrzeit11Preview = useMemo(() => {
    if (
      eventType !== 'yahrzeit' ||
      !resolvedHeb.hasYear ||
      resolvedHeb.hebYear <= 0 ||
      recurrenceFrequency === 'monthly' ||
      list.milestones?.yahrzeit11Months === false
    ) {
      return null;
    }
    const m11 = compute11MonthYahrzeitDate(
      resolvedHeb.hebDay,
      resolvedHeb.hebMonth,
      resolvedHeb.hebYear,
      list.milestones?.yahrzeit11MonthTiming || 'exact'
    );
    if (!m11) return null;
    const greg11 = new HDate(m11.day, m11.month, m11.year).greg();
    greg11.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (greg11.getTime() < today.getTime()) return null;
    return {
      hebrewFormatted: formatHebrewDate(m11.day, m11.month, m11.year),
      gregFormatted: formatGregorianDate(greg11),
    };
  }, [eventType, resolvedHeb, recurrenceFrequency, list.milestones]);

  const liveRenderedPreview = useMemo(() => {
    const hasAnyName = Boolean(firstName.trim() || lastName.trim());
    const cleanStart = isTimed && isValidTimeHHMM(startTime) ? startTime.trim() : '';
    const cleanEnd = cleanStart && isValidTimeHHMM(endTime) ? endTime.trim() : '';
    const mockEvent: HebrewEventDoc = {
      id: 'preview',
      listId: list.id,
      ownerId: '',
      firstName: hasAnyName ? firstName.trim() : 'יוסי',
      lastName: hasAnyName ? lastName.trim() : 'כהן',
      eventType,
      gender,
      sourceCalendar,
      gregYear: sourceCalendar === 'gregorian' ? parsedGregYear : 0,
      gregMonth: sourceCalendar === 'gregorian' ? gregMonth : 0,
      gregDay: sourceCalendar === 'gregorian' ? gregDay : 0,
      afterSunset,
      hebDay: resolvedHeb.hebDay,
      hebMonth: resolvedHeb.hebMonth,
      hebYear: resolvedHeb.hebYear,
      adarPreference,
      enableMilestones,
      startTime: cleanStart,
      endTime: cleanEnd,
      recurrenceFrequency,
      monthlyCount: recurrenceFrequency === 'monthly' ? monthlyCount : undefined,
      email: email.trim(),
      phone: phone.trim(),
      contactId: contactId || '',
      notes: encodedNotes,
    };
    const occs = computeOccurrencesForEvent(
      mockEvent,
      {
        ...list,
        yearsAhead: 2,
      },
      undefined,
      contacts
    );
    return occs.find((o) => o.daysFromToday >= 0) || occs[0] || null;
  }, [
    list,
    contacts,
    firstName,
    lastName,
    eventType,
    gender,
    sourceCalendar,
    parsedGregYear,
    gregMonth,
    gregDay,
    afterSunset,
    resolvedHeb,
    adarPreference,
    enableMilestones,
    isTimed,
    startTime,
    endTime,
    recurrenceFrequency,
    monthlyCount,
    email,
    phone,
    contactId,
    encodedNotes,
  ]);

  if (!open) return null;

  const insertTokenToCustom = (token: string) => {
    if (activeCustomField === 'title') {
      setCustomTitle((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
    } else {
      setCustomDescription((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() && !lastName.trim()) {
      setError('יש להזין לפחות שם פרטי או שם משפחה.');
      return;
    }
    if (encodedNotes.length > 500) {
      setError('השילוב של ההערות והניסוח המותאם חורג ממגבלת 500 התווים. אנא קצרו מעט.');
      return;
    }

    if (isTimed && !isValidTimeHHMM(startTime)) {
      setError('יש להזין שעת התחלה תקינה (לדוגמה 09:00).');
      return;
    }

    const cleanStart = isTimed && isValidTimeHHMM(startTime) ? startTime.trim() : '';
    const cleanEnd = cleanStart && isValidTimeHHMM(endTime) ? endTime.trim() : '';
    if (cleanStart && cleanEnd && cleanEnd <= cleanStart) {
      setError('שעת הסיום חייבת להיות מאוחרת משעת ההתחלה.');
      return;
    }
    const safeMonthlyCount = Math.max(1, Math.min(120, Math.floor(Number(monthlyCount) || 12)));

    setIsSaving(true);
    setError('');
    try {
      let resolvedContactId = contactId || '';
      if (
        saveToContacts &&
        onSaveContact &&
        !resolvedContactId &&
        (email.trim() || phone.trim() || firstName.trim() || lastName.trim())
      ) {
        const createdId = await onSaveContact({
          firstName: firstName.trim().slice(0, 80),
          lastName: lastName.trim().slice(0, 80),
          email: email.trim().slice(0, 160),
          phone: phone.trim().slice(0, 40),
        });
        if (typeof createdId === 'string' && createdId) {
          resolvedContactId = createdId;
        }
      }
      await onSave({
        firstName: firstName.trim().slice(0, 80),
        lastName: lastName.trim().slice(0, 80),
        eventType,
        gender,
        sourceCalendar,
        gregYear: sourceCalendar === 'gregorian' ? parsedGregYear : 0,
        gregMonth: sourceCalendar === 'gregorian' ? gregMonth : 0,
        gregDay: sourceCalendar === 'gregorian' ? gregDay : 0,
        afterSunset: sourceCalendar === 'gregorian' ? afterSunset : false,
        hebDay: resolvedHeb.hebDay,
        hebMonth: resolvedHeb.hebMonth,
        hebYear: resolvedHeb.hebYear,
        adarPreference: isRegularAdarBirthday
          ? adarPreference
          : list.defaultAdarPreference,
        enableMilestones: eventType === 'birthday' ? enableMilestones : false,
        startTime: cleanStart,
        endTime: cleanEnd,
        recurrenceFrequency,
        monthlyCount: recurrenceFrequency === 'monthly' ? safeMonthlyCount : undefined,
        email: email.trim().slice(0, 160),
        phone: phone.trim().slice(0, 40),
        contactId: resolvedContactId,
        notes: encodedNotes,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'שגיאה בשמירת האירוע');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-2xl surface-modal rounded-2xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            {editingEvent ? 'עריכת אירוע עברי' : 'הוספת אירוע עברי חדש'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Optional Linked Contact */}
          {contacts.length > 0 && (
            <div className="p-3 rounded-xl surface-inset space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-purple-950 dark:text-amber-100">
                <Users size={13} className="text-purple-900 dark:text-amber-300" />
                <span>קישור לאיש קשר (אופציונלי — ממלא שם, אימייל וטלפון לתבניות {'{{כתובת מייל}}'})</span>
              </label>
              <select
                value={contactId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setContactId(chosenId);
                  if (chosenId) {
                    const c = contacts.find((item) => item.id === chosenId);
                    if (c) {
                      if (!firstName.trim() && !lastName.trim()) {
                        setFirstName(c.firstName);
                        setLastName(c.lastName);
                      }
                      if (!email.trim() && c.email) setEmail(c.email);
                      if (!phone.trim() && c.phone) setPhone(c.phone);
                    }
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              >
                <option value="">— ללא קישור לאיש קשר —</option>
                {contacts.map((c) => {
                  const label = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.email || c.phone;
                  const meta = [c.email, c.phone].filter(Boolean).join(' · ');
                  return (
                    <option key={c.id} value={c.id}>
                      {label + (meta ? ' (' + meta + ')' : '')}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Names & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                שם פרטי
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="לדוגמה: יוסי"
                maxLength={80}
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                שם משפחה
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="לדוגמה: כהן"
                maxLength={80}
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                סוג אירוע
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as EventType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              >
                {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                מגדר (לזיהוי בר/בת מצווה וחלאקה)
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              >
                {Object.entries(GENDER_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Calendar Source Toggle */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-700 dark:text-purple-200">
                הזנת תאריך מקור
              </span>
              <div className="flex items-center gap-1 p-1 bg-[#f1e9d8] dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/20 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSourceCalendar('gregorian')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceCalendar === 'gregorian'
                      ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs'
                      : 'text-stone-700 dark:text-purple-200/80'
                  }`}
                >
                  לפי תאריך לועזי
                </button>
                <button
                  type="button"
                  onClick={() => setSourceCalendar('hebrew')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceCalendar === 'hebrew'
                      ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs'
                      : 'text-stone-700 dark:text-purple-200/80'
                  }`}
                >
                  לפי תאריך עברי
                </button>
              </div>
            </div>

            {sourceCalendar === 'gregorian' ? (
              <div className="space-y-3 p-4 rounded-xl surface-inset">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                      יום
                    </label>
                    <select
                      value={gregDay}
                      onChange={(e) => setGregDay(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    >
                      {Array.from({ length: maxGregDays }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                      חודש
                    </label>
                    <select
                      value={gregMonth}
                      onChange={(e) => setGregMonth(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                      שנה (אופציונלי)
                    </label>
                    <input
                      type="text"
                      value={gregYear}
                      onChange={(e) =>
                        setGregYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
                      }
                      placeholder="ללא שנה"
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    />
                  </div>
                </div>

                {/* Sunset Suggestion Toggle */}
                <div className="pt-2 space-y-2">
                  <div className="text-xs font-medium text-stone-700 dark:text-purple-200">
                    האם האירוע התרחש לפני השקיעה או אחרי צאת הכוכבים / שקיעה?
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAfterSunset(false)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                        !afterSunset
                          ? 'border-purple-900 bg-[#fcf3de] dark:border-amber-400 dark:bg-[#2a154a] text-purple-950 dark:text-amber-50'
                          : 'border-amber-800/20 dark:border-amber-400/15 bg-[#fffdf8] dark:bg-[#150a26] text-stone-600 dark:text-purple-200/75'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Sun size={15} className="text-amber-600 shrink-0" />
                        <span className="text-xs font-medium">לפני השקיעה (ביום)</span>
                      </div>
                      <span className="text-xs font-semibold">
                        {formatHebrewDate(
                          beforeSunsetPreview.hebDay,
                          beforeSunsetPreview.hebMonth,
                          beforeSunsetPreview.hebYear
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAfterSunset(true)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                        afterSunset
                          ? 'border-purple-900 bg-[#fcf3de] dark:border-amber-400 dark:bg-[#2a154a] text-purple-950 dark:text-amber-50'
                          : 'border-amber-800/20 dark:border-amber-400/15 bg-[#fffdf8] dark:bg-[#150a26] text-stone-600 dark:text-purple-200/75'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Moon size={15} className="text-purple-800 dark:text-amber-300 shrink-0" />
                        <span className="text-xs font-medium">אחרי השקיעה (בערב)</span>
                      </div>
                      <span className="text-xs font-semibold">
                        {formatHebrewDate(
                          afterSunsetPreview.hebDay,
                          afterSunsetPreview.hebMonth,
                          afterSunsetPreview.hebYear
                        )}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl surface-inset">
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                    יום עברי
                  </label>
                  <select
                    value={hebDay}
                    onChange={(e) => setHebDay(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {formatHebrewDate(d, months.TISHREI, 0).split(' ')[0]} ({d})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                    חודש עברי
                  </label>
                  <select
                    value={hebMonth}
                    onChange={(e) => setHebMonth(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  >
                    {HEBREW_MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                    שנה עברית (בספרות, אופציונלי)
                  </label>
                  <input
                    type="text"
                    value={hebYear}
                    onChange={(e) =>
                      setHebYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
                    }
                    placeholder="למשל 5755"
                    className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Timed Event & Recurrence Frequency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Timed Event Toggle & Inputs */}
            <div className="p-3.5 rounded-xl surface-inset space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-purple-200">
                  <Clock size={14} className="text-purple-900 dark:text-amber-300" />
                  <span>שעה באירוע</span>
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-[#f1e9d8] dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/20 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setIsTimed(false)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      !isTimed
                        ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                        : 'text-stone-700 dark:text-purple-200/80'
                    }`}
                  >
                    כל היום
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTimed(true)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      isTimed
                        ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                        : 'text-stone-700 dark:text-purple-200/80'
                    }`}
                  >
                    שעה מוגדרת
                  </button>
                </div>
              </div>

              {isTimed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                      שעת התחלה
                    </label>
                    <input
                      type="time"
                      dir="ltr"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required={isTimed}
                      className="w-full px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-purple-200/75 mb-1">
                      שעת סיום (אופציונלי)
                    </label>
                    <input
                      type="time"
                      dir="ltr"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Recurrence Frequency */}
            <div className="p-3.5 rounded-xl surface-inset space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-purple-200">
                  <Repeat size={14} className="text-purple-900 dark:text-amber-300" />
                  <span>חזרה לפי</span>
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-[#f1e9d8] dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/20 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRecurrenceFrequency('yearly')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      recurrenceFrequency === 'yearly'
                        ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                        : 'text-stone-700 dark:text-purple-200/80'
                    }`}
                  >
                    שנתי
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecurrenceFrequency('monthly')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      recurrenceFrequency === 'monthly'
                        ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                        : 'text-stone-700 dark:text-purple-200/80'
                    }`}
                  >
                    חודשי (עברי)
                  </button>
                </div>
              </div>

              {recurrenceFrequency === 'monthly' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-stone-600 dark:text-purple-200/75">
                      מספר חודשים קדימה (1–120):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={monthlyCount}
                      onChange={(e) =>
                        setMonthlyCount(Math.max(1, Math.min(120, Number(e.target.value) || 1)))
                      }
                      className="w-20 px-2 py-1 text-sm font-mono-num text-center rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[3, 6, 11, 12, 24, 36].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setMonthlyCount(preset)}
                        className={`px-2 py-0.5 text-[11px] font-mono-num rounded-md border transition-colors cursor-pointer ${
                          monthlyCount === preset
                            ? 'border-purple-900 bg-purple-950 text-amber-100 dark:border-amber-400 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                            : 'border-amber-800/20 dark:border-amber-400/20 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-700 dark:text-purple-200/80'
                        }`}
                      >
                        {preset} חוד׳
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {yahrzeit11Preview && (
            <div className="p-3.5 rounded-xl bg-amber-50/85 dark:bg-purple-950/60 border border-amber-700/30 dark:border-amber-400/30 text-xs text-purple-950 dark:text-amber-100 leading-relaxed">
              <strong className="font-semibold">ציון דרך אוטומטי — סיום י״א חודש:</strong>{' '}
              כיון שטרם חלפו 11 חודשים עבריים מתאריך הפטירה, יתווסף אוטומטית מועד לסיום אמירת קדיש בתאריך{' '}
              <span className="font-semibold">{yahrzeit11Preview.hebrewFormatted}</span>{' '}
              <span className="font-mono-num">({yahrzeit11Preview.gregFormatted})</span>. ניתן לכבות זאת בהגדרות הרשימה.
            </div>
          )}

          {/* Adar Preference (ONLY for birthdays occurring in regular non-leap Adar) & Milestones */}
          {recurrenceFrequency !== 'monthly' && (isRegularAdarBirthday || eventType === 'birthday' || isLeapYearAdar) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isRegularAdarBirthday ? (
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                    יום הולדת באדר רגיל — בחירה לשנה מעוברת
                  </label>
                  <select
                    value={adarPreference}
                    onChange={(e) => setAdarPreference(e.target.value as AdarPreference)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-700/40 dark:border-amber-400/35 bg-[#fcf4df] dark:bg-[#24133e] text-purple-950 dark:text-amber-100"
                  >
                    {Object.entries(ADAR_PREFERENCE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              ) : isLeapYearAdar ? (
                <div className="p-3 rounded-lg surface-inset text-xs text-stone-600 dark:text-purple-200/80">
                  התאריך המקורי חל בשנה מעוברת ({resolvedHeb.hebMonth === months.ADAR_I ? "אדר א'" : "אדר ב'"}) ולכן יחגג בחודש זה בכל שנה מעוברת.
                </div>
              ) : null}

              {eventType === 'birthday' && (
                <div className="flex items-center">
                  <label className="flex items-center gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableMilestones}
                      onChange={(e) => setEnableMilestones(e.target.checked)}
                      className="rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                    />
                    <span>הדגש ציוני דרך (חלאקה 3, בת/בר מצווה 12/13, שנים עגולות)</span>
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="p-3.5 rounded-xl surface-inset space-y-3">
            <div className="text-xs font-medium text-purple-950 dark:text-amber-100">
              פרטי קשר לברכה ולתבניות (אופציונלי — זמין כ־{'{{כתובת מייל}}'} ו־{'{{טלפון}}'})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                  <Mail size={12} />
                  <span>אימייל לברכות</span>
                </label>
                <input
                  type="email"
                  dir="ltr"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    contactId
                      ? contacts.find((c) => c.id === contactId)?.email || 'name@example.com'
                      : 'name@example.com'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                  <Phone size={12} />
                  <span>טלפון / נייד</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={
                    contactId
                      ? contacts.find((c) => c.id === contactId)?.phone || '050-0000000'
                      : '050-0000000'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50 font-mono-num"
                />
              </div>
            </div>
            {!contactId && onSaveContact && (
              <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-purple-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToContacts}
                  onChange={(e) => setSaveToContacts(e.target.checked)}
                  className="rounded border-amber-800/40 dark:border-amber-400/40"
                />
                <span>שמור פרטים אלו גם בספר אנשי הקשר שלי</span>
              </label>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
              הערות (אופציונלי — זמין גם בתבנית דרך {'{{הערות}}'})
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="הערה קצרה שתופיע בתיאור האירוע"
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>

          {/* Per-Event Custom Wording */}
          <div className="rounded-xl surface-inset overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCustomWording((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-right hover:bg-amber-50/70 dark:hover:bg-purple-900/30 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-purple-900 dark:text-amber-300 shrink-0" />
                <span className="text-xs font-semibold text-purple-950 dark:text-amber-100">
                  ניסוח מותאם אישית לאירוע זה (אופציונלי)
                </span>
                {(customTitle.trim() || customDescription.trim()) && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950">
                    פעיל
                  </span>
                )}
              </div>
              {showCustomWording ? (
                <ChevronUp size={16} className="text-stone-400" />
              ) : (
                <ChevronDown size={16} className="text-stone-400" />
              )}
            </button>

            {showCustomWording && (
              <div className="px-4 pb-4 pt-2 space-y-3 border-t border-amber-800/15 dark:border-amber-400/15">
                <p className="text-[11px] text-stone-600 dark:text-purple-200/75">
                  שדות אלה דורסים את תבנית הרשימה עבור אירוע זה בלבד. השאירו ריק כדי להשתמש בתבנית הרגילה. ניתן לשלב תגיות כמו {'{{שם מלא}}'} או {'{{שנה}}'}.
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                    כותרת מותאמת אישית
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onFocus={() => setActiveCustomField('title')}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="למשל: מזל טוב לסבא {{שם מלא}} ({{שנה}})"
                    maxLength={200}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                    תיאור מותאם אישית
                  </label>
                  <textarea
                    rows={2}
                    value={customDescription}
                    onFocus={() => setActiveCustomField('description')}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="תיאור ספציפי שיופיע בגוף האירוע ביומן (אופציונלי)"
                    maxLength={320}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-stone-600 dark:text-purple-200/75 ml-1">
                    הוסף תגית ל{activeCustomField === 'title' ? 'כותרת' : 'תיאור'}:
                  </span>
                  {TEMPLATE_TOKENS.map((t) => (
                    <button
                      key={t.token}
                      type="button"
                      onClick={() => insertTokenToCustom(t.token)}
                      className="px-2 py-1 text-[11px] font-medium rounded-md border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-purple-950 dark:text-amber-100 hover:border-purple-800 dark:hover:border-amber-300 cursor-pointer"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Rendered Preview */}
          {liveRenderedPreview && (
            <div className="p-4 rounded-xl surface-inset space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                <span>
                  תצוגה מקדימה למועד הקרוב ({liveRenderedPreview.gregorianFormatted} ·{' '}
                  {liveRenderedPreview.hebrewDateFormatted}
                  {liveRenderedPreview.isTimed && liveRenderedPreview.startTime
                    ? ` · ${formatTimeRange(liveRenderedPreview.startTime, liveRenderedPreview.endTime)}`
                    : ''}
                  )
                </span>
                {liveRenderedPreview.milestone === 'roundYear' && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold">
                    ★ {formatRoundMilestoneLabel(eventType, liveRenderedPreview.age)}
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold text-purple-950 dark:text-amber-50">
                {liveRenderedPreview.renderedTitle}
              </div>
              <div className="text-xs text-stone-600 dark:text-purple-100/80">
                {liveRenderedPreview.renderedDescription}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-100 hover:bg-[#e5dac2] dark:hover:bg-[#311b52] cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="royal-cta-btn px-5 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'שומר...' : editingEvent ? 'שמור שינויים' : 'הוסף אירוע'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
