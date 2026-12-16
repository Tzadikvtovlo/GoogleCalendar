import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Bell,
  Calendar,
  Clock,
  Copy,
  FileSpreadsheet,
  FileUp,
  GitMerge,
  Inbox,
  Link2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  ComputedOccurrence,
  ContactDoc,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  HebrewEventDoc,
} from '../types/calendar';
import { YearsAheadControl } from './YearsAheadControl';
import { DuplicatesModal } from './DuplicatesModal';
import {
  decodeEventNotes,
  findDuplicateEventGroups,
  formatHebrewDate,
  formatRoundMilestoneLabel,
  formatTimeRange,
  getNextOccurrenceForEvent,
  isRegularAdarEvent,
  resolveEventContact,
} from '../lib/hebrewEngine';

interface EventsTableProps {
  list: EventListDoc;
  lists: EventListDoc[];
  events: HebrewEventDoc[];
  contacts?: ContactDoc[];
  isLoading: boolean;
  hasPendingSync?: boolean;
  pendingSubmissionsCount?: number;
  onOpenSubmissionsInbox?: () => void;
  onAddEvent: () => void;
  onEditEvent: (event: HebrewEventDoc) => void;
  onDeleteEvent: (event: HebrewEventDoc) => void;
  onBulkDelete: (events: HebrewEventDoc[]) => void;
  onBulkUpdateType: (events: HebrewEventDoc[], newType: EventType) => Promise<void>;
  onBulkTransfer: (
    events: HebrewEventDoc[],
    targetListId: string,
    mode: 'move' | 'copy'
  ) => Promise<void>;
  onOpenExcelImport: () => void;
  onOpenCalendarImport: (tab?: 'ics' | 'google') => void;
  onOpenGoogleSync: () => void;
  onUpdateYearsAhead: (years: number) => void;
  onMergeDuplicateEvent?: (
    keptEvent: HebrewEventDoc,
    patch: {
      hebYear: number;
      gregYear: number;
      email: string;
      phone: string;
      contactId: string;
      notes: string;
    },
    duplicateIdsToDelete: string[]
  ) => Promise<void>;
}

