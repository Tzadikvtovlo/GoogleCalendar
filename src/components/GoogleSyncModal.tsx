import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Download, RefreshCw, X } from 'lucide-react';
import { ContactDoc, DEFAULT_REMINDER_SETTINGS, EventListDoc, HebrewEventDoc, REMINDER_PRESET_LABELS } from '../types/calendar';
import { computeAllUpcomingOccurrences, computeListSyncSignature, toIsoDateString } from '../lib/hebrewEngine';
import { useModalEscape } from '../lib/useModalEffects';
import { authorizeCalendarToken, getAccessToken } from '../lib/firebase';
import { downloadIcsFile, generateIcsContent } from '../lib/icsGenerator';
import {
  CalendarSyncPlan,
  GoogleCalendarSummaryItem,
  createDedicatedCalendar,
  executeCalendarSync,
  fetchWritableCalendars,
  planCalendarSync,
} from '../lib/googleCalendarSync';

interface GoogleSyncModalProps {
  open: boolean;
  list: EventListDoc;
  events: HebrewEventDoc[];
  contacts?: ContactDoc[];
  onClose: () => void;
  onSyncComplete: (
    calendarId: string,
    calendarSummary: string,
    syncedIso: string,
    syncedHash?: string
  ) => Promise<void>;
  onOpenReminderSettings?: () => void;
}

