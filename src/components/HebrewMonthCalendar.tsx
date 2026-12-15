import React, { useEffect, useMemo, useState } from 'react';
import { HDate, gematriya, isLeapYear, months } from '@hebcal/hdate';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  LayoutGrid,
  List,
  Mail,
  MessageSquare,
  Phone,
} from 'lucide-react';
import {
  ComputedOccurrence,
  ContactDoc,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import {
  HEBREW_MONTHS,
  buildGreetingMessage,
  computeOccurrencesForEvent,
  formatRoundMilestoneLabel,
  formatTimeRange,
  getHebrewMonthCalendarData,
} from '../lib/hebrewEngine';

interface HebrewMonthCalendarProps {
  list: EventListDoc;
  events: HebrewEventDoc[];
  contacts?: ContactDoc[];
  typeFilter?: 'all' | EventType;
  isSharedView?: boolean;
}

const WEEKDAY_HEADERS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

const EVENT_TYPE_CHIP_STYLES: Record<EventType, string> = {
  birthday:
    'bg-purple-100/90 dark:bg-purple-900/60 text-purple-950 dark:text-purple-100 border-purple-300/70 dark:border-purple-500/40',
  anniversary:
    'bg-rose-100/90 dark:bg-rose-950/60 text-rose-950 dark:text-rose-100 border-rose-300/70 dark:border-rose-500/40',
  yahrzeit:
    'bg-stone-200/90 dark:bg-stone-800/80 text-stone-900 dark:text-stone-100 border-stone-400/60 dark:border-stone-600/50',
  unspecified:
    'bg-indigo-100/90 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-100 border-indigo-300/70 dark:border-indigo-500/40',
};

export const HebrewMonthCalendar: React.FC<HebrewMonthCalendarProps> = ({
  list,
  events,
  contacts = [],
  typeFilter = 'all',
  isSharedView = false,
}) => {
  const initialHd = useMemo(() => new HDate(new Date()), []);
  const [selectedYear, setSelectedYear] = useState<number>(initialHd.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(initialHd.getMonth());
  const [selectedOcc, setSelectedOcc] = useState<ComputedOccurrence | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'agenda'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'agenda' : 'grid'
  );

  useEffect(() => {
    if (!isLeapYear(selectedYear) && selectedMonth === months.ADAR_II) {
      setSelectedMonth(months.ADAR_I);
      setSelectedOcc(null);
    }
  }, [selectedYear, selectedMonth]);

  const calendarData = useMemo(
    () => getHebrewMonthCalendarData(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const monthOccurrencesByDay = useMemo(() => {
    const map = new Map<number, ComputedOccurrence[]>();
    const startLookupYear = selectedYear - 1;
    for (const ev of events) {
      if (typeFilter !== 'all' && ev.eventType !== typeFilter) continue;
      const occs = computeOccurrencesForEvent(
        ev,
        {
          ...list,
          yearsAhead: Math.max(3, list.yearsAhead || 10),
        },
        ev.recurrenceFrequency === 'monthly' && ev.hebYear > 0 ? undefined : startLookupYear,
        contacts
      );
      for (const occ of occs) {
        if (
          occ.targetHebYear === calendarData.hebYear &&
          occ.targetHebMonth === calendarData.hebMonth
        ) {
          const arr = map.get(occ.targetHebDay) || [];
          arr.push(occ);
          map.set(occ.targetHebDay, arr);
        }
      }
    }
    return map;
  }, [events, list, contacts, typeFilter, selectedYear, calendarData.hebYear, calendarData.hebMonth]);

  const totalInMonth = useMemo(() => {
    let total = 0;
    for (const arr of monthOccurrencesByDay.values()) total += arr.length;
    return total;
  }, [monthOccurrencesByDay]);

  const yearOptions = useMemo(() => {
    const base = initialHd.getFullYear();
    const maxOffset = Math.max(10, list.yearsAhead || 10);
    const arr: number[] = [];
    for (let y = base - 1; y <= base + maxOffset; y++) {
      arr.push(y);
    }
    return arr;
  }, [initialHd, list.yearsAhead]);

  const availableMonths = useMemo(() => {
    const leap = isLeapYear(selectedYear);
    return HEBREW_MONTHS.filter((m) => leap || !m.leapOnly).map((m) => ({
      ...m,
      label: m.value === months.ADAR_I && !leap ? 'אדר' : m.label,
    }));
  }, [selectedYear]);

  const handleJumpToday = () => {
    const nowHd = new HDate(new Date());
    setSelectedYear(nowHd.getFullYear());
    setSelectedMonth(nowHd.getMonth());
    setSelectedOcc(null);
  };

  const milestoneBadge = (occ: ComputedOccurrence) => {
    const m = occ.milestone;
    if (m === 'chalakah') return 'חלאקה';
    if (m === 'batMitzvah') return 'בת מצווה';
    if (m === 'barMitzvah') return 'בר מצווה';
    if (m === 'yahrzeit11Months') return 'סיום י״א חודש';
    if (m === 'roundYear') return `★ ${formatRoundMilestoneLabel(occ.event.eventType, occ.age)}`;
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-2xl overflow-hidden">
        {/* Calendar Toolbar */}
        <div className="px-5 py-4 border-b border-amber-800/15 dark:border-amber-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarIcon size={18} className="text-purple-900 dark:text-amber-300 shrink-0" />
            <div>
              <h2 className="text-lg font-bold font-display text-purple-950 dark:text-amber-100">
                {calendarData.monthTitle}
              </h2>
              <p className="text-xs text-stone-600 dark:text-purple-200/70">
                {totalInMonth === 0
                  ? 'אין אירועים מהרשימה בחודש זה'
                  : `${totalInMonth} אירועים מהרשימה בחודש ${calendarData.monthName}`}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedMonth(calendarData.prevMonth.month);
                setSelectedYear(calendarData.prevMonth.year);
                setSelectedOcc(null);
              }}
              title="חודש קודם"
              className="p-2 rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>

            <select
              aria-label="בחר חודש עברי"
              value={calendarData.hebMonth}
              onChange={(e) => {
                setSelectedMonth(Number(e.target.value));
                setSelectedOcc(null);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100"
            >
              {availableMonths.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="בחר שנה עברית"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setSelectedOcc(null);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {gematriya(y)} ({y})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSelectedMonth(calendarData.nextMonth.month);
                setSelectedYear(calendarData.nextMonth.year);
                setSelectedOcc(null);
              }}
              title="חודש הבא"
              className="p-2 rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>

            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#1d1033] text-purple-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
            >
              החודש הנוכחי
            </button>

            <div
              className="inline-flex items-center p-0.5 rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#f4ebda] dark:bg-[#160b29]"
              role="group"
              aria-label="אופן תצוגת החודש"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'royal-cta-btn shadow-xs'
                    : 'text-stone-700 dark:text-purple-200/80'
                }`}
              >
                <LayoutGrid size={13} />
                <span>לוח חודשי</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  viewMode === 'agenda'
                    ? 'royal-cta-btn shadow-xs'
                    : 'text-stone-700 dark:text-purple-200/80'
                }`}
              >
                <List size={13} />
                <span>רשימת החודש</span>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'agenda' ? (
          <div className="divide-y divide-amber-800/12 dark:divide-amber-400/12">
            {calendarData.cells.every(
              (c) => (monthOccurrencesByDay.get(c.hebDay) || []).length === 0 && !c.isChag && !c.isRoshChodesh && !c.parasha
            ) ? (
              <div className="p-8 text-center text-sm text-stone-500 dark:text-purple-200/75">
                אין אירועים מתוזמנים בחודש {calendarData.monthName}.
              </div>
            ) : (
              calendarData.cells
                .filter((cell) => {
                  const occs = monthOccurrencesByDay.get(cell.hebDay) || [];
                  return occs.length > 0 || cell.isToday || cell.isChag || cell.isRoshChodesh;
                })
                .map((cell) => {
                  const dayOccs = monthOccurrencesByDay.get(cell.hebDay) || [];
                  return (
                    <div
                      key={`ag_${cell.hebDay}`}
                      className={`px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 ${
                        cell.isToday
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                          : cell.isChag
                          ? 'bg-amber-50/40 dark:bg-purple-950/20'
                          : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 shrink-0 min-w-[140px]">
                        <span className="text-sm font-bold text-purple-950 dark:text-amber-100">
                          {cell.hebDayGematriya} {calendarData.monthName}
                        </span>
                        <span className="text-xs font-mono-num text-stone-500 dark:text-purple-200/70">
                          ({cell.gregFormatted})
                        </span>
                        {cell.isToday && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
                            היום
                          </span>
                        )}
                        {cell.parasha && (
                          <span className="text-[11px] font-medium text-purple-900 dark:text-amber-300">
                            · {cell.parasha}
                          </span>
                        )}
                        {cell.holidayLabels.slice(0, 2).map((lbl) => (
                          <span
                            key={`ag_lbl_${cell.hebDay}_${lbl}`}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-purple-900/40 text-amber-950 dark:text-amber-200 font-medium"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1.5 flex-1">
                        {dayOccs.length === 0 ? (
                          <span className="text-xs text-stone-400 dark:text-purple-300/50">
                            —
                          </span>
                        ) : (
                          dayOccs.map((occ) => {
                            const isSelected = selectedOcc?.occurrenceKey === occ.occurrenceKey;
                            const chipStyle =
                              EVENT_TYPE_CHIP_STYLES[occ.event.eventType] ||
                              EVENT_TYPE_CHIP_STYLES.unspecified;
                            return (
                              <button
                                key={`ag_${occ.occurrenceKey}`}
                                type="button"
                                onClick={() => setSelectedOcc(occ)}
                                className={`text-right px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-all ${chipStyle} ${
                                  isSelected ? 'ring-2 ring-purple-700 dark:ring-amber-400 shadow-xs' : 'hover:opacity-90'
                                }`}
                              >
                                <span className="font-semibold">
                                  {occ.milestone ? '★ ' : ''}
                                  {[occ.event.firstName, occ.event.lastName].filter(Boolean).join(' ') ||
                                    occ.renderedTitle}
                                </span>
                                <span className="opacity-80 mr-1.5">
                                  ({EVENT_TYPE_LABELS[occ.event.eventType]})
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        ) : (
        /* 7-Column Hebrew Month Grid */
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 bg-[#f5efe2]/80 dark:bg-[#180c2c] border-b border-amber-800/15 dark:border-amber-400/15">
              {WEEKDAY_HEADERS.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`px-2 py-2 text-center text-xs font-semibold ${
                    idx === 6
                      ? 'text-purple-950 dark:text-amber-300 bg-amber-100/40 dark:bg-purple-900/30'
                      : 'text-stone-700 dark:text-purple-200'
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-x-reverse divide-y divide-amber-800/12 dark:divide-amber-400/12">
              {Array.from({ length: calendarData.firstWeekday }).map((_, idx) => (
                <div
                  key={`pad_${idx}`}
                  className="min-h-[108px] bg-[#faf5ea]/45 dark:bg-[#0e071a]/45"
                />
              ))}

              {calendarData.cells.map((cell) => {
                const dayOccs = monthOccurrencesByDay.get(cell.hebDay) || [];
                const isShabbat = cell.weekday === 6;
                return (
                  <div
                    key={cell.hebDay}
                    className={`min-h-[108px] p-1.5 flex flex-col gap-1 transition-colors ${
                      cell.isToday
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/25 ring-2 ring-inset ring-emerald-500/60'
                        : isShabbat || cell.isChag
                        ? 'bg-amber-50/45 dark:bg-purple-950/25'
                        : 'bg-[#fffdf8]/75 dark:bg-[#130922]/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-bold ${
                          cell.isToday
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-purple-950 dark:text-amber-100'
                        }`}
                      >
                        {cell.hebDayGematriya}
                      </span>
                      <span className="text-[10px] font-mono-num text-stone-500 dark:text-purple-300/60">
                        {cell.gregFormatted}
                      </span>
                    </div>

                    {cell.parasha && (
                      <div className="text-[10px] font-medium text-purple-900 dark:text-amber-300 truncate">
                        {cell.parasha}
                      </div>
                    )}

                    {cell.holidayLabels.slice(0, 2).map((lbl) => (
                      <div
                        key={lbl}
                        className={`text-[10px] px-1 py-0.5 rounded truncate font-medium ${
                          cell.isChag
                            ? 'bg-amber-200/70 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100'
                            : cell.isRoshChodesh
                            ? 'bg-sky-100/80 dark:bg-sky-900/40 text-sky-900 dark:text-sky-200'
                            : 'bg-amber-100/60 dark:bg-purple-900/30 text-stone-700 dark:text-purple-200'
                        }`}
                        title={lbl}
                      >
                        {lbl}
                      </div>
                    ))}

                    <div className="space-y-1 mt-0.5">
                      {dayOccs.map((occ) => {
                        const isSelected = selectedOcc?.occurrenceKey === occ.occurrenceKey;
                        const chipStyle =
                          EVENT_TYPE_CHIP_STYLES[occ.event.eventType] ||
                          EVENT_TYPE_CHIP_STYLES.unspecified;
                        return (
                          <button
                            key={occ.occurrenceKey}
                            type="button"
                            onClick={() => setSelectedOcc(occ)}
                            className={`w-full text-right px-1.5 py-1 rounded border text-[11px] leading-tight truncate cursor-pointer transition-all ${chipStyle} ${
                              isSelected ? 'ring-2 ring-purple-700 dark:ring-amber-400 shadow-xs' : 'hover:opacity-90'
                            }`}
                            title={occ.renderedTitle}
                          >
                            {occ.milestone ? '★ ' : ''}
                            {[occ.event.firstName, occ.event.lastName].filter(Boolean).join(' ') ||
                              occ.renderedTitle}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Legend */}
        <div className="px-5 py-3 border-t border-amber-800/15 dark:border-amber-400/15 flex flex-wrap items-center gap-3 text-[11px] text-stone-600 dark:text-purple-200/75">
          {(['birthday', 'anniversary', 'yahrzeit', 'unspecified'] as EventType[]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-xs border ${EVENT_TYPE_CHIP_STYLES[t]}`} />
              <span>{EVENT_TYPE_LABELS[t]}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-medium">
            ★ ציון דרך (בר/בת מצווה, חלאקה, עגול, י״א חודש)
          </span>
        </div>
      </div>

      {/* Selected Occurrence Detail Panel */}
      {selectedOcc && (
        <div className="surface-card rounded-2xl p-5 space-y-3 border-2 border-purple-900/25 dark:border-amber-400/35">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-purple-200/75">
                <span className="font-mono-num font-semibold text-purple-950 dark:text-amber-50">
                  {selectedOcc.gregorianFormatted}
                </span>
                <span>·</span>
                <span className="font-medium text-purple-900 dark:text-amber-300">
                  {selectedOcc.hebrewDateFormatted}
                </span>
                <span>·</span>
                <span>פרשת {selectedOcc.parasha}</span>
                {selectedOcc.isTimed && selectedOcc.startTime && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/50 text-purple-900 dark:text-amber-200 font-mono-num font-semibold">
                    <Clock size={11} />
                    {formatTimeRange(selectedOcc.startTime, selectedOcc.endTime)}
                  </span>
                )}
                {milestoneBadge(selectedOcc) && (
                  <span className="font-semibold text-amber-800 dark:text-amber-300">
                    · {milestoneBadge(selectedOcc)}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-purple-950 dark:text-amber-50">
                {selectedOcc.renderedTitle}
              </h3>
              {selectedOcc.renderedDescription && (
                <p className="text-xs text-stone-600 dark:text-purple-200/80">
                  {selectedOcc.renderedDescription}
                </p>
              )}
              {selectedOcc.reminderInfo && (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-purple-800 dark:text-amber-300">
                  <Bell size={12} />
                  <span>
                    תזכורת ביומן: {selectedOcc.reminderInfo.reminderDateLabel}
                    {selectedOcc.reminderInfo.shiftedForShabbatChag ? ' (הוקדמה לערב שבת/חג)' : ''}
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedOcc(null)}
              className="text-xs text-stone-500 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
            >
              סגור פרטים
            </button>
          </div>

          {(() => {
            const greeting = buildGreetingMessage(selectedOcc);
            const cleanPhone = selectedOcc.resolvedPhone
              ? selectedOcc.resolvedPhone.replace(/[^\d+]/g, '')
              : '';
            const isCopied = copiedKey === selectedOcc.occurrenceKey;
            return (
              <div className="no-print flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(greeting.body);
                    setCopiedKey(selectedOcc.occurrenceKey);
                    setTimeout(
                      () =>
                        setCopiedKey((prev) =>
                          prev === selectedOcc.occurrenceKey ? null : prev
                        ),
                      2000
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer"
                >
                  {isCopied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{isCopied ? 'הברכה הועתקה' : 'העתק ברכה'}</span>
                </button>
                {!isSharedView && selectedOcc.resolvedEmail && (
                  <a
                    href={
                      'mailto:' +
                      selectedOcc.resolvedEmail +
                      '?subject=' +
                      encodeURIComponent(greeting.subject) +
                      '&body=' +
                      encodeURIComponent(greeting.body)
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                  >
                    <Mail size={12} />
                    <span>שלח מייל</span>
                  </a>
                )}
                {!isSharedView && cleanPhone && (
                  <>
                    <a
                      href={'tel:' + cleanPhone}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                    >
                      <Phone size={12} />
                      <span>התקשר</span>
                    </a>
                    <a
                      href={'sms:' + cleanPhone + '?body=' + encodeURIComponent(greeting.body)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef] dark:bg-[#1a0d30] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40"
                    >
                      <MessageSquare size={12} />
                      <span>SMS</span>
                    </a>
                  </>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
