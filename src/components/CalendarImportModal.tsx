import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  FileUp,
  FolderPlus,
  Link2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import {
  HEBREW_MONTHS,
  convertGregorianToHebrew,
  formatHebrewDate,
} from '../lib/hebrewEngine';
import {
  ImportedEventCandidate,
  RawCalendarEvent,
  buildImportPayloadFromCandidates,
  googleRawEventsToRawCalendarEvents,
  parseIcsFileContent,
  parseRawEventsToCandidates,
} from '../lib/calendarImportParser';
import { authorizeCalendarToken, getAccessToken } from '../lib/firebase';
import {
  GoogleCalendarSummaryItem,
  fetchGoogleCalendarEventsForImport,
  fetchReadableCalendars,
} from '../lib/googleCalendarSync';

export type CalendarImportTab = 'ics' | 'google';

export interface CalendarImportExecution {
  targetMode: 'current' | 'new';
  newListName?: string;
  linkGoogleCalendar?: {
    calendarId: string;
    calendarSummary: string;
  };
  toAdd: Omit<
    HebrewEventDoc,
    'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
  >[];
  toUpdate: Array<{
    eventId: string;
    data: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    >;
  }>;
}

interface CalendarImportModalProps {
  open: boolean;
  initialTab?: CalendarImportTab;
  isSignedIn: boolean;
  activeList: EventListDoc;
  existingEvents: HebrewEventDoc[];
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onImport: (payload: CalendarImportExecution) => Promise<void>;
}

