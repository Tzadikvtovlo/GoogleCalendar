import React, { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import {
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import { computeAllUpcomingOccurrences } from '../lib/hebrewEngine';
import { downloadIcsFile, generateIcsContent } from '../lib/icsGenerator';

interface TimelineDisplayPageProps {
  list: EventListDoc;
  events: HebrewEventDoc[];
  isSharedView?: boolean;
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
  isSharedView = false,
}) => {
  const [rangeFilter, setRangeFilter] = useState<'30d' | '365d' | 'all'>('365d');
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all');
  const [search, setSearch] = useState('');

  const allOccurrences = useMemo(() => {
    return computeAllUpcomingOccurrences(events, list).filter(
      (occ) => occ.daysFromToday >= 0
    );
  }, [events, list]);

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
    const ics = generateIcsContent(list.name, allOccurrences, true);
    downloadIcsFile(list.name, ics);
  };

  const milestoneBadge = (m: (typeof allOccurrences)[number]['milestone']) => {
    if (m === 'chalakah') return 'חלאקה';
    if (m === 'batMitzvah') return 'בת מצווה';
    if (m === 'barMitzvah') return 'בר מצווה';
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
              {isSharedView ? list.name : `ציר זמן ומועדים קרובים — ${list.name}`}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {list.description || 'תצוגת לוח כרונולוגית של התאריכים העבריים הקרובים'}
            </p>
          </div>

          <div className="no-print flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Printer size={15} />
              <span>הדפסה</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer whitespace-nowrap"
            >
              <Download size={15} />
              <span>הורד ICS</span>
            </button>
          </div>
        </div>

        {/* 4-column KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
            <div className="text-xs text-slate-500 dark:text-slate-400">אירועים ברשימה</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-0.5">
              {summary.totalEvents}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
            <div className="text-xs text-slate-500 dark:text-slate-400">ב-30 הימים הקרובים</div>
            <div className="text-xl font-bold font-mono-num text-blue-700 dark:text-blue-400 mt-0.5">
              {summary.next30}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
            <div className="text-xs text-slate-500 dark:text-slate-400">ציוני דרך השנה</div>
            <div className="text-xl font-bold font-mono-num text-amber-700 dark:text-amber-400 mt-0.5">
              {summary.milestonesNextYear}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950">
            <div className="text-xs text-slate-500 dark:text-slate-400">טווח חישוב</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-0.5">
              {summary.yearsAhead} שנים
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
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
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | EventType)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <option value="all">כל הסוגים</option>
              {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full md:w-64">
            <Search
              size={15}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="סינון לפי שם או תאריך..."
              className="w-full pr-9 pl-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Grouped Timeline */}
      {groupedByMonth.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          אין אירועים בטווח הזמן או בסינון שנבחרו.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByMonth.map((group) => (
            <section
              key={group.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {group.label}
                </h2>
                <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                  {group.items.length} מועדים
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.items.map((occ) => {
                  const mLabel = milestoneBadge(occ.milestone);
                  return (
                    <div
                      key={occ.occurrenceKey}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {occ.gregorianFormatted}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-blue-700 dark:text-blue-400">
                            {occ.hebrewDateFormatted}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>פרשת {occ.parasha}</span>
                          {mLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {mLabel}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-base font-semibold text-slate-900 dark:text-white">
                          {occ.renderedTitle}
                        </div>
                        {occ.renderedDescription && (
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {occ.renderedDescription}
                          </div>
                        )}
                      </div>

                      <div className="text-left shrink-0 font-mono-num">
                        <div
                          className={`text-sm font-semibold ${
                            occ.daysFromToday === 0
                              ? 'text-green-700 dark:text-green-400'
                              : occ.daysFromToday <= 14
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {occ.daysFromToday === 0
                            ? 'היום'
                            : occ.daysFromToday === 1
                            ? 'מחר'
                            : `בעוד ${occ.daysFromToday} ימים`}
                        </div>
                        {occ.age !== null && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            גיל/שנה {occ.age} ({occ.ageHebrew})
                          </div>
                        )}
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