export const GoogleSyncModal: React.FC<GoogleSyncModalProps> = ({
  open,
  list,
  events,
  contacts,
  onClose,
  onSyncComplete,
  onOpenReminderSettings,
}) => {
  const [token, setToken] = useState<string | null>(getAccessToken());
  const [calendars, setCalendars] = useState<GoogleCalendarSummaryItem[]>([]);
  const [selectedCalId, setSelectedCalId] = useState<string>(
    list.googleCalendarId || '__create_new__'
  );
  const [newCalName, setNewCalName] = useState<string>(`לוח עברי — ${list.name}`);
  const [isLoadingCalendars, setIsLoadingCalendars] = useState(false);
  const [isPlanning, setIsPlanning] = useState(false);
  const [plan, setPlan] = useState<CalendarSyncPlan | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, label: '' });
  const [result, setResult] = useState<{
    created: number;
    updated: number;
    deleted: number;
    errors: string[];
  } | null>(null);
  const [error, setError] = useState('');

  const occurrences = useMemo(() => {
    return computeAllUpcomingOccurrences(events, list, contacts).filter(
      (occ) => occ.daysFromToday >= 0
    );
  }, [events, list, contacts]);

  useEffect(() => {
    if (!open) return;
    setPlan(null);
    setResult(null);
    setError('');
    setNewCalName(`לוח עברי — ${list.name}`);
    const currentTok = getAccessToken();
    setToken(currentTok);
    if (currentTok) {
      void loadCalendars(currentTok);
    }
  }, [open, list.id, list.name]);

  const loadCalendars = async (tok: string) => {
    setIsLoadingCalendars(true);
    setError('');
    try {
      const cals = await fetchWritableCalendars(tok);
      setCalendars(cals);
      if (list.googleCalendarId && cals.some((c) => c.id === list.googleCalendarId)) {
        setSelectedCalId(list.googleCalendarId);
      } else {
        setSelectedCalId('__create_new__');
      }
    } catch (e: any) {
      setError(e?.message || 'נדרש חידוש הרשאת גישה ליומן גוגל');
      setToken(null);
    } finally {
      setIsLoadingCalendars(false);
    }
  };

  const handleDownloadIcsFallback = () => {
    const content = generateIcsContent(list.name, occurrences, list.reminderSettings || DEFAULT_REMINDER_SETTINGS);
    downloadIcsFile(list.name, content);
  };

  const handleAuthorize = async () => {
    setError('');
    try {
      const newTok = await authorizeCalendarToken();
      setToken(newTok);
      await loadCalendars(newTok);
    } catch (e: any) {
      const rawMsg = String(e?.message || '');
      const code = String(e?.code || '');
      const lower = `${code} ${rawMsg}`.toLowerCase();
      if (
        lower.includes('access_denied') ||
        lower.includes('unverified') ||
        lower.includes('popup-closed-by-user') ||
        lower.includes('cancelled-popup-request')
      ) {
        setError(
          'אישור הגישה הישירה ליומן Google לא הושלם (ייתכן שהאפליקציה עדיין ממתינה לאימות Google עבור חשבונות חיצוניים או שהאישור בוטל). אפשר לייבא את כל האירועים מיד ובקלות דרך קובץ ICS למטה — ללא צורך באישור OAuth.'
        );
      } else if (lower.includes('popup-blocked')) {
        setError(
          'הדפדפן חסם את החלון הקופץ של Google. אפשרו חלונות קופצים ונסו שוב, או הורידו קובץ ICS לייבוא מיידי.'
        );
      } else {
        setError(
          rawMsg ||
            'לא ניתן היה לקבל הרשאה ישירה ליומן גוגל. ניתן להוריד קובץ ICS ולייבא אותו מיד ליומן Google.'
        );
      }
    }
  };

  const handlePreparePlan = async () => {
    if (!token) return;
    setIsPlanning(true);
    setError('');
    try {
      let targetCalId = selectedCalId;
      let targetSummary = '';

      if (selectedCalId === '__create_new__') {
        const created = await createDedicatedCalendar(
          token,
          newCalName.trim() || `לוח עברי — ${list.name}`,
          list.description
        );
        targetCalId = created.id;
        targetSummary = created.summary;
        setCalendars((prev) => [...prev, created]);
        setSelectedCalId(created.id);
      } else {
        targetSummary =
          calendars.find((c) => c.id === selectedCalId)?.summary || selectedCalId;
      }

      const computedPlan = await planCalendarSync(
        token,
        targetCalId,
        targetSummary,
        list,
        occurrences
      );
      setPlan(computedPlan);
    } catch (e: any) {
      setError(e?.message || 'שגיאה בחישוב תוכנית הסנכרון');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleConfirmAndExecute = async () => {
    if (!token || !plan) return;
    setIsSyncing(true);
    setError('');
    try {
      const res = await executeCalendarSync(
        token,
        list.id,
        plan,
        (done, total, label) => {
          setProgress({ done, total, label });
        },
        list.reminderSettings || DEFAULT_REMINDER_SETTINGS
      );
      setResult(res);
      const nowIso = toIsoDateString();
      const syncedHash = computeListSyncSignature(list, events, contacts);
      await onSyncComplete(plan.calendarId, plan.calendarSummary, nowIso, syncedHash);
    } catch (e: any) {
      setError(e?.message || 'שגיאה בביצוע הסנכרון ליומן גוגל');
    } finally {
      setIsSyncing(false);
    }
  };

  useModalEscape(open, onClose, isSyncing || isPlanning || isLoadingCalendars);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSyncing) onClose();
      }}
    >
      <div className="w-full max-w-lg surface-modal rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar size={20} className="text-purple-900 dark:text-amber-300" />
            <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
              סנכרון ישיר ליומן Google
            </h2>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 space-y-3 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            <div>{error}</div>
            {!token && (
              <button
                type="button"
                onClick={handleDownloadIcsFallback}
                disabled={occurrences.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg bg-[#fffdf8] dark:bg-[#1a0e30] border border-red-300 dark:border-red-800 text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>הורד קובץ ICS לייבוא מיידי ליומן Google</span>
              </button>
            )}
          </div>
        )}

        {!token ? (
          <div className="space-y-4 p-4 rounded-xl surface-inset">
            <p className="text-sm text-stone-700 dark:text-purple-100/80 leading-relaxed">
              כדי לקרוא את רשימת היומנים שלך ולעדכן אירועים ישירות ביומן גוגל, נדרש אישור גישה פעיל לחשבון Google שלך.
            </p>
            <button
              type="button"
              onClick={() => void handleAuthorize()}
              className="royal-cta-btn w-full py-2.5 px-4 text-sm font-medium rounded-lg cursor-pointer"
            >
              אשר גישה ל-Google Calendar
            </button>
            <div className="pt-2 border-t border-amber-800/15 dark:border-amber-400/15 space-y-2">
              <button
                type="button"
                onClick={handleDownloadIcsFallback}
                disabled={occurrences.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/35 cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>הורד קובץ ICS לייבוא מיידי ליומן Google</span>
              </button>
              <p className="text-[11px] text-stone-500 dark:text-purple-200/70 text-center">
                ביומן Google: הגדרות ← ייבוא וייצוא ← בחירת קובץ ה-ICS (עובד לכולם ללא צורך באישור OAuth).
              </p>
            </div>
          </div>
        ) : result ? (
          <div className="space-y-4">
            <div className="p-5 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2 text-center">
              <CheckCircle2
                size={28}
                className="text-emerald-700 dark:text-emerald-400 mx-auto"
              />
              <h3 className="text-base font-bold text-purple-950 dark:text-amber-50">
                הסנכרון ליומן גוגל הושלם
              </h3>
              <div className="text-xs text-stone-700 dark:text-purple-100/80 font-mono-num">
                נוספו {result.created} · עודכנו {result.updated} · הוסרו {result.deleted}
              </div>
            </div>

            {result.errors.length > 0 && (
              <div className="text-xs text-red-600 dark:text-red-400 max-h-28 overflow-y-auto surface-inset p-3 rounded-lg">
                {result.errors.map((er, i) => (
                  <div key={i}>{er}</div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="royal-cta-btn w-full py-2.5 text-sm font-medium rounded-lg cursor-pointer"
            >
              סיום
            </button>
          </div>
        ) : !plan ? (
          <div className="space-y-4">
            <div className="text-sm text-stone-700 dark:text-purple-100/80">
              רשימת <strong className="font-semibold text-purple-950 dark:text-amber-200">{list.name}</strong> כוללת{' '}
              <span className="font-mono-num font-semibold">{occurrences.length}</span>{' '}
              מועדים עתידיים על פני {list.yearsAhead} שנים קדימה.
            </div>

            <div className="p-3 rounded-xl surface-inset text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-stone-700 dark:text-purple-100/85">
                {(() => {
                  const r = list.reminderSettings || DEFAULT_REMINDER_SETTINGS;
                  if (!r.enabled) return 'תזכורות: כבויות';
                  const hasPerType = Object.values(r.perTypePresets || {}).some(
                    (p) => Boolean(p) && p !== 'none'
                  );
                  if (r.preset === 'none') {
                    return hasPerType ? 'תזכורת פעילה לפי סוג אירוע' : 'תזכורות: כבויות';
                  }
                  const adv = r.advanceBeforeShabbatChag
                    ? ` · הקדמה לערב שבת/חג (${String(r.erevShabbatChagHour).padStart(2, '0')}:00)`
                    : '';
                  return `תזכורת פעילה: ${REMINDER_PRESET_LABELS[r.preset]}${adv}`;
                })()}
              </span>
              {onOpenReminderSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenReminderSettings();
                  }}
                  className="text-purple-900 dark:text-amber-300 font-semibold underline cursor-pointer"
                >
                  שינוי הגדרות תזכורת
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                בחר יומן יעד ב-Google Calendar
              </label>
              {isLoadingCalendars ? (
                <div className="text-xs text-stone-500 py-2">טוען יומנים...</div>
              ) : (
                <select
                  value={selectedCalId}
                  onChange={(e) => setSelectedCalId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                >
                  <option value="__create_new__">
                    + צור יומן משני ייעודי חדש (מומלץ)
                  </option>
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.summary} {c.primary ? '(ראשי)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedCalId === '__create_new__' && (
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                  שם היומן החדש שייווצר בגוגל
                </label>
                <input
                  type="text"
                  value={newCalName}
                  onChange={(e) => setNewCalName(e.target.value)}
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-100 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={isPlanning || isLoadingCalendars || occurrences.length === 0}
                onClick={() => void handlePreparePlan()}
                className="royal-cta-btn inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={15} className={isPlanning ? 'animate-spin' : ''} />
                <span>{isPlanning ? 'בודק שינויים...' : 'בדוק שינויים לפני סנכרון'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl surface-inset space-y-2">
              <div className="text-sm font-semibold text-purple-950 dark:text-amber-50">
                אישור שינויים ביומן: {plan.calendarSummary}
              </div>
              <p className="text-xs text-stone-600 dark:text-purple-200/75">
                הפעולות הבאות יבוצעו כעת בחשבון Google Calendar שלך:
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs font-mono-num">
                <div className="p-2.5 rounded-lg bg-[#fffdf8] dark:bg-[#180c2c] border border-amber-800/20 dark:border-amber-400/20">
                  אירועים חדשים שייווצרו: <strong>{plan.toCreate.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-[#fffdf8] dark:bg-[#180c2c] border border-amber-800/20 dark:border-amber-400/20">
                  אירועים קיימים שיעודכנו: <strong>{plan.toUpdate.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-[#fffdf8] dark:bg-[#180c2c] border border-amber-800/20 dark:border-amber-400/20">
                  אירועים ישנים שיימחקו: <strong>{plan.toDelete.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-[#fffdf8] dark:bg-[#180c2c] border border-amber-800/20 dark:border-amber-400/20">
                  ללא שינוי: <strong>{plan.unchangedCount}</strong>
                </div>
              </div>
              {plan.toDelete.length > 0 && (
                <div className="pt-2 border-t border-amber-800/15 dark:border-amber-400/15 text-[11px] text-stone-600 dark:text-purple-200/75 space-y-0.5">
                  <div className="font-medium text-purple-950 dark:text-amber-200">
                    פירוט אירועים שיוחלפו או יוסרו:
                  </div>
                  {plan.toDelete.slice(0, 4).map((d) => (
                    <div key={d.googleEventId} className="truncate">
                      • {d.summary} ({d.startDate})
                    </div>
                  ))}
                  {plan.toDelete.length > 4 && (
                    <div>ועוד {plan.toDelete.length - 4} נוספים...</div>
                  )}
                </div>
              )}
            </div>

            {isSyncing && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-stone-600 dark:text-purple-200 font-mono-num">
                  <span className="truncate max-w-[260px]">{progress.label}</span>
                  <span>
                    {progress.done}/{progress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#efe7d6] dark:bg-[#24133e] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-amber-500 to-purple-800 transition-all"
                    style={{
                      width: `${
                        progress.total > 0
                          ? Math.round((progress.done / progress.total) * 100)
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => setPlan(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-100 cursor-pointer"
              >
                חזרה
              </button>
              <button
                type="button"
                disabled={
                  isSyncing ||
                  (plan.toCreate.length === 0 &&
                    plan.toUpdate.length === 0 &&
                    plan.toDelete.length === 0)
                }
                onClick={() => void handleConfirmAndExecute()}
                className="royal-cta-btn px-5 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isSyncing
                  ? 'מסנכרן...'
                  : plan.toCreate.length + plan.toUpdate.length + plan.toDelete.length === 0
                  ? 'היומן כבר מעודכן'
                  : 'אשר ובצע סנכרון'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
