import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Moon, Sparkles, Sun, X } from 'lucide-react';
import { isLeapYear, months } from '@hebcal/hdate';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  GENDER_LABELS,
  Gender,
  HebrewEventDoc,
  SourceCalendar,
  TEMPLATE_TOKENS,
} from '../types/calendar';
import {
  HEBREW_MONTHS,
  computeOccurrencesForEvent,
  convertGregorianToHebrew,
  decodeEventNotes,
  encodeEventNotes,
  formatHebrewDate,
  getCurrentHebrewYear,
  isRegularAdarEvent,
} from '../lib/hebrewEngine';

interface EventModalProps {
  open: boolean;
  list: EventListDoc;
  editingEvent: HebrewEventDoc | null;
  onClose: () => void;
  onSave: (
    data: Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
}

export const EventModal: React.FC<EventModalProps> = ({
  open,
  list,
  editingEvent,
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
      setNotes(decoded.cleanNotes);
      setCustomTitle(decoded.customTitle);
      setCustomDescription(decoded.customDescription);
      setSourceGoogleEventIds(decoded.sourceGoogleEventIds);
      setShowCustomWording(Boolean(decoded.customTitle || decoded.customDescription));
    } else {
      const today = new Date();
      setFirstName('');
      setLastName('');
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
      setNotes('');
      setCustomTitle('');
      setCustomDescription('');
      setSourceGoogleEventIds([]);
      setShowCustomWording(false);
    }
  }, [open, editingEvent, list.defaultAdarPreference]);

  const parsedGregYear = useMemo(() => {
    const n = Number(gregYear.trim());
    return !isNaN(n) && n >= 1800 && n <= 2200 ? Math.floor(n) : 0;
  }, [gregYear]);

  const parsedHebYear = useMemo(() => {
    const n = Number(hebYear.trim());
    return !isNaN(n) && n >= 5000 && n <= 6500 ? Math.floor(n) : 0;
  }, [hebYear]);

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

  const isRegularAdarBirthday =
    eventType === 'birthday' &&
    isRegularAdarEvent(resolvedHeb.hebMonth, resolvedHeb.hebYear);

  const isLeapYearAdar =
    (resolvedHeb.hebMonth === months.ADAR_I || resolvedHeb.hebMonth === months.ADAR_II) &&
    resolvedHeb.hebYear > 0 &&
    isLeapYear(resolvedHeb.hebYear);

  const encodedNotes = useMemo(
    () => encodeEventNotes(notes, customTitle, customDescription, sourceGoogleEventIds),
    [notes, customTitle, customDescription, sourceGoogleEventIds]
  );

  const liveRenderedPreview = useMemo(() => {
    const hasAnyName = Boolean(firstName.trim() || lastName.trim());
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
      notes: encodedNotes,
    };
    const occs = computeOccurrencesForEvent(mockEvent, {
      ...list,
      yearsAhead: 1,
    });
    return occs[0] || null;
  }, [
    list,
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
    const rawCombinedLen =
      notes.trim().length +
      (customTitle.trim() || customDescription.trim()
        ? JSON.stringify({
            ...(customTitle.trim() ? { t: customTitle.trim() } : {}),
            ...(customDescription.trim() ? { d: customDescription.trim() } : {}),
          }).length + 14
        : 0);
    if (rawCombinedLen > 500) {
      setError('השילוב של ההערות והניסוח המותאם חורג ממגבלת 500 התווים. אנא קצרו מעט.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            {editingEvent ? 'עריכת אירוע עברי' : 'הוספת אירוע עברי חדש'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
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

          {/* Names & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                שם פרטי
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="לדוגמה: יוסי"
                maxLength={80}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                שם משפחה
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="לדוגמה: כהן"
                maxLength={80}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                סוג אירוע
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as EventType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              >
                {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                מגדר (לזיהוי בר/בת מצווה וחלאקה)
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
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
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                הזנת תאריך מקור
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSourceCalendar('gregorian')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceCalendar === 'gregorian'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  לפי תאריך לועזי
                </button>
                <button
                  type="button"
                  onClick={() => setSourceCalendar('hebrew')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    sourceCalendar === 'hebrew'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  לפי תאריך עברי
                </button>
              </div>
            </div>

            {sourceCalendar === 'gregorian' ? (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      יום
                    </label>
                    <select
                      value={gregDay}
                      onChange={(e) => setGregDay(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      חודש
                    </label>
                    <select
                      value={gregMonth}
                      onChange={(e) => setGregMonth(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      שנה (אופציונלי)
                    </label>
                    <input
                      type="text"
                      value={gregYear}
                      onChange={(e) =>
                        setGregYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
                      }
                      placeholder="ללא שנה"
                      className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Sunset Suggestion Toggle */}
                <div className="pt-2 space-y-2">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    האם האירוע התרחש לפני השקיעה או אחרי צאת הכוכבים / שקיעה?
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAfterSunset(false)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                        !afterSunset
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Sun size={15} className="text-amber-500 shrink-0" />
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
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Moon size={15} className="text-blue-500 shrink-0" />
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
              <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    יום עברי
                  </label>
                  <select
                    value={hebDay}
                    onChange={(e) => setHebDay(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {formatHebrewDate(d, months.TISHREI, 0).split(' ')[0]} ({d})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    חודש עברי
                  </label>
                  <select
                    value={hebMonth}
                    onChange={(e) => setHebMonth(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {HEBREW_MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    שנה עברית (בספרות, אופציונלי)
                  </label>
                  <input
                    type="text"
                    value={hebYear}
                    onChange={(e) =>
                      setHebYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))
                    }
                    placeholder="למשל 5755"
                    className="w-full px-2.5 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Adar Preference (ONLY for birthdays occurring in regular non-leap Adar) & Milestones */}
          {(isRegularAdarBirthday || eventType === 'birthday' || isLeapYearAdar) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isRegularAdarBirthday ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    יום הולדת באדר רגיל — בחירה לשנה מעוברת
                  </label>
                  <select
                    value={adarPreference}
                    onChange={(e) => setAdarPreference(e.target.value as AdarPreference)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(ADAR_PREFERENCE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              ) : isLeapYearAdar ? (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  התאריך המקורי חל בשנה מעוברת ({resolvedHeb.hebMonth === months.ADAR_I ? "אדר א'" : "אדר ב'"}) ולכן יחגג בחודש זה בכל שנה מעוברת.
                </div>
              ) : null}

              {eventType === 'birthday' && (
                <div className="flex items-center">
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableMilestones}
                      onChange={(e) => setEnableMilestones(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                    />
                    <span>הדגש ציוני דרך (חלאקה 3, בת/בר מצווה 12/13)</span>
                  </label>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              הערות (אופציונלי — זמין גם בתבנית דרך {'{{הערות}}'})
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="הערה קצרה שתופיע בתיאור האירוע"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Per-Event Custom Wording */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCustomWording((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-right hover:bg-slate-100/70 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-blue-700 dark:text-blue-400 shrink-0" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  ניסוח מותאם אישית לאירוע זה (אופציונלי)
                </span>
                {(customTitle.trim() || customDescription.trim()) && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                    פעיל
                  </span>
                )}
              </div>
              {showCustomWording ? (
                <ChevronUp size={16} className="text-slate-400" />
              ) : (
                <ChevronDown size={16} className="text-slate-400" />
              )}
            </button>

            {showCustomWording && (
              <div className="px-4 pb-4 pt-2 space-y-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  שדות אלה דורסים את תבנית הרשימה עבור אירוע זה בלבד. השאירו ריק כדי להשתמש בתבנית הרגילה. ניתן לשלב תגיות כמו {'{{שם מלא}}'} או {'{{שנה}}'}.
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    כותרת מותאמת אישית
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onFocus={() => setActiveCustomField('title')}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="למשל: מזל טוב לסבא {{שם מלא}} ({{שנה}})"
                    maxLength={200}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    תיאור מותאם אישית
                  </label>
                  <textarea
                    rows={2}
                    value={customDescription}
                    onFocus={() => setActiveCustomField('description')}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="תיאור ספציפי שיופיע בגוף האירוע ביומן (אופציונלי)"
                    maxLength={320}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                    הוסף תגית ל{activeCustomField === 'title' ? 'כותרת' : 'תיאור'}:
                  </span>
                  {TEMPLATE_TOKENS.slice(0, 7).map((t) => (
                    <button
                      key={t.token}
                      type="button"
                      onClick={() => insertTokenToCustom(t.token)}
                      className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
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
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                תצוגה מקדימה למועד הקרוב ({liveRenderedPreview.gregorianFormatted} ·{' '}
                {liveRenderedPreview.hebrewDateFormatted})
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {liveRenderedPreview.renderedTitle}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {liveRenderedPreview.renderedDescription}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'שומר...' : editingEvent ? 'שמור שינויים' : 'הוסף אירוע'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
