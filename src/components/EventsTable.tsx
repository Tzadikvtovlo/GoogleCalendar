import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileSpreadsheet,
  FileUp,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  ComputedOccurrence,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import {
  decodeEventNotes,
  formatHebrewDate,
  getNextOccurrenceForEvent,
  isRegularAdarEvent,
} from '../lib/hebrewEngine';

interface EventsTableProps {
  list: EventListDoc;
  events: HebrewEventDoc[];
  isLoading: boolean;
  onAddEvent: () => void;
  onEditEvent: (event: HebrewEventDoc) => void;
  onDeleteEvent: (event: HebrewEventDoc) => void;
  onBulkDelete: (events: HebrewEventDoc[]) => void;
  onOpenExcelImport: () => void;
  onOpenCalendarImport: (tab?: 'ics' | 'google') => void;
  onOpenGoogleSync: () => void;
  onUpdateYearsAhead: (years: number) => void;
}

export const EventsTable: React.FC<EventsTableProps> = ({
  list,
  events,
  isLoading,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onBulkDelete,
  onOpenExcelImport,
  onOpenCalendarImport,
  onOpenGoogleSync,
  onUpdateYearsAhead,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const enrichedRows = useMemo(() => {
    return events.map((ev) => {
      const nextOcc: ComputedOccurrence | null = getNextOccurrenceForEvent(ev, list);
      const decoded = decodeEventNotes(ev.notes);
      const showAdarPref =
        ev.eventType === 'birthday' &&
        isRegularAdarEvent(ev.hebMonth, ev.hebYear);

      return {
        event: ev,
        nextOcc,
        decoded,
        showAdarPref,
        hasCustomWording: Boolean(decoded.customTitle || decoded.customDescription),
        fullName: [ev.firstName, ev.lastName].filter(Boolean).join(' ').trim(),
        sourceHebFormatted: formatHebrewDate(ev.hebDay, ev.hebMonth, ev.hebYear),
      };
    });
  }, [events, list]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows
      .filter((row) => {
        if (typeFilter !== 'all' && row.event.eventType !== typeFilter) return false;
        if (!q) return true;
        return (
          row.fullName.toLowerCase().includes(q) ||
          row.sourceHebFormatted.toLowerCase().includes(q) ||
          row.decoded.cleanNotes.toLowerCase().includes(q) ||
          row.decoded.customTitle.toLowerCase().includes(q) ||
          row.decoded.customDescription.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const da = a.nextOcc?.daysFromToday ?? 99999;
        const db = b.nextOcc?.daysFromToday ?? 99999;
        return da - db;
      });
  }, [enrichedRows, searchQuery, typeFilter]);

  const counts = useMemo(() => {
    const c: Record<'all' | EventType, number> = {
      all: events.length,
      birthday: 0,
      anniversary: 0,
      yahrzeit: 0,
      unspecified: 0,
    };
    for (const ev of events) {
      c[ev.eventType] = (c[ev.eventType] || 0) + 1;
    }
    return c;
  }, [events]);

  const allVisibleSelected =
    filteredRows.length > 0 &&
    filteredRows.every((r) => selectedIds.has(r.event.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredRows.map((r) => r.event.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleBulkDeleteClick = () => {
    const toDelete = events.filter((e) => selectedIds.has(e.id));
    if (toDelete.length > 0) {
      onBulkDelete(toDelete);
      setSelectedIds(new Set());
    }
  };

  const formatCountdown = (days?: number) => {
    if (days === undefined) return '—';
    if (days === 0) return 'היום';
    if (days === 1) return 'מחר';
    if (days < 0) return `לפני ${Math.abs(days)} ימים`;
    return `בעוד ${days} ימים`;
  };

  const milestoneText = (m: ComputedOccurrence['milestone']) => {
    if (m === 'chalakah') return 'חלאקה (3)';
    if (m === 'batMitzvah') return 'בת מצווה (12)';
    if (m === 'barMitzvah') return 'בר מצווה (13)';
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Workspace Action Header */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
              {list.name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {list.description ||
                'ניהול תאריכים עבריים, חישוב גיל אוטומטי וסנכרון ליומן גוגל'}
              {list.lastSyncedIso && (
                <span className="font-mono-num">
                  {' '}
                  · סונכרן לאחרונה {list.lastSyncedIso}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
              <span>חישוב קדימה:</span>
              <select
                aria-label="טווח שנים לחישוב קדימה"
                value={list.yearsAhead}
                onChange={(e) => onUpdateYearsAhead(Number(e.target.value))}
                className="bg-transparent font-mono-num font-semibold text-blue-700 dark:text-blue-400 focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 30 }, (_, i) => i + 1).map((y) => (
                  <option
                    key={y}
                    value={y}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {y} {y === 1 ? 'שנה' : 'שנים'}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => onOpenCalendarImport('ics')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileUp size={16} />
              <span>ייבוא יומן / ICS</span>
            </button>
            <button
              type="button"
              onClick={onOpenExcelImport}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet size={16} />
              <span>ייבוא מאקסל / Sheets</span>
            </button>
            <button
              type="button"
              onClick={onAddEvent}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus size={16} />
              <span>הוסף אירוע</span>
            </button>
          </div>
        </div>

        {list.googleCalendarId && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-sky-50/80 dark:bg-blue-950/35 border border-sky-200/80 dark:border-blue-900/60 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Link2 size={14} className="text-blue-700 dark:text-blue-400 shrink-0" />
              <span>
                רשימה זו מקושרת ישירות ליומן Google:{' '}
                <strong className="font-semibold">
                  {list.googleCalendarSummary || list.googleCalendarId}
                </strong>
                . כל עריכה שתבצעו כאן תוכל להסתנכרן בחזרה ליומן בלחיצה אחת.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenGoogleSync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>עדכן יומן Google עכשיו</span>
            </button>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit overflow-x-auto max-w-full">
            {(
              [
                { key: 'all', label: `הכל (${counts.all})` },
                { key: 'birthday', label: `ימי הולדת (${counts.birthday})` },
                { key: 'anniversary', label: `נישואין (${counts.anniversary})` },
                { key: 'yahrzeit', label: `יארצייט (${counts.yahrzeit})` },
                { key: 'unspecified', label: `לא מוגדר (${counts.unspecified})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-num ${
                  typeFilter === tab.key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={handleBulkDeleteClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors whitespace-nowrap cursor-pointer font-mono-num"
              >
                <Trash2 size={14} />
                <span>מחק נבחרים ({selectedIds.size})</span>
              </button>
            )}

            <div className="relative w-full md:w-64">
              <Search
                size={15}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="חיפוש שם, תאריך או הערה..."
                className="w-full pr-9 pl-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              עדיין אין אירועים ברשימה זו
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              הוסיפו יום הולדת, יום נישואין או יום פטירה ראשון ידנית, או העלו קובץ אקסל / קישור Google Sheets עם מיפוי טורים מהיר.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onAddEvent}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer"
              >
                <Plus size={16} />
                <span>הוסף אירוע ראשון</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenCalendarImport('google')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Calendar size={16} />
                <span>ייבוא מיומן Google / ICS</span>
              </button>
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <FileSpreadsheet size={16} />
                <span>ייבוא מאקסל / Sheets</span>
              </button>
            </div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            לא נמצאו אירועים התואמים לחיפוש או לסינון הנוכחי.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-800/45 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 pr-4 pl-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="בחר הכל"
                      className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">שם וסוג</th>
                  <th className="py-3 px-3">תאריך מקור עברי</th>
                  <th className="py-3 px-3">מועד קרוב</th>
                  <th className="py-3 px-3">גיל / ציון דרך</th>
                  <th className="py-3 px-3">הגדרות</th>
                  <th className="py-3 pl-4 pr-3 text-left">פעולות</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80 text-sm">
                {filteredRows.map(
                  ({
                    event,
                    nextOcc,
                    decoded,
                    showAdarPref,
                    hasCustomWording,
                    fullName,
                    sourceHebFormatted,
                  }) => {
                    const mLabel = nextOcc ? milestoneText(nextOcc.milestone) : null;
                    const isSoon =
                      nextOcc !== null &&
                      nextOcc.daysFromToday >= 0 &&
                      nextOcc.daysFromToday <= 14;
                    const typeTextTone =
                      event.eventType === 'birthday'
                        ? 'text-blue-700 dark:text-blue-400'
                        : event.eventType === 'anniversary'
                        ? 'text-amber-700 dark:text-amber-400'
                        : event.eventType === 'yahrzeit'
                        ? 'text-indigo-700 dark:text-indigo-400'
                        : 'text-slate-600 dark:text-slate-400';

                    return (
                      <tr
                        key={event.id}
                        className="hover:bg-sky-50/55 dark:hover:bg-slate-800/45 transition-colors"
                      >
                        <td className="py-3 pr-4 pl-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(event.id)}
                            onChange={() => toggleSelectOne(event.id)}
                            aria-label={`בחר את ${fullName}`}
                            className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                          />
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {fullName}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className={`font-medium ${typeTextTone}`}>
                              {EVENT_TYPE_LABELS[event.eventType]}
                            </span>
                            {decoded.cleanNotes && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[200px] inline-block align-bottom">
                                  {decoded.cleanNotes}
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-slate-900 dark:text-slate-100 font-medium">
                            {sourceHebFormatted}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                            {event.gregDay > 0 && event.gregMonth > 0
                              ? `${String(event.gregDay).padStart(2, '0')}/${String(
                                  event.gregMonth
                                ).padStart(2, '0')}${
                                  event.gregYear > 0 ? `/${event.gregYear}` : ''
                                }`
                              : 'ללא תאריך לועזי'}
                            {event.afterSunset && ' · אחרי שקיעה'}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          {nextOcc ? (
                            <div>
                              <div className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                                {nextOcc.gregorianFormatted}
                              </div>
                              <div
                                className={`text-xs mt-0.5 font-mono-num ${
                                  isSoon
                                    ? 'text-blue-700 dark:text-blue-400 font-semibold'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {formatCountdown(nextOcc.daysFromToday)} ·{' '}
                                {nextOcc.hebrewDateFormatted}
                              </div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono-num">
                          {nextOcc && nextOcc.age !== null ? (
                            <div>
                              <div className="text-slate-900 dark:text-slate-100 font-medium">
                                שנה {nextOcc.age} ({nextOcc.ageHebrew})
                              </div>
                              {mLabel && (
                                <div className="text-xs font-sans font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                                  {mLabel}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">ללא שנה</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                          {showAdarPref && (
                            <div>{ADAR_PREFERENCE_LABELS[event.adarPreference]}</div>
                          )}
                          {hasCustomWording && (
                            <div className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                              <Sparkles size={12} />
                              <span>ניסוח מותאם</span>
                            </div>
                          )}
                          {!showAdarPref && !hasCustomWording && <span>—</span>}
                        </td>

                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditEvent(event)}
                              className="p-2 text-slate-500 hover:text-blue-700 dark:hover:text-blue-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="ערוך"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(event)}
                              className="p-2 text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="מחק"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