export const CalendarImportModal: React.FC<CalendarImportModalProps> = ({
  open,
  initialTab = 'ics',
  isSignedIn,
  activeList,
  existingEvents,
  onSignIn,
  onClose,
  onImport,
}) => {
  const [activeTab, setActiveTab] = useState<CalendarImportTab>(initialTab);
  const [rawEvents, setRawEvents] = useState<RawCalendarEvent[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [candidates, setCandidates] = useState<ImportedEventCandidate[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Parsing options
  const [deduplicateRecurring, setDeduplicateRecurring] = useState<boolean>(true);
  const [sunsetMode, setSunsetMode] = useState<'auto' | 'before' | 'after'>('auto');

  // Target list options
  const [targetMode, setTargetMode] = useState<'current' | 'new'>('current');
  const [newListName, setNewListName] = useState<string>('');
  const [linkToGoogleCal, setLinkToGoogleCal] = useState<boolean>(true);

  // Google Calendar states
  const [token, setToken] = useState<string | null>(getAccessToken());
  const [calendars, setCalendars] = useState<GoogleCalendarSummaryItem[]>([]);
  const [selectedCalId, setSelectedCalId] = useState<string>('');
  const [isLoadingCals, setIsLoadingCals] = useState<boolean>(false);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(false);
  const [isAuthorizing, setIsAuthorizing] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setRawEvents([]);
    setCandidates([]);
    setSourceLabel('');
    setSearchQuery('');
    setError('');
    setDeduplicateRecurring(true);
    setSunsetMode('auto');
    setTargetMode(initialTab === 'google' ? 'new' : 'current');
    setNewListName('');
    setLinkToGoogleCal(true);

    const tok = getAccessToken();
    setToken(tok);
    if (tok && initialTab === 'google') {
      void loadGoogleCalendars(tok);
    }
  }, [open, initialTab]);

  // Re-build candidates whenever rawEvents or parsing options change
  useEffect(() => {
    if (rawEvents.length === 0) {
      setCandidates([]);
      return;
    }
    const built = parseRawEventsToCandidates(rawEvents, {
      deduplicateRecurring,
      defaultAfterSunset: sunsetMode === 'after',
      respectEveningTime: sunsetMode === 'auto',
      defaultAdarPreference: activeList.defaultAdarPreference,
    });
    setCandidates(built);
  }, [rawEvents, deduplicateRecurring, sunsetMode, activeList.defaultAdarPreference]);

  const loadGoogleCalendars = async (tok: string) => {
    setIsLoadingCals(true);
    setError('');
    try {
      const cals = await fetchReadableCalendars(tok);
      setCalendars(cals);
      if (cals.length > 0) {
        const preferred =
          cals.find((c) => c.id === activeList.googleCalendarId) ||
          cals.find((c) => !c.primary && (c.accessRole === 'owner' || c.accessRole === 'writer')) ||
          cals.find((c) => c.primary) ||
          cals[0];
        setSelectedCalId(preferred.id);
      }
    } catch (e: any) {
      setError(e?.message || 'נדרש חידוש הרשאת גישה ליומן Google');
      setToken(null);
    } finally {
      setIsLoadingCals(false);
    }
  };

  const handleAuthorizeGoogle = async () => {
    setIsAuthorizing(true);
    setError('');
    try {
      if (!isSignedIn) {
        await onSignIn();
      }
      const newTok = await authorizeCalendarToken();
      setToken(newTok);
      await loadGoogleCalendars(newTok);
    } catch (e: any) {
      const rawMsg = String(e?.message || '');
      const lower = `${e?.code || ''} ${rawMsg}`.toLowerCase();
      if (
        lower.includes('access_denied') ||
        lower.includes('unverified') ||
        lower.includes('popup-closed-by-user') ||
        lower.includes('cancelled-popup-request')
      ) {
        setError(
          'אישור הגישה ל-Google Calendar לא הושלם (ייתכן שהאפליקציה ממתינה לאימות Google עבור חשבונות חיצוניים או שהחלון נסגר). תמיד ניתן לייצא קובץ .ics מהגדרות יומן גוגל ולייבא אותו בלשונית "קובץ יומן (ICS)".'
        );
      } else {
        setError(rawMsg || 'לא ניתן להתחבר ליומן Google');
      }
    } finally {
      setIsAuthorizing(false);
    }
  };

  const handleTabSwitch = (nextTab: CalendarImportTab) => {
    setActiveTab(nextTab);
    setRawEvents([]);
    setCandidates([]);
    setSourceLabel('');
    setError('');
    if (nextTab === 'google') {
      setTargetMode('new');
      const tok = getAccessToken();
      setToken(tok);
      if (tok && calendars.length === 0) {
        void loadGoogleCalendars(tok);
      }
    } else {
      setTargetMode('current');
    }
  };

  const handleIcsFileUpload = async (file: File) => {
    setError('');
    try {
      const text = await file.text();
      const parsed = parseIcsFileContent(text);
      if (parsed.rawEvents.length === 0) {
        setError('לא נמצאו אירועים תקינים (VEVENT) בקובץ ה-ICS שנבחר.');
        return;
      }
      const fallbackName = file.name.replace(/\.ics$/i, '').trim() || 'יומן מיובא';
      const suggested = parsed.calendarName.trim() || fallbackName;
      setSourceLabel(suggested);
      setNewListName(suggested);
      setRawEvents(parsed.rawEvents);
    } catch (err: any) {
      setError(err?.message || 'שגיאה בקריאת קובץ ה-ICS');
    }
  };

  const handleFetchGoogleEvents = async () => {
    if (!token || !selectedCalId) return;
    setIsLoadingEvents(true);
    setError('');
    try {
      const cal = calendars.find((c) => c.id === selectedCalId);
      const calName = cal?.summary || 'יומן Google';
      const raw = await fetchGoogleCalendarEventsForImport(token, selectedCalId);
      if (raw.length === 0) {
        setError('לא נמצאו אירועים ביומן שנבחר.');
        return;
      }
      setSourceLabel(calName);
      setNewListName(calName);
      setRawEvents(googleRawEventsToRawCalendarEvents(raw));
    } catch (e: any) {
      setError(e?.message || 'שגיאה בטעינת האירועים מיומן Google');
    } finally {
      setIsLoadingEvents(false);
    }
  };

  const selectedCalendarObj = useMemo(
    () => calendars.find((c) => c.id === selectedCalId) || null,
    [calendars, selectedCalId]
  );

  const isSelectedCalendarWritable =
    selectedCalendarObj?.accessRole === 'owner' ||
    selectedCalendarObj?.accessRole === 'writer';

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) => {
      const full = `${c.firstName} ${c.lastName} ${c.originalSummary} ${c.cleanNotes}`.toLowerCase();
      return full.includes(q);
    });
  }, [candidates, searchQuery]);

  const selectedCount = useMemo(
    () => candidates.filter((c) => c.selected).length,
    [candidates]
  );

  const updateCandidate = (
    tempId: string,
    patch: Partial<ImportedEventCandidate>
  ) => {
    setCandidates((prev) =>
      prev.map((c) => {
        if (c.tempId !== tempId) return c;
        const next = { ...c, ...patch };
        if (
          patch.afterSunset !== undefined &&
          next.gregDay > 0 &&
          next.gregMonth > 0
        ) {
          const conv = convertGregorianToHebrew(
            next.gregYear,
            next.gregMonth,
            next.gregDay,
            next.afterSunset
          );
          next.hebDay = conv.hebDay;
          next.hebMonth = conv.hebMonth;
          if (conv.hebYear > 0) next.hebYear = conv.hebYear;
        }
        return next;
      })
    );
  };

  const toggleAllVisible = (checked: boolean) => {
    const visibleSet = new Set(filteredCandidates.map((c) => c.tempId));
    setCandidates((prev) =>
      prev.map((c) => (visibleSet.has(c.tempId) ? { ...c, selected: checked } : c))
    );
  };

  const handleExecuteImport = async () => {
    if (selectedCount === 0) return;
    if (targetMode === 'new' && !newListName.trim()) {
      setError('יש להזין שם לרשימה החדשה.');
      return;
    }

    setIsImporting(true);
    setError('');
    try {
      const shouldLinkGoogle =
        activeTab === 'google' &&
        Boolean(selectedCalendarObj) &&
        isSelectedCalendarWritable &&
        linkToGoogleCal;

      const { toAdd, toUpdate } = buildImportPayloadFromCandidates(
        candidates,
        targetMode === 'new' ? [] : existingEvents,
        shouldLinkGoogle
      );

      await onImport({
        targetMode,
        newListName: targetMode === 'new' ? newListName.trim() : undefined,
        linkGoogleCalendar: shouldLinkGoogle && selectedCalendarObj
          ? {
              calendarId: selectedCalendarObj.id,
              calendarSummary: selectedCalendarObj.summary,
            }
          : undefined,
        toAdd,
        toUpdate,
      });
      onClose();
    } catch (e: any) {
      setError(e?.message || 'שגיאה בייבוא האירועים');
    } finally {
      setIsImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl my-6 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Calendar size={20} className="text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                ייבוא יומן קיים (קובץ ICS או יומן Google ישירות)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                טעינת אירועים קיימים, המרה לתאריך עברי, עריכה וסנכרון חוזר ללא כפילויות
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleTabSwitch('ics')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition-colors cursor-pointer ${
              activeTab === 'ics'
                ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileUp size={16} />
            <span>ייבוא מקובץ יומן (.ICS)</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch('google')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition-colors cursor-pointer ${
              activeTab === 'google'
                ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Calendar size={16} />
            <span>ייבוא ישיר מיומן Google ועריכתו</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {error}
            </div>
          )}

          {/* Source Picker */}
          {rawEvents.length === 0 ? (
            activeTab === 'ics' ? (
              <div className="space-y-4">
                <label className="flex flex-col items-center justify-center p-10 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-600 transition-colors cursor-pointer text-center space-y-3">
                  <Upload size={32} className="text-blue-700 dark:text-blue-400" />
                  <div className="text-base font-semibold text-slate-900 dark:text-white">
                    לחצו לבחירת קובץ יומן (ICS) מהמחשב
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg leading-relaxed">
                    מתאים לקבצי יומן שיוצאו מיומן Google, Apple Calendar, Outlook או לוח עברי. המערכת מאחדת אוטומטית אירועים שנתיים חוזרים וממירה תאריכים לעברית.
                  </p>
                  <input
                    type="file"
                    accept=".ics,text/calendar"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleIcsFileUpload(f);
                    }}
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-4">
                {!token ? (
                  <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        התחברות ליומני Google שלך
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        אפשרו גישה ליומן Google כדי לשאוב רשימת יומנים, לייבא מהם אירועים לעריכה במערכת, ולסנכרן שינויים בחזרה ישירות ליומן.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={isAuthorizing}
                        onClick={() => void handleAuthorizeGoogle()}
                        className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
                      >
                        {isAuthorizing
                          ? 'מתחבר ומבקש הרשאה...'
                          : isSignedIn
                          ? 'אשר גישה לקריאה ועריכה ב-Google Calendar'
                          : 'התחבר עם Google וטען יומנים'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTabSwitch('ics')}
                        className="px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        או ייבא קובץ ICS שיוצא מיומן Google
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-semibold text-slate-900 dark:text-white">
                        בחרו יומן Google לייבוא ועריכה
                      </label>
                      <button
                        type="button"
                        disabled={isLoadingCals}
                        onClick={() => void loadGoogleCalendars(token)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <RefreshCw size={13} className={isLoadingCals ? 'animate-spin' : ''} />
                        <span>רענן יומנים</span>
                      </button>
                    </div>

                    {isLoadingCals ? (
                      <div className="py-4 text-sm text-slate-500">טוען רשימת יומנים...</div>
                    ) : calendars.length === 0 ? (
                      <div className="py-4 text-sm text-slate-500">לא נמצאו יומנים בחשבון.</div>
                    ) : (
                      <div className="space-y-3">
                        <select
                          value={selectedCalId}
                          onChange={(e) => setSelectedCalId(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          {calendars.map((c) => {
                            const writable = c.accessRole === 'owner' || c.accessRole === 'writer';
                            return (
                              <option key={c.id} value={c.id}>
                                {c.summary}
                                {c.primary ? ' (ראשי)' : ''}
                                {writable ? ' — ניתן לעריכה ישירה' : ' — קריאה בלבד'}
                              </option>
                            );
                          })}
                        </select>

                        {!isSelectedCalendarWritable && selectedCalendarObj && (
                          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                            ליומן זה יש הרשאת קריאה בלבד. תוכלו לייבא ממנו את כל האירועים לרשימה חדשה ולסנכרן אותה ליומן חדש בבעלותכם.
                          </div>
                        )}

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={!selectedCalId || isLoadingEvents}
                            onClick={() => void handleFetchGoogleEvents()}
                            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw
                              size={15}
                              className={isLoadingEvents ? 'animate-spin' : ''}
                            />
                            <span>
                              {isLoadingEvents ? 'טוען אירועים...' : 'טען אירועים מהיומן לתצוגה מקדימה'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : (
            /* Loaded Events Editor & Confirmation */
            <div className="space-y-4">
              {/* Top Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    מקור: {sourceLabel} ({rawEvents.length} רשומות)
                  </span>

                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deduplicateRecurring}
                      onChange={(e) => setDeduplicateRecurring(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                    />
                    <span>אחד מופעים חוזרים (שנתי)</span>
                  </label>

                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <span>שקיעה:</span>
                    <select
                      value={sunsetMode}
                      onChange={(e) =>
                        setSunsetMode(e.target.value as 'auto' | 'before' | 'after')
                      }
                      className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    >
                      <option value="auto">זיהוי אוטומטי משעת האירוע</option>
                      <option value="before">הכל לפני השקיעה</option>
                      <option value="after">הכל אחרי השקיעה</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRawEvents([]);
                    setCandidates([]);
                    setSourceLabel('');
                  }}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  בחר קובץ / יומן אחר
                </button>
              </div>

              {/* Search & Selection Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => toggleAllVisible(true)}
                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    סמן הכל
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAllVisible(false)}
                    className="font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    נקה סימון
                  </button>
                  <span className="font-mono-num text-slate-600 dark:text-slate-300">
                    נבחרו {selectedCount} מתוך {candidates.length} אירועים
                  </span>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="סינון לפי שם או כותרת מקור..."
                    className="w-full pr-8 pl-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Editable Candidates Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 w-8">ייבא</th>
                      <th className="py-2.5 px-2">שם פרטי</th>
                      <th className="py-2.5 px-2">שם משפחה</th>
                      <th className="py-2.5 px-2">סוג אירוע</th>
                      <th className="py-2.5 px-2">תאריך עברי (ניתן לעריכה)</th>
                      <th className="py-2.5 px-2">אחרי שקיעה</th>
                      <th className="py-2.5 px-2">הערות / תיאור</th>
                      <th className="py-2.5 px-3">מקור ביומן</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCandidates.map((c) => (
                      <tr
                        key={c.tempId}
                        className={
                          c.selected
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-slate-50/60 dark:bg-slate-950/60 opacity-60'
                        }
                      >
                        <td className="py-2 px-3">
                          <input
                            type="checkbox"
                            checked={c.selected}
                            onChange={(e) =>
                              updateCandidate(c.tempId, { selected: e.target.checked })
                            }
                            className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={c.firstName}
                            onChange={(e) =>
                              updateCandidate(c.tempId, { firstName: e.target.value })
                            }
                            maxLength={80}
                            className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={c.lastName}
                            onChange={(e) =>
                              updateCandidate(c.tempId, { lastName: e.target.value })
                            }
                            maxLength={80}
                            className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={c.eventType}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                eventType: e.target.value as EventType,
                              })
                            }
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1">
                            <select
                              value={c.hebDay}
                              onChange={(e) =>
                                updateCandidate(c.tempId, {
                                  hebDay: Number(e.target.value),
                                  sourceCalendar: 'hebrew',
                                })
                              }
                              className="w-14 px-1 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            >
                              {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                                <option key={d} value={d}>
                                  {formatHebrewDate(d, 7, 0).split(' ')[0]}
                                </option>
                              ))}
                            </select>
                            <select
                              value={c.hebMonth}
                              onChange={(e) =>
                                updateCandidate(c.tempId, {
                                  hebMonth: Number(e.target.value),
                                  sourceCalendar: 'hebrew',
                                })
                              }
                              className="w-24 px-1 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            >
                              {HEBREW_MONTHS.map((m) => (
                                <option key={m.value} value={m.value}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={c.hebYear > 0 ? String(c.hebYear) : ''}
                              placeholder="שנה"
                              onChange={(e) => {
                                const val = Number(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                                updateCandidate(c.tempId, {
                                  hebYear: val >= 5000 && val <= 6500 ? val : 0,
                                });
                              }}
                              className="w-14 px-1.5 py-1 font-mono-num rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                              title="שנת מקור עברית בספרות (למשל 5755)"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={c.afterSunset}
                            disabled={c.sourceCalendar === 'hebrew' && c.gregDay === 0}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                afterSunset: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 dark:border-slate-600 cursor-pointer disabled:opacity-40"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={c.cleanNotes}
                            maxLength={180}
                            placeholder="הערה / תיאור..."
                            onChange={(e) =>
                              updateCandidate(c.tempId, { cleanNotes: e.target.value })
                            }
                            className="w-36 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </td>
                        <td className="py-2 px-3 max-w-[200px]">
                          <div className="truncate font-medium text-slate-700 dark:text-slate-200" title={c.originalSummary}>
                            {c.originalSummary}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {c.gregDay > 0
                              ? `${String(c.gregDay).padStart(2, '0')}/${String(
                                  c.gregMonth
                                ).padStart(2, '0')}${c.gregYear > 0 ? `/${c.gregYear}` : ''}`
                              : formatHebrewDate(c.hebDay, c.hebMonth, c.hebYear)}
                            {c.occurrenceCountMerged > 1 &&
                              ` · אוחד מ-${c.occurrenceCountMerged} מופעים`}
                            {c.hasLosslessMetadata && ' · נתוני לוח עברי מדויקים'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Destination & Google Calendar Direct Link Settings */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  יעד הייבוא
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTargetMode('new')}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                      targetMode === 'new'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <FolderPlus size={16} className="text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        צור רשימה חדשה לאירועים אלה
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        מומלץ במיוחד לניהול ועריכה ישירה של יומן גוגל מיובא
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetMode('current')}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                      targetMode === 'current'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <CheckCircle2 size={16} className="text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        הוסף לרשימה הפעילה: {activeList.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        שמות תואמים יעודכנו ללא כפילויות
                      </div>
                    </div>
                  </button>
                </div>

                {targetMode === 'new' && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      שם הרשימה החדשה
                    </label>
                    <input
                      type="text"
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      maxLength={100}
                      placeholder="שם הרשימה"
                      className="w-full sm:w-80 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                {activeTab === 'google' && isSelectedCalendarWritable && (
                  <label className="flex items-start gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkToGoogleCal}
                      onChange={(e) => setLinkToGoogleCal(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                    />
                    <span className="leading-relaxed">
                      <span className="font-semibold inline-flex items-center gap-1">
                        <Link2 size={13} className="text-blue-700 dark:text-blue-400" />
                        קשר רשימה זו לעריכה ישירה של היומן &quot;{selectedCalendarObj?.summary}&quot;:
                      </span>{' '}
                      לאחר עריכת האירועים באתר ולחיצה על &quot;סנכרן ליומן גוגל&quot;, השינויים יעדכנו ויחליפו את האירועים המקוריים ביומן Google ללא כפילויות.
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={isImporting}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ביטול
            </button>
            {candidates.length > 0 && (
              <button
                type="button"
                disabled={isImporting || selectedCount === 0}
                onClick={() => void handleExecuteImport()}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
              >
                {isImporting
                  ? 'מייבא אירועים...'
                  : `ייבא ${selectedCount} אירועים מסומנים`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
