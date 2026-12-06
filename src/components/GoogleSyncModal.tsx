import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Download, RefreshCw, X } from 'lucide-react';
import { EventListDoc, HebrewEventDoc } from '../types/calendar';
import { computeAllUpcomingOccurrences } from '../lib/hebrewEngine';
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
  onClose: () => void;
  onSyncComplete: (
    calendarId: string,
    calendarSummary: string,
    syncedIso: string
  ) => Promise<void>;
}

export const GoogleSyncModal: React.FC<GoogleSyncModalProps> = ({
  open,
  list,
  events,
  onClose,
  onSyncComplete,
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
    return computeAllUpcomingOccurrences(events, list).filter(
      (occ) => occ.daysFromToday >= 0
    );
  }, [events, list]);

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
    const content = generateIcsContent(list.name, occurrences, true);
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
      const res = await executeCalendarSync(token, list.id, plan, (done, total, label) => {
        setProgress({ done, total, label });
      });
      setResult(res);
      const nowIso = new Date().toISOString().slice(0, 10);
      await onSyncComplete(plan.calendarId, plan.calendarSummary, nowIso);
    } catch (e: any) {
      setError(e?.message || 'שגיאה בביצוע הסנכרון ליומן גוגל');
    } finally {
      setIsSyncing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar size={20} className="text-blue-700 dark:text-blue-400" />
            <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
              סנכרון ישיר ליומן Google
            </h2>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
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
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>הורד קובץ ICS לייבוא מיידי ליומן Google</span>
              </button>
            )}
          </div>
        )}

        {!token ? (
          <div className="space-y-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              כדי לקרוא את רשימת היומנים שלך ולעדכן אירועים ישירות ביומן גוגל, נדרש אישור גישה פעיל לחשבון Google שלך.
            </p>
            <button
              type="button"
              onClick={() => void handleAuthorize()}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
            >
              אשר גישה ל-Google Calendar
            </button>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={handleDownloadIcsFallback}
                disabled={occurrences.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>הורד קובץ ICS לייבוא מיידי ליומן Google</span>
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                ביומן Google: הגדרות ← ייבוא וייצוא ← בחירת קובץ ה-ICS (עובד לכולם ללא צורך באישור OAuth).
              </p>
            </div>
          </div>
        ) : result ? (
          <div className="space-y-4">
            <div className="p-5 rounded-xl bg-green-50/70 dark:bg-green-950/30 border border-green-200 dark:border-green-900 space-y-2 text-center">
              <CheckCircle2
                size={28}
                className="text-green-700 dark:text-green-400 mx-auto"
              />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                הסנכרון ליומן גוגל הושלם
              </h3>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                נוספו {result.created} · עודכנו {result.updated} · הוסרו {result.deleted}
              </div>
            </div>

            {result.errors.length > 0 && (
              <div className="text-xs text-red-600 dark:text-red-400 max-h-28 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-3 rounded-lg">
                {result.errors.map((er, i) => (
                  <div key={i}>{er}</div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
            >
              סיום
            </button>
          </div>
        ) : !plan ? (
          <div className="space-y-4">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              רשימת <strong className="font-semibold">{list.name}</strong> כוללת{' '}
              <span className="font-mono-num font-semibold">{occurrences.length}</span>{' '}
              מועדים עתידיים על פני {list.yearsAhead} שנים קדימה.
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                בחר יומן יעד ב-Google Calendar
              </label>
              {isLoadingCalendars ? (
                <div className="text-xs text-slate-500 py-2">טוען יומנים...</div>
              ) : (
                <select
                  value={selectedCalId}
                  onChange={(e) => setSelectedCalId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  שם היומן החדש שייווצר בגוגל
                </label>
                <input
                  type="text"
                  value={newCalName}
                  onChange={(e) => setNewCalName(e.target.value)}
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={isPlanning || isLoadingCalendars || occurrences.length === 0}
                onClick={() => void handlePreparePlan()}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={15} className={isPlanning ? 'animate-spin' : ''} />
                <span>{isPlanning ? 'בודק שינויים...' : 'בדוק שינויים לפני סנכרון'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                אישור שינויים ביומן: {plan.calendarSummary}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                הפעולות הבאות יבוצעו כעת בחשבון Google Calendar שלך:
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs font-mono-num">
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  אירועים חדשים שייווצרו: <strong>{plan.toCreate.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  אירועים קיימים שיעודכנו: <strong>{plan.toUpdate.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  אירועים ישנים שיימחקו: <strong>{plan.toDelete.length}</strong>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  ללא שינוי: <strong>{plan.unchangedCount}</strong>
                </div>
              </div>
              {plan.toDelete.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div className="font-medium text-slate-700 dark:text-slate-300">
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
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                  <span className="truncate max-w-[260px]">{progress.label}</span>
                  <span>
                    {progress.done}/{progress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-700 transition-all"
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
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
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
                className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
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
