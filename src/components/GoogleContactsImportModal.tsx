import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  AdarPreference,
  ContactDoc,
  EventListDoc,
  HebrewEventDoc,
} from '../types/calendar';
import { ContactPayloadInput } from '../lib/firestoreService';
import { convertGregorianToHebrew } from '../lib/hebrewEngine';
import {
  GoogleContactGroup,
  GoogleImportedContact,
} from '../lib/googleContactsSync';
import { useModalEscape } from '../lib/useModalEffects';

export interface GoogleContactsImportModalProps {
  open: boolean;
  isFetching: boolean;
  error: string;
  groups: GoogleContactGroup[];
  googleContacts: GoogleImportedContact[];
  localContacts: ContactDoc[];
  events: HebrewEventDoc[];
  activeList: EventListDoc | null;
  isSignedIn: boolean;
  onRetry: () => void;
  onFallbackFileImport: () => void;
  onClose: () => void;
  onBulkUpsertContacts: (
    toCreate: ContactPayloadInput[],
    toUpdate?: Array<{ id: string; data: ContactPayloadInput }>
  ) => Promise<{ added: number; updated: number }>;
  onImportBirthdaysAsEvents?: (
    items: Array<
      Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
    >
  ) => Promise<number>;
  showToast: (msg: string) => void;
}

export function findMatchingLocalContact(
  localContacts: ContactDoc[],
  incoming: {
    resourceName?: string;
    email?: string;
    phone?: string;
    firstName: string;
    lastName: string;
  }
): ContactDoc | undefined {
  if (incoming.resourceName) {
    const byRes = localContacts.find((c) => c.googleResourceName === incoming.resourceName);
    if (byRes) return byRes;
  }
  const cleanEmail = (incoming.email || '').trim().toLowerCase();
  if (cleanEmail) {
    const byEmail = localContacts.find((c) => c.email.trim().toLowerCase() === cleanEmail);
    if (byEmail) return byEmail;
  }
  const cleanFull = `${incoming.firstName} ${incoming.lastName}`.trim().toLowerCase();
  if (cleanFull) {
    return localContacts.find(
      (c) => `${c.firstName} ${c.lastName}`.trim().toLowerCase() === cleanFull
    );
  }
  return undefined;
}