export const EventsTable: React.FC<EventsTableProps> = ({
  list,
  lists,
  events,
  contacts = [],
  isLoading,
  hasPendingSync = false,
  pendingSubmissionsCount = 0,
  onOpenSubmissionsInbox,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onBulkDelete,
  onBulkUpdateType,
  onBulkTransfer,
  onOpenExcelImport,
  onOpenCalendarImport,
  onOpenGoogleSync,
  onUpdateYearsAhead,
  onMergeDuplicateEvent,
}) => {
  const [isDupModalOpen, setIsDupModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTypeTarget, setBulkTypeTarget] = useState<EventType | ''>('');
  const [bulkListTarget, setBulkListTarget] = useState<string>('');
  const [isBulkBusy, setIsBulkBusy] = useState(false);

  const duplicateEventGroupsCount = useMemo(
    () => findDuplicateEventGroups(events).length,
    [events]
  );

  const otherLists = useMemo(
    () => lists.filter((l) => l.id !== list.id),
    [lists, list.id]
  );

  useEffect(() => {
    setSelectedIds(new Set());
    setBulkTypeTarget('');
    setBulkListTarget(otherLists[0]?.id || '');
  }, [list.id]);

  useEffect(() => {
    if (otherLists.length > 0 && !otherLists.some((l) => l.id === bulkListTarget)) {
      setBulkListTarget(otherLists[0].id);
    } else if (otherLists.length === 0) {
      setBulkListTarget('');
    }
  }, [otherLists, bulkListTarget]);

  const enrichedRows = useMemo(() => {
    return events.map((ev) => {
      const nextOcc: ComputedOccurrence | null = getNextOccurrenceForEvent(ev, list, contacts);
      const decoded = decodeEventNotes(ev.notes);
      const resolvedContact = resolveEventContact(ev, contacts);
      const showAdarPref = isRegularAdarEvent(ev.hebMonth, ev.hebYear);

      return {
        event: ev,
        nextOcc,
        decoded,
        resolvedContact,
        showAdarPref,
        hasCustomWording: Boolean(decoded.customTitle || decoded.customDescription),
        fullName: [ev.firstName, ev.lastName].filter(Boolean).join(' ').trim(),
        sourceHebFormatted: formatHebrewDate(ev.hebDay, ev.hebMonth, ev.hebYear),
      };
    });
  }, [events, list, contacts]);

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
          row.decoded.customDescription.toLowerCase().includes(q) ||
          row.resolvedContact.email.toLowerCase().includes(q) ||
          row.resolvedContact.phone.toLowerCase().includes(q)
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

  const selectedEvents = useMemo(
    () => events.filter((e) => selectedIds.has(e.id)),
    [events, selectedIds]
  );

  const handleBulkDeleteClick = () => {
    if (selectedEvents.length > 0) {
      onBulkDelete(selectedEvents);
      setSelectedIds(new Set());
    }
  };

  const handleBulkTypeApply = async () => {
    if (!bulkTypeTarget || selectedEvents.length === 0) return;
    setIsBulkBusy(true);
    try {
      await onBulkUpdateType(selectedEvents, bulkTypeTarget);
      setBulkTypeTarget('');
      setSelectedIds(new Set());
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleBulkTransferClick = async (mode: 'move' | 'copy') => {
    if (!bulkListTarget || selectedEvents.length === 0) return;
    setIsBulkBusy(true);
    try {
      await onBulkTransfer(selectedEvents, bulkListTarget, mode);
      setSelectedIds(new Set());
    } finally {
      setIsBulkBusy(false);
    }
  };

  const formatCountdown = (days?: number) => {
    if (days === undefined) return '—';
    if (days === 0) return 'היום';
    if (days === 1) return 'מחר';
    if (days < 0) return `לפני ${Math.abs(days)} ימים`;
    return `בעוד ${days} ימים`;
  };

  const milestoneText = (
    m: ComputedOccurrence['milestone'],
    age: number | null,
    eventType: HebrewEventDoc['eventType']
  ) => {
    if (m === 'chalakah') return 'חלאקה (3)';
    if (m === 'batMitzvah') return 'בת מצווה (12)';
    if (m === 'barMitzvah') return 'בר מצווה (13)';
    if (m === 'yahrzeit11Months') return 'סיום י״א חודש';
    if (m === 'roundYear') return `★ ${formatRoundMilestoneLabel(eventType, age)}`;
    return null;
  };

  return (
    <div className="space-y-5">
      {/* Workspace Action Header */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
              {list.name}
            </h1>
            <p className="text-sm text-stone-600 dark:text-purple-200/75 mt-1">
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
            <YearsAheadControl
              value={list.yearsAhead}
              onChange={onUpdateYearsAhead}
              variant="inline"
              ariaLabel="טווח שנים לחישוב קדימה"
            />

            <button
              type="button"
              onClick={() => onOpenCalendarImport('ics')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/40 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileUp size={16} />
              <span>ייבוא יומן / ICS</span>
            </button>
            <button
              type="button"
              onClick={onOpenExcelImport}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/40 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet size={16} />
              <span>ייבוא מאקסל / Sheets</span>
            </button>
            {onMergeDuplicateEvent && events.length > 1 && (
              <button
                type="button"
                onClick={() => setIsDupModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/40 transition-colors whitespace-nowrap cursor-pointer"
              >
                <GitMerge size={16} />
                <span>
                  איתור כפילויות
                  {duplicateEventGroupsCount > 0 ? ` (${duplicateEventGroupsCount})` : ''}
                </span>
              </button>
            )}
            {pendingSubmissionsCount > 0 && onOpenSubmissionsInbox && (
              <button
                type="button"
                onClick={onOpenSubmissionsInbox}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-lg border border-amber-600/50 dark:border-amber-400/50 bg-[#fcf3dc] dark:bg-[#2a1545] text-purple-950 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-purple-900/60 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Inbox size={16} />
                <span>הצעות ממתינות ({pendingSubmissionsCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onAddEvent}
              className="royal-cta-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Plus size={16} />
              <span>הוסף אירוע</span>
            </button>
          </div>
        </div>

        {list.googleCalendarId && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#fcf3dc]/90 dark:bg-[#24133e]/80 border border-amber-700/30 dark:border-amber-400/30 text-xs">
            <div className="flex items-center gap-2 text-purple-950 dark:text-amber-100">
              <Link2 size={14} className="text-purple-900 dark:text-amber-300 shrink-0" />
              <span>
                רשימה זו מקושרת ישירות ליומן Google:{' '}
                <strong className="font-semibold">
                  {list.googleCalendarSummary || list.googleCalendarId}
                </strong>
                . כל עריכה שתבצעו כאן תוכל להסתנכרן בחזרה ליומן בלחיצה אחת.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasPendingSync && (
                <span className="px-2.5 py-1 rounded-full bg-amber-200/90 dark:bg-amber-400/20 text-amber-950 dark:text-amber-200 font-semibold">
                  יש שינויים שטרם סונכרנו
                </span>
              )}
              <button
                type="button"
                onClick={onOpenGoogleSync}
                className="royal-cta-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>עדכן יומן Google עכשיו</span>
              </button>
            </div>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
          <div className="flex items-center gap-1 p-1 bg-[#f1e9d8]/85 dark:bg-[#140a24] border border-amber-800/20 dark:border-amber-400/15 rounded-lg w-fit overflow-x-auto max-w-full">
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
                    ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs font-semibold'
                    : 'text-stone-700 dark:text-purple-200/80 hover:text-purple-950 dark:hover:text-amber-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-full md:w-64">
              <Search
                size={15}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-purple-300/60 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="חיפוש שם, תאריך או הערה..."
                className="w-full pr-9 pl-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50 placeholder-stone-400 dark:placeholder-purple-300/50"
              />
            </div>
          </div>
        </div>

        {selectedEvents.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#f8eedb]/95 dark:bg-[#23123d]/90 border border-amber-700/30 dark:border-amber-400/30 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-purple-950 dark:text-amber-200 font-mono-num">
                נבחרו {selectedEvents.length} אירועים
              </span>

              <div className="flex items-center gap-1.5">
                <Tag size={13} className="text-purple-900 dark:text-amber-300" />
                <select
                  value={bulkTypeTarget}
                  onChange={(e) => setBulkTypeTarget(e.target.value as EventType | '')}
                  disabled={isBulkBusy}
                  className="px-2 py-1 rounded-md border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-100"
                >
                  <option value="">שנה סוג אירוע...</option>
                  {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                {bulkTypeTarget && (
                  <button
                    type="button"
                    disabled={isBulkBusy}
                    onClick={() => void handleBulkTypeApply()}
                    className="royal-cta-btn px-2.5 py-1 rounded-md font-semibold cursor-pointer disabled:opacity-50"
                  >
                    החל סוג
                  </button>
                )}
              </div>

              {otherLists.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={bulkListTarget}
                    onChange={(e) => setBulkListTarget(e.target.value)}
                    disabled={isBulkBusy}
                    className="px-2 py-1 rounded-md border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-100 max-w-[160px]"
                  >
                    {otherLists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isBulkBusy || !bulkListTarget}
                    onClick={() => void handleBulkTransferClick('move')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowRightLeft size={12} />
                    <span>העבר</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBulkBusy || !bulkListTarget}
                    onClick={() => void handleBulkTransferClick('copy')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#140a24] text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer disabled:opacity-50"
                  >
                    <Copy size={12} />
                    <span>העתק</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={handleBulkDeleteClick}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={13} />
                <span>מחק נבחרים</span>
              </button>
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => setSelectedIds(new Set())}
                className="px-2 py-1 text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
              >
                נקה בחירה
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table Content */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-11 rounded-lg bg-[#f3ead9] dark:bg-[#22123c] animate-pulse"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <h3 className="text-lg font-semibold text-purple-950 dark:text-amber-50">
              עדיין אין אירועים ברשימה זו
            </h3>
            <p className="text-sm text-stone-600 dark:text-purple-200/75 max-w-md mx-auto leading-relaxed">
              הוסיפו יום הולדת, יום נישואין או יום פטירה ראשון ידנית, או העלו קובץ אקסל / קישור Google Sheets עם מיפוי טורים מהיר.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onAddEvent}
                className="royal-cta-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg cursor-pointer"
              >
                <Plus size={16} />
                <span>הוסף אירוע ראשון</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenCalendarImport('google')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/35 transition-colors cursor-pointer"
              >
                <Calendar size={16} />
                <span>ייבוא מיומן Google / ICS</span>
              </button>
              <button
                type="button"
                onClick={onOpenExcelImport}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/35 transition-colors cursor-pointer"
              >
                <FileSpreadsheet size={16} />
                <span>ייבוא מאקסל / Sheets</span>
              </button>
            </div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-stone-600 dark:text-purple-200/75">
            לא נמצאו אירועים התואמים לחיפוש או לסינון הנוכחי.
          </div>
        ) : (
          <>
          {/* Mobile Responsive Cards View */}
          <div className="md:hidden divide-y divide-amber-800/12 dark:divide-amber-400/12">
            <div className="px-4 py-2.5 bg-[#f7f0e2]/85 dark:bg-[#180c2c]/90 flex items-center justify-between text-xs text-purple-950 dark:text-amber-200">
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                />
                <span>בחר הכל ({filteredRows.length})</span>
              </label>
            </div>
            {filteredRows.map(
              ({
                event,
                nextOcc,
                decoded,
                resolvedContact,
                showAdarPref,
                hasCustomWording,
                fullName,
                sourceHebFormatted,
              }) => {
                const mLabel = nextOcc ? milestoneText(nextOcc.milestone, nextOcc.age, event.eventType) : null;
                const isMonthly = event.recurrenceFrequency === 'monthly';
                const timeRange = formatTimeRange(event.startTime, event.endTime);
                const isSoon =
                  nextOcc !== null &&
                  nextOcc.daysFromToday >= 0 &&
                  nextOcc.daysFromToday <= 14;
                const typeTextTone =
                  event.eventType === 'birthday'
                    ? 'text-purple-900 dark:text-purple-300'
                    : event.eventType === 'anniversary'
                    ? 'text-amber-800 dark:text-amber-300'
                    : event.eventType === 'yahrzeit'
                    ? 'text-fuchsia-900 dark:text-fuchsia-300'
                    : 'text-stone-600 dark:text-purple-200/70';

                return (
                  <div key={`mob_${event.id}`} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(event.id)}
                          onChange={() => toggleSelectOne(event.id)}
                          aria-label={`בחר את ${fullName}`}
                          className="mt-1 rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-purple-950 dark:text-amber-50 truncate">
                            {fullName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs mt-0.5">
                            <span className={`font-medium ${typeTextTone}`}>
                              {EVENT_TYPE_LABELS[event.eventType]}
                            </span>
                            <span className="text-stone-400">·</span>
                            <span className="text-stone-700 dark:text-purple-100/85">
                              {sourceHebFormatted}
                            </span>
                            {event.afterSunset && (
                              <span className="text-[11px] text-stone-500 dark:text-purple-200/65">
                                · אחרי שקיעה
                              </span>
                            )}
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditEvent(event)}
                          className="p-2 text-stone-500 dark:text-purple-200/70 hover:text-purple-900 dark:hover:text-amber-300 rounded-lg cursor-pointer"
                          title="ערוך"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(event)}
                          className="p-2 text-stone-500 dark:text-purple-200/70 hover:text-red-600 dark:hover:text-red-400 rounded-lg cursor-pointer"
                          title="מחק"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {nextOcc && (
                      <div className="p-2.5 rounded-xl surface-inset space-y-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-num font-semibold text-purple-950 dark:text-amber-50">
                            מועד קרוב: {nextOcc.gregorianFormatted}
                          </span>
                          <span
                            className={`font-mono-num ${
                              isSoon
                                ? 'text-purple-900 dark:text-amber-300 font-semibold'
                                : 'text-stone-600 dark:text-purple-200/75'
                            }`}
                          >
                            {formatCountdown(nextOcc.daysFromToday)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-stone-600 dark:text-purple-200/75">
                          <span>{nextOcc.hebrewDateFormatted}</span>
                          {nextOcc.age !== null && !isMonthly && nextOcc.milestone !== 'yahrzeit11Months' && (
                            <span>· שנה {nextOcc.age} ({nextOcc.ageHebrew})</span>
                          )}
                          {mLabel && (
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              · {mLabel}
                            </span>
                          )}
                          {timeRange && (
                            <span className="inline-flex items-center gap-1 font-mono-num text-purple-900 dark:text-amber-200">
                              <Clock size={11} />
                              {timeRange}
                            </span>
                          )}
                        </div>
                        {(nextOcc.isShabbatOrChag && nextOcc.holyDayLabel) || nextOcc.reminderInfo?.shiftedForShabbatChag ? (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                            {nextOcc.isShabbatOrChag && nextOcc.holyDayLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100/90 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-medium">
                                {nextOcc.holyDayLabel}
                              </span>
                            )}
                            {nextOcc.reminderInfo?.shiftedForShabbatChag && (
                              <span className="inline-flex items-center gap-1 text-purple-800 dark:text-amber-300">
                                <Bell size={11} />
                                מוקדם: {nextOcc.reminderInfo.reminderDateLabel}
                              </span>
                            )}
                          </div>
                        ) : null}
                      </div>
                    )}

                    {(decoded.cleanNotes || resolvedContact.email || resolvedContact.phone || showAdarPref || hasCustomWording) && (
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-stone-600 dark:text-purple-200/75">
                        {decoded.cleanNotes && <span>{decoded.cleanNotes}</span>}
                        {showAdarPref && !isMonthly && (
                          <span>· {ADAR_PREFERENCE_LABELS[event.adarPreference]}</span>
                        )}
                        {hasCustomWording && (
                          <span className="inline-flex items-center gap-1 text-purple-900 dark:text-amber-300 font-medium">
                            <Sparkles size={11} /> ניסוח מותאם
                          </span>
                        )}
                        {resolvedContact.email && (
                          <a href={'mailto:' + resolvedContact.email} dir="ltr" className="inline-flex items-center gap-1 hover:underline">
                            <Mail size={11} /> {resolvedContact.email}
                          </a>
                        )}
                        {resolvedContact.phone && (
                          <a href={'tel:' + resolvedContact.phone.replace(/[^\d+]/g, '')} dir="ltr" className="inline-flex items-center gap-1 font-mono-num hover:underline">
                            <Phone size={11} /> {resolvedContact.phone}
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-amber-800/20 dark:border-amber-400/20 bg-[#f6efe1]/85 dark:bg-[#1a0d30]/90 text-xs font-semibold text-purple-950 dark:text-amber-200">
                  <th className="py-3 pr-4 pl-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="בחר הכל"
                      className="rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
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
              <tbody className="divide-y divide-amber-800/12 dark:divide-amber-400/12 text-sm">
                {filteredRows.map(
                  ({
                    event,
                    nextOcc,
                    decoded,
                    resolvedContact,
                    showAdarPref,
                    hasCustomWording,
                    fullName,
                    sourceHebFormatted,
                  }) => {
                    const mLabel = nextOcc ? milestoneText(nextOcc.milestone, nextOcc.age, event.eventType) : null;
                    const isMonthly = event.recurrenceFrequency === 'monthly';
                    const timeRange = formatTimeRange(event.startTime, event.endTime);
                    const hasSettingsInfo = Boolean(
                      isMonthly || timeRange || (showAdarPref && !isMonthly) || hasCustomWording
                    );
                    const isSoon =
                      nextOcc !== null &&
                      nextOcc.daysFromToday >= 0 &&
                      nextOcc.daysFromToday <= 14;
                    const typeTextTone =
                      event.eventType === 'birthday'
                        ? 'text-purple-900 dark:text-purple-300'
                        : event.eventType === 'anniversary'
                        ? 'text-amber-800 dark:text-amber-300'
                        : event.eventType === 'yahrzeit'
                        ? 'text-fuchsia-900 dark:text-fuchsia-300'
                        : 'text-stone-600 dark:text-purple-200/70';

                    return (
                      <tr
                        key={event.id}
                        className="hover:bg-amber-50/60 dark:hover:bg-purple-900/25 transition-colors"
                      >
                        <td className="py-3 pr-4 pl-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(event.id)}
                            onChange={() => toggleSelectOne(event.id)}
                            aria-label={`בחר את ${fullName}`}
                            className="rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                          />
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-medium text-purple-950 dark:text-amber-50">
                            {fullName}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-purple-200/70 mt-0.5">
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
                          {(resolvedContact.email || resolvedContact.phone) && (
                            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-stone-500 dark:text-purple-200/75 mt-1" dir="ltr">
                              {resolvedContact.email && (
                                <a
                                  href={'mailto:' + resolvedContact.email}
                                  className="inline-flex items-center gap-1 hover:text-purple-900 dark:hover:text-amber-300"
                                  title={resolvedContact.email}
                                >
                                  <Mail size={11} />
                                  <span className="truncate max-w-[160px]">{resolvedContact.email}</span>
                                </a>
                              )}
                              {resolvedContact.phone && (
                                <a
                                  href={'tel:' + resolvedContact.phone.replace(/[^\d+]/g, '')}
                                  className="inline-flex items-center gap-1 font-mono-num hover:text-purple-900 dark:hover:text-amber-300"
                                >
                                  <Phone size={11} />
                                  <span>{resolvedContact.phone}</span>
                                </a>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-purple-950 dark:text-amber-50 font-medium">
                            {sourceHebFormatted}
                          </div>
                          <div className="text-xs text-stone-500 dark:text-purple-200/65 font-mono-num mt-0.5">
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
                              <div className="flex flex-wrap items-center gap-1.5 font-mono-num font-medium text-purple-950 dark:text-amber-50">
                                <span>{nextOcc.gregorianFormatted}</span>
                                {nextOcc.isTimed && nextOcc.startTime && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-100/80 dark:bg-purple-900/50 text-purple-900 dark:text-amber-200">
                                    <Clock size={10} />
                                    {formatTimeRange(nextOcc.startTime, nextOcc.endTime)}
                                  </span>
                                )}
                              </div>
                              <div
                                className={`text-xs mt-0.5 font-mono-num ${
                                  isSoon
                                    ? 'text-purple-900 dark:text-amber-300 font-semibold'
                                    : 'text-stone-500 dark:text-purple-200/65'
                                }`}
                              >
                                {formatCountdown(nextOcc.daysFromToday)} ·{' '}
                                {nextOcc.hebrewDateFormatted}
                              </div>
                              {nextOcc.isShabbatOrChag && nextOcc.holyDayLabel && (
                                <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-100/90 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-medium">
                                  {nextOcc.holyDayLabel}
                                </div>
                              )}
                              {nextOcc.reminderInfo?.shiftedForShabbatChag && (
                                <div className="flex items-center gap-1 mt-0.5 text-[11px] text-purple-800 dark:text-amber-300">
                                  <Bell size={11} className="shrink-0" />
                                  <span>מוקדם: {nextOcc.reminderInfo.reminderDateLabel}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono-num">
                          {nextOcc && nextOcc.milestone === 'yahrzeit11Months' ? (
                            <div>
                              <div className="text-purple-950 dark:text-amber-50 font-medium font-sans">
                                שנה ראשונה
                              </div>
                              <div className="text-xs font-sans font-semibold text-amber-800 dark:text-amber-300 mt-0.5">
                                {mLabel}
                              </div>
                            </div>
                          ) : nextOcc && nextOcc.monthlyTotal ? (
                            <div>
                              <div className="text-purple-950 dark:text-amber-50 font-medium font-sans">
                                חודשי
                              </div>
                              <div className="text-xs text-stone-500 dark:text-purple-200/70 mt-0.5">
                                {nextOcc.monthlyIndex}/{nextOcc.monthlyTotal} חודשים
                              </div>
                            </div>
                          ) : nextOcc && nextOcc.age !== null ? (
                            <div>
                              <div className="text-purple-950 dark:text-amber-50 font-medium">
                                שנה {nextOcc.age} ({nextOcc.ageHebrew})
                              </div>
                              {mLabel && (
                                <div className="text-xs font-sans font-semibold text-amber-800 dark:text-amber-300 mt-0.5">
                                  {mLabel}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-stone-400 dark:text-purple-300/45">
                              ללא שנה
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-xs text-stone-600 dark:text-purple-200/75 space-y-1">
                          {isMonthly && (
                            <div className="text-purple-900 dark:text-amber-200 font-medium">
                              חודשי ({event.monthlyCount || 12} חודשים)
                            </div>
                          )}
                          {timeRange && (
                            <div className="font-mono-num">
                              שעה: {timeRange}
                            </div>
                          )}
                          {showAdarPref && !isMonthly && (
                            <div>{ADAR_PREFERENCE_LABELS[event.adarPreference]}</div>
                          )}
                          {hasCustomWording && (
                            <div className="inline-flex items-center gap-1 text-purple-900 dark:text-amber-300 font-medium">
                              <Sparkles size={12} />
                              <span>ניסוח מותאם</span>
                            </div>
                          )}
                          {!hasSettingsInfo && <span>—</span>}
                        </td>

                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditEvent(event)}
                              className="p-2 text-stone-500 dark:text-purple-200/70 hover:text-purple-900 dark:hover:text-amber-300 rounded-lg hover:bg-amber-50 dark:hover:bg-purple-900/35 transition-colors cursor-pointer"
                              title="ערוך"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(event)}
                              className="p-2 text-stone-500 dark:text-purple-200/70 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50/70 dark:hover:bg-red-950/35 transition-colors cursor-pointer"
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
          </>
        )}
      </div>

      <DuplicatesModal
        open={isDupModalOpen}
        mode="events"
        events={events}
        onMergeEventGroup={onMergeDuplicateEvent}
        onClose={() => setIsDupModalOpen(false)}
      />
    </div>
  );
};
