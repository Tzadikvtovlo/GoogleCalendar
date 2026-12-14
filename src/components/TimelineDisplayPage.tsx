import React, { useMemo, useState } from 'react';
import { Bell, CalendarDays, Check, Clock, Copy, Download, List, Mail, MessageSquare, Phone, PlusCircle, Printer, Search } from 'lucide-react';
import {
  ContactDoc,
  DEFAULT_REMINDER_SETTINGS,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import {
  buildGreetingMessage,
  buildMonthlyDigestText,
  computeAllUpcomingOccurrences,
  formatRoundMilestoneLabel,
  formatTimeRange,
} from '../lib/hebrewEngine';
import { downloadIcsFile, generateIcsContent } from '../lib/icsGenerator';
import { HebrewMonthCalendar } from './HebrewMonthCalendar';

interface TimelineDisplayPageProps {
  list: EventListDoc;
  events: HebrewEventDoc[];
  contacts?: ContactDoc[];
  userEmail?: string;
  isSharedView?: boolean;
  onOpenSubmissionModal?: () => void;
}

const HEB_GREG_MONTHS = [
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

export const TimelineDisplayPage: React.FC<TimelineDisplayPageProps> = ({
  list,
  events,
  contacts = [],
  userEmail = '',
  isSharedView = false,
  onOpenSubmissionModal,
}) => {
  const [displayMode, setDisplayMode] = useState<'timeline' | 'calendar'>('timeline');
  const [rangeFilter, setRangeFilter] = useState<'30d' | '365d' | 'all'>('365d');
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all');
  const [search, setSearch] = useState('');
  const [copiedOccKey, setCopiedOccKey] = useState<string | null>(null);
  const [copiedDigest, setCopiedDigest] = useState(false);

  const allOccurrences = useMemo(() => {
    return computeAllUpcomingOccurrences(events, list, contacts).filter(
      (occ) => occ.daysFromToday >= 0
    );
  }, [events, list, contacts]);

  const monthlyDigest = useMemo(
    () => buildMonthlyDigestText(list.name, allOccurrences, 30),
    [list.name, allOccurrences]
  );

  const filteredOccurrences = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOccurrences.filter((occ) => {
      if (rangeFilter === '30d' && occ.daysFromToday > 30) return false;
      if (rangeFilter === '365d' && occ.daysFromToday > 365) return false;
      if (typeFilter !== 'all' && occ.event.eventType !== typeFilter) return false;
      if (!q) return true;
      return (
        occ.renderedTitle.toLowerCase().includes(q) ||
        occ.hebrewDateFormatted.toLowerCase().includes(q) ||
        occ.gregorianFormatted.includes(q)
      );
    });
  }, [allOccurrences, rangeFilter, typeFilter, search]);

  const summary = useMemo(() => {
    const next30 = allOccurrences.filter((o) => o.daysFromToday <= 30).length;
    const milestonesNextYear = allOccurrences.filter(
      (o) => o.daysFromToday <= 365 && o.milestone !== null
    ).length;
    return {
      totalEvents: events.length,
      next30,
      milestonesNextYear,
      yearsAhead: list.yearsAhead,
    };
  }, [allOccurrences, events.length, list.yearsAhead]);

  const groupedByMonth = useMemo(() => {
    const groups: Array<{ label: string; items: typeof filteredOccurrences }> = [];
    const map = new Map<string, typeof filteredOccurrences>();
    for (const occ of filteredOccurrences.slice(0, 180)) {
      const m = occ.gregorianDate.getMonth();
      const y = occ.gregorianDate.getFullYear();
      const key = `${y}-${m}`;
      const label = `${HEB_GREG_MONTHS[m]} ${y}`;
      if (!map.has(key)) {
        const arr: typeof filteredOccurrences = [];
        map.set(key, arr);
        groups.push({ label, items: arr });
      }
      map.get(key)!.push(occ);
    }
    return groups;
  }, [filteredOccurrences]);

  const handleDownloadIcs = () => {
    const ics = generateIcsContent(
      list.name,
      allOccurrences,
      list.reminderSettings || DEFAULT_REMINDER_SETTINGS
    );
    downloadIcsFile(list.name, ics);
  };

  const milestoneBadge = (occ: (typeof allOccurrences)[number]) => {
    const m = occ.milestone;
    if (m === 'chalakah') return 'חלאקה';
    if (m === 'batMitzvah') return 'בת מצווה';
    if (m === 'barMitzvah') return 'בר מצווה';
    if (m === 'yahrzeit11Months') return 'סיום י״א חודש';
    if (m === 'roundYear') return `★ ${formatRoundMilestoneLabel(occ.event.eventType, occ.age)}`;
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
              {isSharedView ? list.name : `ציר זמן ומועדים קרובים — ${list.name}`}
            </h1>
            <p className="text-sm text-stone-600 dark:text-purple-200/75 mt-1">
              {list.description || 'תצוגת לוח כרונולוגית של התאריכים העבריים הקרובים'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
            {isSharedView && list.allowSubmissions && onOpenSubmissionModal && (
              <button
                type="button"
                onClick={onOpenSubmissionModal}
                className="royal-cta-btn inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap"
              >
                <PlusCircle size={15} />
                <span>הוסף את התאריך שלך</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/35 cursor-pointer whitespace-nowrap"
            >
              <Printer size={15} />
              <span>הדפסה</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="royal-cta-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download size={15} />
              <span>הורד ICS</span>
            </button>
          </div>
        </div>

        {/* 4-column KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
          <div className="surface-inset p-3.5 rounded-xl">
            <div className="text-xs text-stone-600 dark:text-purple-200/75">אירועים ברשימה</div>
            <div className="text-xl font-bold font-mono-num text-purple-950 dark:text-amber-50 mt-0.5">
              {summary.totalEvents}
            </div>
          </div>
          <div className="surface-inset p-3.5 rounded-xl">
            <div className="text-xs text-stone-600 dark:text-purple-200/75">ב-30 הימים הקרובים</div>
            <div className="text-xl font-bold font-mono-num text-purple-900 dark:text-purple-300 mt-0.5">
              {summary.next30}
            </div>
          </div>
          <div className="surface-inset p-3.5 rounded-xl">
            <div className="text-xs text-stone-600 dark:text-purple-200/75">ציוני דרך השנה</div>
            <div className="text-xl font-bold font-mono-num text-amber-800 dark:text-amber-300 mt-0.5">
              {summary.milestonesNextYear}
            </div>
          </div>
          <div className="surface-inset p-3.5 rounded-xl">
            <div className="text-xs text-stone-600 dark:text-purple-200/75">טווח חישוב</div>
            <div className="text-xl font-bold font-mono-num text-purple-950 dark:text-amber-50 mt-0.5">
              {summary.yearsAhead} שנים
            </div>
          </div>
        </div>

        {/* View Mode & Filters */}
        <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#f1e9d8]/85 dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/15 rounded-lg">
              <button
                type="button"
                onClick={() => setDisplayMode('timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  displayMode === 'timeline'
                    ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs font-semibold'
                    : 'text-stone-700 dark:text-purple-200/80'
                }`}
              >
                <List size={14} />
                <span>ציר זמן</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  displayMode === 'calendar'
                    ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs font-semibold'
                    : 'text-stone-700 dark:text-purple-200/80'
                }`}
              >
                <CalendarDays size={14} />
                <span>לוח חודשי עברי</span>
              </button>
            </div>

            {displayMode === 'timeline' && (
            <div className="flex items-center gap-1 p-1 bg-[#f1e9d8]/85 dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/15 rounded-lg">
              {(
                [
                  { k: '30d', l: '30 יום' },
                  { k: '365d', l: 'השנה הקרובה' },
                  { k: 'all', l: `כל ${list.yearsAhead} השנים` },
                ] as const
              ).map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setRangeFilter(t.k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    rangeFilter === t.k
                      ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs font-semibold'
                      : 'text-stone-700 dark:text-purple-200/80'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>
            )}

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | EventType)}
              className="px-3 py-1.5 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-100"
            >
              <option value="all">כל הסוגים</option>
              {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {displayMode === 'timeline' && (
          <div className="relative w-full md:w-64">
            <Search
              size={15}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-purple-300/60"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="סינון לפי שם או תאריך..."
              className="w-full pr-9 pl-3 py-1.5 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>
          )}
        </div>

        {/* Monthly 30-day Digest Strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl surface-inset text-xs">
          <div className="text-purple-950 dark:text-amber-100">
            <strong className="font-semibold">סיכום 30 הימים הקרובים:</strong>{' '}
            {summary.next30 === 0
              ? 'אין אירועים מתוכננים בחודש הקרוב'
              : summary.next30 + ' מועדים קרובים — מוכנים להעתקה או שליחה במייל'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(monthlyDigest.body);
                setCopiedDigest(true);
                setTimeout(() => setCopiedDigest(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
            >
              {copiedDigest ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              <span>{copiedDigest ? 'הסיכום הועתק' : 'העתק סיכום חודשי'}</span>
            </button>
            <a
              href={'mailto:' + encodeURIComponent(userEmail) + '?subject=' + encodeURIComponent(monthlyDigest.subject) + '&body=' + encodeURIComponent(monthlyDigest.body)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
            >
              <Mail size={13} />
              <span>שלח סיכום במייל</span>
            </a>
          </div>
        </div>
      </div>

      {displayMode === 'calendar' ? (
        <HebrewMonthCalendar
          list={list}
          events={events}
          contacts={contacts}
          typeFilter={typeFilter}
          isSharedView={isSharedView}
        />
      ) : groupedByMonth.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-stone-600 dark:text-purple-200/75">
          אין אירועים בטווח הזמן או בסינון שנבחרו.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByMonth.map((group) => (
            <section
              key={group.label}
              className="surface-card rounded-2xl overflow-hidden"
            >
              <div className="px-5 py-3 bg-[#f6efe1]/90 dark:bg-[#1a0d30]/90 border-b border-amber-800/20 dark:border-amber-400/20 flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-purple-950 dark:text-amber-200">
                  {group.label}
                </h2>
                <span className="text-xs font-mono-num text-stone-600 dark:text-purple-200/75">
                  {group.items.length} מועדים
                </span>
              </div>

              <div className="divide-y divide-amber-800/12 dark:divide-amber-400/12">
                {group.items.map((occ) => {
                  const mLabel = milestoneBadge(occ);
                  const greeting = buildGreetingMessage(occ);
                  const isCopied = copiedOccKey === occ.occurrenceKey;
                  const cleanPhone = occ.resolvedPhone ? occ.resolvedPhone.replace(/[^\d+]/g, '') : '';
                  return (
                    <div
                      key={occ.occurrenceKey}
                      className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        occ.milestone === 'roundYear'
                          ? 'bg-amber-50/55 dark:bg-amber-950/20'
                          : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-purple-200/75">
                          <span className="font-mono-num font-semibold text-purple-950 dark:text-amber-50">
                            {occ.gregorianFormatted}
                          </span>
                          {occ.isTimed && occ.startTime && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/50 text-purple-900 dark:text-amber-200 font-mono-num font-semibold">
                              <Clock size={11} />
                              {formatTimeRange(occ.startTime, occ.endTime)}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-purple-900 dark:text-amber-300">
                            {occ.hebrewDateFormatted}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>פרשת {occ.parasha}</span>
                          {mLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-800 dark:text-amber-300">
                                {mLabel}
                              </span>
                            </>
                          )}
                          {occ.isShabbatOrChag && occ.holyDayLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100/90 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-medium">
                              {occ.holyDayLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-base font-semibold text-purple-950 dark:text-amber-50">
                          {occ.renderedTitle}
                        </div>
                        {occ.renderedDescription && (
                          <div className="text-xs text-stone-600 dark:text-purple-200/75">
                            {occ.renderedDescription}
                          </div>
                        )}
                        {occ.reminderInfo?.shiftedForShabbatChag && (
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-purple-800 dark:text-amber-300 pt-0.5">
                            <Bell size={12} className="shrink-0" />
                            <span>תזכורת מוקדמת לערב שבת/חג: {occ.reminderInfo.reminderDateLabel}</span>
                          </div>
                        )}
                        <div className="no-print flex flex-wrap items-center gap-1.5 pt-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(greeting.body);
                              setCopiedOccKey(occ.occurrenceKey);
                              setTimeout(() => setCopiedOccKey((prev) => (prev === occ.occurrenceKey ? null : prev)), 2000);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
                          >
                            {isCopied ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                            <span>{isCopied ? 'הברכה הועתקה' : 'העתק ברכה'}</span>
                          </button>
                          {!isSharedView && occ.resolvedEmail && (
                            <a
                              href={'mailto:' + occ.resolvedEmail + '?subject=' + encodeURIComponent(greeting.subject) + '&body=' + encodeURIComponent(greeting.body)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                            >
                              <Mail size={11} />
                              <span>מייל</span>
                            </a>
                          )}
                          {!isSharedView && cleanPhone && (
                            <>
                              <a
                                href={'tel:' + cleanPhone}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                              >
                                <Phone size={11} />
                                <span>התקשר</span>
                              </a>
                              <a
                                href={'sms:' + cleanPhone + '?body=' + encodeURIComponent(greeting.body)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                              >
                                <MessageSquare size={11} />
                                <span>SMS</span>
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-left shrink-0 font-mono-num">
                        <div
                          className={`text-sm font-semibold ${
                            occ.daysFromToday === 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : occ.daysFromToday <= 14
                              ? 'text-purple-900 dark:text-amber-300'
                              : 'text-stone-700 dark:text-purple-100/80'
                          }`}
                        >
                          {occ.daysFromToday === 0
                            ? 'היום'
                            : occ.daysFromToday === 1
                            ? 'מחר'
                            : `בעוד ${occ.daysFromToday} ימים`}
                        </div>
                        {occ.milestone === 'yahrzeit11Months' ? (
                          <div className="text-xs font-sans text-amber-800 dark:text-amber-300 mt-0.5">
                            סיום י״א חודש
                          </div>
                        ) : occ.monthlyTotal ? (
                          <div className="text-xs text-stone-500 dark:text-purple-200/65 mt-0.5">
                            חודש {occ.monthlyIndex}/{occ.monthlyTotal}
                          </div>
                        ) : occ.age !== null ? (
                          <div className="text-xs text-stone-500 dark:text-purple-200/65 mt-0.5">
                            גיל/שנה {occ.age} ({occ.ageHebrew})
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