export const GoogleContactsImportModal: React.FC<GoogleContactsImportModalProps> = ({
  open,
  isFetching,
  error,
  groups,
  googleContacts,
  localContacts,
  events,
  activeList,
  isSignedIn,
  onRetry,
  onFallbackFileImport,
  onClose,
  onBulkUpsertContacts,
  onImportBirthdaysAsEvents,
  showToast,
}) => {
  const [selectedGoogleGroup, setSelectedGoogleGroup] = useState<string>('ALL');
  const [selectedGoogleResources, setSelectedGoogleResources] = useState<Set<string>>(
    new Set()
  );
  const [alsoImportBirthdays, setAlsoImportBirthdays] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [saveError, setSaveError] = useState('');

  useModalEscape(open, onClose, isImporting);

  useEffect(() => {
    if (open && !isFetching && !error) {
      setSelectedGoogleGroup('ALL');
      setSelectedGoogleResources(new Set(googleContacts.map((c) => c.resourceName)));
      setSaveError('');
    }
  }, [open, isFetching, error, googleContacts]);

  const visibleGoogleContacts = useMemo(() => {
    if (selectedGoogleGroup === 'ALL') return googleContacts;
    return googleContacts.filter((c) =>
      c.groupResourceNames.includes(selectedGoogleGroup)
    );
  }, [googleContacts, selectedGoogleGroup]);

  if (!open) return null;

  const displayError = saveError || error;

  const handleGroupSelectionChange = (groupRes: string) => {
    setSelectedGoogleGroup(groupRes);
    const matching =
      groupRes === 'ALL'
        ? googleContacts
        : googleContacts.filter((c) => c.groupResourceNames.includes(groupRes));
    setSelectedGoogleResources(new Set(matching.map((c) => c.resourceName)));
  };

  const handleConfirm = async () => {
    const picked = visibleGoogleContacts.filter((c) =>
      selectedGoogleResources.has(c.resourceName)
    );
    if (picked.length === 0) return;

    setIsImporting(true);
    setSaveError('');
    try {
      const toCreate: ContactPayloadInput[] = [];
      const toUpdate: Array<{ id: string; data: ContactPayloadInput }> = [];

      for (const gc of picked) {
        const existing = findMatchingLocalContact(localContacts, gc);
        const mergedTags = Array.from(
          new Set([...(existing?.tags || []), ...gc.tags])
        );
        const data: ContactPayloadInput = {
          firstName: gc.firstName,
          lastName: gc.lastName,
          email: gc.email || existing?.email || '',
          phone: gc.phone || existing?.phone || '',
          tags: mergedTags,
          notes: gc.notes || existing?.notes || '',
          googleResourceName: gc.resourceName,
          googleEtag: gc.etag,
        };
        if (existing) {
          toUpdate.push({ id: existing.id, data });
        } else {
          toCreate.push(data);
        }
      }

      const res = await onBulkUpsertContacts(toCreate, toUpdate);

      let bdayImported = 0;
      if (alsoImportBirthdays && onImportBirthdaysAsEvents && activeList) {
        const defaultAdar: AdarPreference = activeList.defaultAdarPreference || 'adar_b';
        const existingNameKeys = new Set(
          events.map(
            (e) => `${e.firstName} ${e.lastName}`.trim().toLowerCase() + `::${e.eventType}`
          )
        );
        const eventPayloads: Array<
          Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
        > = [];
        for (const gc of picked) {
          if (!gc.birthday) continue;
          const key = `${gc.firstName} ${gc.lastName}`.trim().toLowerCase() + '::birthday';
          if (existingNameKeys.has(key)) continue;
          const conv = convertGregorianToHebrew(
            gc.birthday.year || 2000,
            gc.birthday.month,
            gc.birthday.day,
            false
          );
          eventPayloads.push({
            firstName: gc.firstName,
            lastName: gc.lastName,
            eventType: 'birthday',
            gender: 'unspecified',
            sourceCalendar: 'gregorian',
            gregYear: gc.birthday.year,
            gregMonth: gc.birthday.month,
            gregDay: gc.birthday.day,
            afterSunset: false,
            hebDay: conv.hebDay,
            hebMonth: conv.hebMonth,
            hebYear: gc.birthday.year > 0 ? conv.hebYear : 0,
            adarPreference: defaultAdar,
            enableMilestones: true,
            email: gc.email,
            phone: gc.phone,
            notes: 'יובא מ-Google Contacts',
          });
        }
        if (eventPayloads.length > 0) {
          bdayImported = await onImportBirthdaysAsEvents(eventPayloads);
        }
      }

      showToast(
        `ייבוא הושלם: ${res.added} נוספו, ${res.updated} עודכנו${
          bdayImported > 0 ? ` · ${bdayImported} ימי הולדת נוספו לרשימה` : ''
        }`
      );
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'שגיאה בשמירת אנשי הקשר');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isImporting) onClose();
      }}
    >
      <div className="w-full max-w-2xl surface-modal rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h3 className="text-lg font-bold font-display text-purple-950 dark:text-amber-50">
            ייבוא אנשי קשר מחשבון Google
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {!isSignedIn && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-700/30 text-xs text-amber-900 dark:text-amber-200">
              הערה: במצב אופליין אנשי הקשר שייובאו יישמרו בדפדפן המקומי שלך.
            </div>
          )}

          {isFetching ? (
            <div className="py-10 text-center text-sm text-purple-900 dark:text-amber-200 flex items-center justify-center gap-2">
              <RefreshCw size={16} className="animate-spin" />
              <span>טוען תגיות ואנשי קשר מ-Google...</span>
            </div>
          ) : displayError ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {displayError}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="royal-cta-btn px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
                >
                  נסה שוב
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFallbackFileImport();
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#f4ecdc] dark:bg-[#24133e] text-purple-950 dark:text-amber-100 cursor-pointer"
                >
                  ייבא מקובץ Google CSV / vCard במקום
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                    סנן לפי תגית (קבוצה) ב-Google Contacts
                  </label>
                  <select
                    value={selectedGoogleGroup}
                    onChange={(e) => handleGroupSelectionChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                  >
                    <option value="ALL">כל אנשי הקשר ({googleContacts.length})</option>
                    {groups.map((g) => (
                      <option key={g.resourceName} value={g.resourceName}>
                        {g.formattedName} ({g.memberCount})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between text-xs text-stone-600 dark:text-purple-200/80 bg-[#f7f1e3] dark:bg-[#1e1133] px-3 py-2 rounded-lg">
                  <span>
                    נבחרו: {selectedGoogleResources.size} מתוך {visibleGoogleContacts.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedGoogleResources.size === visibleGoogleContacts.length) {
                        setSelectedGoogleResources(new Set());
                      } else {
                        setSelectedGoogleResources(
                          new Set(visibleGoogleContacts.map((c) => c.resourceName))
                        );
                      }
                    }}
                    className="text-purple-900 dark:text-amber-300 font-semibold hover:underline cursor-pointer"
                  >
                    {selectedGoogleResources.size === visibleGoogleContacts.length
                      ? 'נקה הכל'
                      : 'בחר הכל'}
                  </button>
                </div>
              </div>

              {onImportBirthdaysAsEvents && activeList && (
                <label className="flex items-center gap-2 text-xs text-purple-950 dark:text-amber-100 p-3 rounded-xl surface-inset cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoImportBirthdays}
                    onChange={(e) => setAlsoImportBirthdays(e.target.checked)}
                    className="rounded accent-purple-800"
                  />
                  <span>
                    אם קיים תאריך לידה ב-Google Contacts — הוסף אותו אוטומטית לרשימה "
                    {activeList.name}"
                  </span>
                </label>
              )}

              <div className="max-h-72 overflow-y-auto border border-amber-800/20 dark:border-amber-400/20 rounded-xl divide-y divide-amber-800/10 dark:divide-amber-400/10">
                {visibleGoogleContacts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-stone-500">
                    אין אנשי קשר בתגית זו.
                  </div>
                ) : (
                  visibleGoogleContacts.map((gc) => {
                    const checked = selectedGoogleResources.has(gc.resourceName);
                    const existing = findMatchingLocalContact(localContacts, gc);
                    return (
                      <label
                        key={gc.resourceName}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-amber-50/60 dark:hover:bg-purple-900/25 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedGoogleResources((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(gc.resourceName);
                                else next.delete(gc.resourceName);
                                return next;
                              });
                            }}
                            className="rounded accent-purple-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-purple-950 dark:text-amber-50 truncate">
                              {gc.firstName} {gc.lastName}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-purple-200/70 truncate">
                              {[gc.email, gc.phone].filter(Boolean).join(' · ') || 'ללא פרטים'}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                            existing
                              ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
                              : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                          }`}
                        >
                          {existing ? 'יעודכן' : 'חדש'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {!isFetching && !displayError && (
          <div className="px-6 py-3.5 border-t border-amber-800/20 dark:border-amber-400/20 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 cursor-pointer"
            >
              סגור
            </button>
            <button
              type="button"
              disabled={isImporting || selectedGoogleResources.size === 0}
              onClick={() => void handleConfirm()}
              className="royal-cta-btn px-5 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
            >
              {isImporting
                ? 'מייבא...'
                : `ייבא ${selectedGoogleResources.size} אנשי קשר`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
