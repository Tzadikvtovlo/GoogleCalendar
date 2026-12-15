import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Moon, Send, Sun, X } from 'lucide-react';
import { months } from '@hebcal/hdate';
import {
  AdarPreference,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  GENDER_LABELS,
  Gender,
  SourceCalendar,
} from '../types/calendar';
import {
  HEBREW_MONTHS,
  clampGregorianDay,
  convertGregorianToHebrew,
  daysInGregorianMonth,
  formatHebrewDate,
  parseHebrewYearFlexible,
} from '../lib/hebrewEngine';
import { useModalEscape } from '../lib/useModalEffects';
import { submitPublicEvent } from '../lib/firestoreService';

interface SubmissionModalProps {
  open: boolean;
  shareId: string;
  list: EventListDoc;
  onClose: () => void;
}

const GREG_MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
];

export const SubmissionModal: React.FC<SubmissionModalProps> = ({
  open,
  shareId,
  list,
  onClose,
}) => {
  const [submitterName, setSubmitterName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [eventType, setEventType] = useState<EventType>('birthday');
  const [gender, setGender] = useState<Gender>('unspecified');
  const [sourceCalendar, setSourceCalendar] = useState<SourceCalendar>('gregorian');
  const [gregDay, setGregDay] = useState(1);
  const [gregMonth, setGregMonth] = useState(1);
  const [gregYear, setGregYear] = useState('1995');
  const [afterSunset, setAfterSunset] = useState(false);
  const [hebDay, setHebDay] = useState(1);
  const [hebMonth, setHebMonth] = useState<number>(months.TISHREI);
  const [hebYear, setHebYear] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [submittedOk, setSubmittedOk] = useState(false);

  const parsedGregYear = useMemo(() => {
    const n = Number(gregYear.trim());
    return !isNaN(n) && n >= 1800 && n <= 2200 ? Math.floor(n) : 0;
  }, [gregYear]);

  useModalEscape(open, onClose, isSending);

  const maxGregDays = useMemo(
    () => daysInGregorianMonth(gregMonth, parsedGregYear),
    [gregMonth, parsedGregYear]
  );

  useEffect(() => {
    setGregDay((prev) => clampGregorianDay(prev, gregMonth, parsedGregYear));
  }, [gregMonth, parsedGregYear]);

  const parsedHebYear = useMemo(() => {
    return parseHebrewYearFlexible(hebYear);
  }, [hebYear]);

  const beforePreview = useMemo(
    () => convertGregorianToHebrew(parsedGregYear, gregMonth, gregDay, false),
    [parsedGregYear, gregMonth, gregDay]
  );

  const afterPreview = useMemo(
    () => convertGregorianToHebrew(parsedGregYear, gregMonth, gregDay, true),
    [parsedGregYear, gregMonth, gregDay]
  );

  const resolvedHeb = useMemo(() => {
    if (sourceCalendar === 'gregorian') {
      return afterSunset ? afterPreview : beforePreview;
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
    afterPreview,
    beforePreview,
    hebDay,
    hebMonth,
    parsedHebYear,
  ]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() && !lastName.trim()) {
      setError('יש להזין שם פרטי או שם משפחה של בעל/ת השמחה.');
      return;
    }
    setIsSending(true);
    setError('');
    try {
      const adarPref: AdarPreference = list.defaultAdarPreference || 'adar_b';
      await submitPublicEvent(shareId, {
        submitterName: submitterName.trim() || `${firstName} ${lastName}`.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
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
        adarPreference: adarPref,
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      });
      setSubmittedOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשליחת ההצעה');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose();
      }}
    >
      <div className="w-full max-w-lg surface-modal rounded-2xl overflow-hidden my-6">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            שליחת תאריך לרשימה — {list.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {submittedOk ? (
          <div className="p-8 text-center space-y-4">
            <CheckCircle2 size={38} className="mx-auto text-emerald-600 dark:text-emerald-400" />
            <div className="text-base font-bold text-purple-950 dark:text-amber-50">
              התאריך נשלח בהצלחה לאישור!
            </div>
            <p className="text-xs text-stone-600 dark:text-purple-200/75 leading-relaxed">
              פרטי האירוע נשלחו לבעל/ת הרשימה ויתווספו ללוח לאחר אישורם.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmittedOk(false);
                  setFirstName('');
                  setLastName('');
                  setNotes('');
                  setEmail('');
                  setPhone('');
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 text-purple-950 dark:text-amber-100 cursor-pointer"
              >
                שלח תאריך נוסף
              </button>
              <button
                type="button"
                onClick={onClose}
                className="royal-cta-btn px-5 py-2 text-xs font-medium rounded-lg cursor-pointer"
              >
                סגור
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                שמך (מגיש ההצעה)
              </label>
              <input
                type="text"
                maxLength={100}
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="כדי שבעל הרשימה יידע מי שלח"
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  שם פרטי (בעל האירוע)
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  שם משפחה
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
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
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  מגדר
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

            {/* Date Picker */}
            <div className="space-y-2.5">
              <div className="flex rounded-lg p-1 bg-[#f2e8d4] dark:bg-[#22123c] border border-amber-800/15 dark:border-amber-400/15">
                <button
                  type="button"
                  onClick={() => setSourceCalendar('gregorian')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    sourceCalendar === 'gregorian'
                      ? 'bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-200 shadow-xs'
                      : 'text-stone-600 dark:text-purple-200/75'
                  }`}
                >
                  תאריך לועזי (ימיר לעברי)
                </button>
                <button
                  type="button"
                  onClick={() => setSourceCalendar('hebrew')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    sourceCalendar === 'hebrew'
                      ? 'bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-200 shadow-xs'
                      : 'text-stone-600 dark:text-purple-200/75'
                  }`}
                >
                  תאריך עברי ישירות
                </button>
              </div>

              {sourceCalendar === 'gregorian' ? (
                <div className="space-y-2.5 p-3 rounded-xl surface-inset">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={gregDay}
                      onChange={(e) => setGregDay(Number(e.target.value))}
                      className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50 font-mono-num"
                    >
                      {Array.from({ length: maxGregDays }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={gregMonth}
                      onChange={(e) => setGregMonth(Number(e.target.value))}
                      className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                    >
                      {GREG_MONTHS.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1800}
                      max={2200}
                      placeholder="שנה (אופצ׳)"
                      value={gregYear}
                      onChange={(e) => setGregYear(e.target.value)}
                      className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50 font-mono-num"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAfterSunset(false)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs rounded-lg border cursor-pointer ${
                        !afterSunset
                          ? 'border-purple-900 bg-purple-950 text-amber-100 dark:border-amber-400 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                          : 'border-amber-800/20 dark:border-amber-400/20 bg-[#fffdf8] dark:bg-[#180c2c]'
                      }`}
                    >
                      <Sun size={13} />
                      <span>
                        ביום ({formatHebrewDate(beforePreview.hebDay, beforePreview.hebMonth, beforePreview.hebYear)})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAfterSunset(true)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs rounded-lg border cursor-pointer ${
                        afterSunset
                          ? 'border-purple-900 bg-purple-950 text-amber-100 dark:border-amber-400 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                          : 'border-amber-800/20 dark:border-amber-400/20 bg-[#fffdf8] dark:bg-[#180c2c]'
                      }`}
                    >
                      <Moon size={13} />
                      <span>
                        אחרי שקיעה ({formatHebrewDate(afterPreview.hebDay, afterPreview.hebMonth, afterPreview.hebYear)})
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl surface-inset">
                  <select
                    value={hebDay}
                    onChange={(e) => setHebDay(Number(e.target.value))}
                    className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {formatHebrewDate(d, months.TISHREI, 0).split(' ')[0]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={hebMonth}
                    onChange={(e) => setHebMonth(Number(e.target.value))}
                    className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                  >
                    {HEBREW_MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="שנה (5755 / תשנ״ה)"
                    value={hebYear}
                    onChange={(e) => setHebYear(e.target.value)}
                    className="px-2 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#110820] text-stone-900 dark:text-amber-50 font-mono-num"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  אימייל לברכות (אופציונלי — נשמר לבעל הרשימה בלבד)
                </label>
                <input
                  type="email"
                  dir="ltr"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  טלפון (אופציונלי — נשמר לבעל הרשימה בלבד)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                הערה (אופציונלי)
              </label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="royal-cta-btn inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Send size={13} />
                <span>{isSending ? 'שולח...' : 'שלח לאישור'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
