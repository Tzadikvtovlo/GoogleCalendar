import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, GitMerge, Sparkles, X } from 'lucide-react';
import { ContactDoc, EVENT_TYPE_LABELS, HebrewEventDoc } from '../types/calendar';
import {
  decodeEventNotes,
  encodeEventNotes,
  findDuplicateContactGroups,
  findDuplicateEventGroups,
  formatHebrewDate,
} from '../lib/hebrewEngine';
import { useModalEscape } from '../lib/useModalEffects';

interface DuplicatesModalProps {
  open: boolean;
  mode: 'events' | 'contacts';
  events?: HebrewEventDoc[];
  contacts?: ContactDoc[];
  onMergeEventGroup?: (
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
  onMergeContactGroup?: (
    keptContact: ContactDoc,
    patch: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      tags: string[];
      notes: string;
    },
    duplicateIdsToDelete: string[]
  ) => Promise<void>;
  onClose: () => void;
}

export const DuplicatesModal: React.FC<DuplicatesModalProps> = ({
  open,
  mode,
  events = [],
  contacts = [],
  onMergeEventGroup,
  onMergeContactGroup,
  onClose,
}) => {
  const [selectedKeepIds, setSelectedKeepIds] = useState<Record<string, string>>({});
  const [skippedGroupIds, setSkippedGroupIds] = useState<Set<string>>(new Set());
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [isMergingAll, setIsMergingAll] = useState(false);

  useModalEscape(open, onClose, isMergingAll || Boolean(busyGroupId));

  const eventGroups = useMemo(
    () => (mode === 'events' ? findDuplicateEventGroups(events) : []),
    [mode, events]
  );
  const contactGroups = useMemo(
    () => (mode === 'contacts' ? findDuplicateContactGroups(contacts) : []),
    [mode, contacts]
  );

  useEffect(() => {
    if (!open) return;
    setSkippedGroupIds(new Set());
    const defaults: Record<string, string> = {};
    for (const g of eventGroups) defaults[g.id] = g.suggestedKeepId;
    for (const g of contactGroups) defaults[g.id] = g.suggestedKeepId;
    setSelectedKeepIds(defaults);
  }, [open, mode]);

  if (!open) return null;

  const visibleEventGroups = eventGroups.filter((g) => !skippedGroupIds.has(g.id));
  const visibleContactGroups = contactGroups.filter((g) => !skippedGroupIds.has(g.id));

  const buildMergedEventPatch = (kept: HebrewEventDoc, groupEvents: HebrewEventDoc[]) => {
    const others = groupEvents.filter((e) => e.id !== kept.id);
    const hebYear = kept.hebYear > 0 ? kept.hebYear : others.find((o) => o.hebYear > 0)?.hebYear || 0;
    const gregYear = kept.gregYear > 0 ? kept.gregYear : others.find((o) => o.gregYear > 0)?.gregYear || 0;
    const email = kept.email?.trim() || others.find((o) => o.email?.trim())?.email?.trim() || '';
    const phone = kept.phone?.trim() || others.find((o) => o.phone?.trim())?.phone?.trim() || '';
    const contactId = kept.contactId || others.find((o) => o.contactId)?.contactId || '';

    const keptDec = decodeEventNotes(kept.notes);
    const mergedCleanParts = [keptDec.cleanNotes.trim()];
    let customTitle = keptDec.customTitle;
    let customDescription = keptDec.customDescription;
    const googleIds = new Set<string>(keptDec.sourceGoogleEventIds || []);

    for (const o of others) {
      const d = decodeEventNotes(o.notes);
      if (d.cleanNotes.trim() && !mergedCleanParts.includes(d.cleanNotes.trim())) {
        mergedCleanParts.push(d.cleanNotes.trim());
      }
      if (!customTitle && d.customTitle) customTitle = d.customTitle;
      if (!customDescription && d.customDescription) customDescription = d.customDescription;
      for (const gid of d.sourceGoogleEventIds || []) googleIds.add(gid);
    }

    const notes = encodeEventNotes(
      mergedCleanParts.filter(Boolean).join(' · '),
      customTitle,
      customDescription,
      Array.from(googleIds)
    );

    return {
      patch: { hebYear, gregYear, email, phone, contactId, notes },
      duplicateIds: others.map((o) => o.id),
    };
  };

  const buildMergedContactPatch = (kept: ContactDoc, groupContacts: ContactDoc[]) => {
    const others = groupContacts.filter((c) => c.id !== kept.id);
    const firstName = kept.firstName.trim() || others.find((o) => o.firstName.trim())?.firstName.trim() || '';
    const lastName = kept.lastName.trim() || others.find((o) => o.lastName.trim())?.lastName.trim() || '';
    const email = kept.email.trim() || others.find((o) => o.email.trim())?.email.trim() || '';
    const phone = kept.phone.trim() || others.find((o) => o.phone.trim())?.phone.trim() || '';
    const tagSet = new Set<string>(kept.tags || []);
    const noteParts = [kept.notes.trim()];
    for (const o of others) {
      for (const t of o.tags || []) {
        if (t.trim()) tagSet.add(t.trim());
      }
      if (o.notes.trim() && !noteParts.includes(o.notes.trim())) {
        noteParts.push(o.notes.trim());
      }
    }
    return {
      patch: {
        firstName,
        lastName,
        email,
        phone,
        tags: Array.from(tagSet),
        notes: noteParts.filter(Boolean).join(' · '),
      },
      duplicateIds: others.map((o) => o.id),
    };
  };

  const handleMergeAll = async () => {
    setIsMergingAll(true);
    try {
      if (mode === 'events' && onMergeEventGroup) {
        for (const g of visibleEventGroups) {
          const keepId = selectedKeepIds[g.id] || g.suggestedKeepId;
          const kept = g.events.find((e) => e.id === keepId) || g.events[0];
          const { patch, duplicateIds } = buildMergedEventPatch(kept, g.events);
          await onMergeEventGroup(kept, patch, duplicateIds);
        }
      } else if (mode === 'contacts' && onMergeContactGroup) {
        for (const g of visibleContactGroups) {
          const keepId = selectedKeepIds[g.id] || g.suggestedKeepId;
          const kept = g.contacts.find((c) => c.id === keepId) || g.contacts[0];
          const { patch, duplicateIds } = buildMergedContactPatch(kept, g.contacts);
          await onMergeContactGroup(kept, patch, duplicateIds);
        }
      }
    } finally {
      setIsMergingAll(false);
    }
  };

  const activeCount = mode === 'events' ? visibleEventGroups.length : visibleContactGroups.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isMergingAll && !busyGroupId) onClose();
      }}
    >
      <div className="w-full max-w-2xl surface-modal rounded-2xl overflow-hidden my-6">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <div className="flex items-center gap-2.5">
            <GitMerge size={19} className="text-purple-900 dark:text-amber-300" />
            <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
              {mode === 'events' ? 'איתור ומיזוג אירועים כפולים' : 'איתור ומיזוג אנשי קשר כפולים'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          {activeCount === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 size={36} className="mx-auto text-emerald-600 dark:text-emerald-400" />
              <div className="text-base font-semibold text-purple-950 dark:text-amber-100">
                {mode === 'events'
                  ? 'לא נמצאו אירועים כפולים ברשימה זו'
                  : 'לא נמצאו כפילויות בספר אנשי הקשר'}
              </div>
              <p className="text-xs text-stone-600 dark:text-purple-200/75">
                הנתונים שלך נקיים ומסודרים.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl surface-inset text-xs">
                <span className="text-purple-950 dark:text-amber-100">
                  נמצאו <strong className="font-mono-num">{activeCount}</strong> קבוצות של רשומות כפולות. בחרו איזו רשומה לשמור — כל השדות החסרים (מייל, טלפון, הערות ושנה) יאוחדו לתוכה לפני מחיקת הכפילות.
                </span>
                {activeCount > 1 && (
                  <button
                    type="button"
                    disabled={isMergingAll}
                    onClick={() => void handleMergeAll()}
                    className="royal-cta-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles size={13} />
                    <span>{isMergingAll ? 'ממזג הכול...' : `מזג את כל ${activeCount} הקבוצות`}</span>
                  </button>
                )}
              </div>

              {mode === 'events' &&
                visibleEventGroups.map((group) => {
                  const chosenId = selectedKeepIds[group.id] || group.suggestedKeepId;
                  const isBusy = busyGroupId === group.id || isMergingAll;
                  return (
                    <div
                      key={group.id}
                      className="rounded-xl border border-amber-800/20 dark:border-amber-400/20 bg-[#fffdf8]/85 dark:bg-[#160b27]/85 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          {group.reason} ({group.events.length} רשומות)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setSkippedGroupIds((prev) => new Set(prev).add(group.id))
                            }
                            className="px-2.5 py-1 text-xs rounded-md bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-200 cursor-pointer"
                          >
                            דלג
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || !onMergeEventGroup}
                            onClick={async () => {
                              if (!onMergeEventGroup) return;
                              setBusyGroupId(group.id);
                              try {
                                const kept =
                                  group.events.find((e) => e.id === chosenId) || group.events[0];
                                const { patch, duplicateIds } = buildMergedEventPatch(
                                  kept,
                                  group.events
                                );
                                await onMergeEventGroup(kept, patch, duplicateIds);
                              } finally {
                                setBusyGroupId(null);
                              }
                            }}
                            className="royal-cta-btn inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md cursor-pointer disabled:opacity-50"
                          >
                            <GitMerge size={12} />
                            <span>{isBusy ? 'ממזג...' : 'מזג ומחק כפילויות'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {group.events.map((ev) => {
                          const dec = decodeEventNotes(ev.notes);
                          const isChosen = ev.id === chosenId;
                          return (
                            <label
                              key={ev.id}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                isChosen
                                  ? 'border-purple-700 dark:border-amber-400 bg-purple-50/70 dark:bg-purple-900/35'
                                  : 'border-amber-800/15 dark:border-amber-400/15'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`keep_${group.id}`}
                                checked={isChosen}
                                onChange={() =>
                                  setSelectedKeepIds((prev) => ({ ...prev, [group.id]: ev.id }))
                                }
                                className="mt-0.5 cursor-pointer"
                              />
                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 font-semibold text-purple-950 dark:text-amber-50">
                                  <span>
                                    {[ev.firstName, ev.lastName].filter(Boolean).join(' ')}
                                  </span>
                                  <span className="text-[11px] font-normal text-stone-600 dark:text-purple-200/75">
                                    ({EVENT_TYPE_LABELS[ev.eventType]})
                                  </span>
                                  {isChosen && (
                                    <span className="px-1.5 py-0.5 text-[10px] rounded bg-purple-900 text-amber-100 dark:bg-amber-400 dark:text-purple-950">
                                      יישמר כראשי
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-purple-200/75 flex flex-wrap gap-2">
                                  <span>{formatHebrewDate(ev.hebDay, ev.hebMonth, ev.hebYear)}</span>
                                  {ev.email && <span>· {ev.email}</span>}
                                  {ev.phone && <span>· {ev.phone}</span>}
                                  {dec.cleanNotes && <span>· {dec.cleanNotes}</span>}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              {mode === 'contacts' &&
                visibleContactGroups.map((group) => {
                  const chosenId = selectedKeepIds[group.id] || group.suggestedKeepId;
                  const isBusy = busyGroupId === group.id || isMergingAll;
                  return (
                    <div
                      key={group.id}
                      className="rounded-xl border border-amber-800/20 dark:border-amber-400/20 bg-[#fffdf8]/85 dark:bg-[#160b27]/85 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          {group.reason} ({group.contacts.length} אנשי קשר)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setSkippedGroupIds((prev) => new Set(prev).add(group.id))
                            }
                            className="px-2.5 py-1 text-xs rounded-md bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-200 cursor-pointer"
                          >
                            דלג
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || !onMergeContactGroup}
                            onClick={async () => {
                              if (!onMergeContactGroup) return;
                              setBusyGroupId(group.id);
                              try {
                                const kept =
                                  group.contacts.find((c) => c.id === chosenId) ||
                                  group.contacts[0];
                                const { patch, duplicateIds } = buildMergedContactPatch(
                                  kept,
                                  group.contacts
                                );
                                await onMergeContactGroup(kept, patch, duplicateIds);
                              } finally {
                                setBusyGroupId(null);
                              }
                            }}
                            className="royal-cta-btn inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md cursor-pointer disabled:opacity-50"
                          >
                            <GitMerge size={12} />
                            <span>{isBusy ? 'ממזג...' : 'מזג ומחק כפילויות'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {group.contacts.map((ct) => {
                          const isChosen = ct.id === chosenId;
                          return (
                            <label
                              key={ct.id}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                isChosen
                                  ? 'border-purple-700 dark:border-amber-400 bg-purple-50/70 dark:bg-purple-900/35'
                                  : 'border-amber-800/15 dark:border-amber-400/15'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`keep_${group.id}`}
                                checked={isChosen}
                                onChange={() =>
                                  setSelectedKeepIds((prev) => ({ ...prev, [group.id]: ct.id }))
                                }
                                className="mt-0.5 cursor-pointer"
                              />
                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 font-semibold text-purple-950 dark:text-amber-50">
                                  <span>
                                    {[ct.firstName, ct.lastName].filter(Boolean).join(' ') || 'ללא שם'}
                                  </span>
                                  {isChosen && (
                                    <span className="px-1.5 py-0.5 text-[10px] rounded bg-purple-900 text-amber-100 dark:bg-amber-400 dark:text-purple-950">
                                      יישמר כראשי
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-purple-200/75 flex flex-wrap gap-2">
                                  {ct.email && <span>{ct.email}</span>}
                                  {ct.phone && <span>· {ct.phone}</span>}
                                  {ct.tags.length > 0 && <span>· תגיות: {ct.tags.join(', ')}</span>}
                                  {ct.notes && <span>· {ct.notes}</span>}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </>
          )}
        </div>

        <div className="flex items-center justify-end px-6 py-3.5 border-t border-amber-800/15 dark:border-amber-400/15">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-100 cursor-pointer"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
};
