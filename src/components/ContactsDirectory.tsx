import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Download,
  GitMerge,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AdarPreference,
  ContactDoc,
  EventListDoc,
  HebrewEventDoc,
} from '../types/calendar';
import { authorizeContactsToken } from '../lib/firebase';
import { ContactPayloadInput } from '../lib/firestoreService';
import { convertGregorianToHebrew, findDuplicateContactGroups } from '../lib/hebrewEngine';
import { DuplicatesModal } from './DuplicatesModal';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalEscape } from '../lib/useModalEffects';
import {
  GoogleContactGroup,
  GoogleImportedContact,
  downloadTextFile,
  exportContactsToGoogle,
  fetchGoogleContacts,
  generateGoogleContactsCsv,
  generateVCardContent,
  parseGoogleCsvFile,
  parseVCardFile,
} from '../lib/googleContactsSync';

interface ContactsDirectoryProps {
  contacts: ContactDoc[];
  events: HebrewEventDoc[];
  activeList: EventListDoc | null;
  isSignedIn: boolean;
  onAddContact: (input: ContactPayloadInput) => Promise<string>;
  onUpdateContact: (contactId: string, input: ContactPayloadInput) => Promise<void>;
  onDeleteContact: (contactId: string) => Promise<void>;
  onBulkUpsertContacts: (
    toCreate: ContactPayloadInput[],
    toUpdate?: Array<{ id: string; data: ContactPayloadInput }>
  ) => Promise<{ added: number; updated: number }>;
  onImportBirthdaysAsEvents?: (
    items: Array<
      Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
    >
  ) => Promise<number>;
  onCreateEventForContact: (contact: ContactDoc) => void;
  onMergeDuplicateContact?: (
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
  showToast: (msg: string) => void;
}

export const ContactsDirectory: React.FC<ContactsDirectoryProps> = ({
  contacts,
  events,
  activeList,
  isSignedIn,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onBulkUpsertContacts,
  onImportBirthdaysAsEvents,
  onCreateEventForContact,
  onMergeDuplicateContact,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDupModalOpen, setIsDupModalOpen] = useState(false);
  const duplicateGroupsCount = useMemo(
    () => findDuplicateContactGroups(contacts).length,
    [contacts]
  );
  const [tagFilter, setTagFilter] = useState<string>('ALL');

  // Add/Edit Contact Modal
  const [editingContact, setEditingContact] = useState<ContactDoc | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Google Contacts Import Modal
  const [googleImportOpen, setGoogleImportOpen] = useState(false);
  const [isFetchingGoogle, setIsFetchingGoogle] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [googleGroups, setGoogleGroups] = useState<GoogleContactGroup[]>([]);
  const [googleContacts, setGoogleContacts] = useState<GoogleImportedContact[]>([]);
  const [selectedGoogleGroup, setSelectedGoogleGroup] = useState<string>('ALL');
  const [selectedGoogleResources, setSelectedGoogleResources] = useState<Set<string>>(
    new Set()
  );
  const [alsoImportBirthdays, setAlsoImportBirthdays] = useState(false);
  const [isImportingGoogle, setIsImportingGoogle] = useState(false);

  // Google Contacts Export Modal
  const [googleExportOpen, setGoogleExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [exportGroupLabel, setExportGroupLabel] = useState('Luach Ivri');
  const [isExportingGoogle, setIsExportingGoogle] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [exportError, setExportError] = useState('');

  const [contactPendingDelete, setContactPendingDelete] = useState<{
    contact: ContactDoc;
    linkedCount: number;
  } | null>(null);
  const [isDeletingContact, setIsDeletingContact] = useState(false);

  useModalEscape(isFormOpen, () => setIsFormOpen(false), isSaving);
  useModalEscape(googleImportOpen, () => setGoogleImportOpen(false), isImportingGoogle);
  useModalEscape(googleExportOpen, () => setGoogleExportOpen(false), isExportingGoogle);

  // File import ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of contacts) {
      for (const t of c.tags || []) {
        const clean = t.trim();
        if (clean) map.set(clean, (map.get(clean) || 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'he'));
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (tagFilter !== 'ALL' && !(c.tags || []).includes(tagFilter)) return false;
      if (!q) return true;
      const full = `${c.firstName} ${c.lastName} ${c.email} ${c.phone} ${(c.tags || []).join(' ')} ${c.notes}`.toLowerCase();
      return full.includes(q);
    });
  }, [contacts, tagFilter, searchQuery]);

  const linkedEventCountByContact = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of contacts) {
      const fullName = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
      let count = 0;
      for (const ev of events) {
        if (ev.contactId === c.id) {
          count++;
        } else if (!ev.contactId && fullName) {
          const evName = `${ev.firstName} ${ev.lastName}`.trim().toLowerCase();
          if (evName === fullName) count++;
        }
      }
      counts.set(c.id, count);
    }
    return counts;
  }, [contacts, events]);

  const kpis = useMemo(() => {
    return {
      total: contacts.length,
      withEmail: contacts.filter((c) => Boolean(c.email?.trim())).length,
      withPhone: contacts.filter((c) => Boolean(c.phone?.trim())).length,
      fromGoogle: contacts.filter((c) => Boolean(c.googleResourceName)).length,
    };
  }, [contacts]);

  const openAddForm = () => {
    setEditingContact(null);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setTagsText(tagFilter !== 'ALL' ? tagFilter : '');
    setNotes('');
    setIsFormOpen(true);
  };

  const openEditForm = (c: ContactDoc) => {
    setEditingContact(c);
    setFirstName(c.firstName);
    setLastName(c.lastName);
    setEmail(c.email);
    setPhone(c.phone);
    setTagsText((c.tags || []).join(', '));
    setNotes(c.notes || '');
    setIsFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() && !lastName.trim()) {
      showToast('נא להזין לפחות שם פרטי או שם משפחה');
      return;
    }
    const parsedTags = Array.from(
      new Set(
        tagsText
          .split(/[,;]/)
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );
    const payload: ContactPayloadInput = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      tags: parsedTags,
      notes: notes.trim(),
      ...(editingContact?.googleResourceName
        ? {
            googleResourceName: editingContact.googleResourceName,
            googleEtag: editingContact.googleEtag || '',
          }
        : {}),
    };
    setIsSaving(true);
    try {
      if (editingContact) {
        await onUpdateContact(editingContact.id, payload);
        showToast('איש הקשר עודכן');
      } else {
        await onAddContact(payload);
        showToast('איש הקשר נוסף בהצלחה');
      }
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  // Find matching local contact by resourceName, email, or exact full name
  const findExistingMatch = (incoming: {
    resourceName?: string;
    email?: string;
    phone?: string;
    firstName: string;
    lastName: string;
  }): ContactDoc | undefined => {
    if (incoming.resourceName) {
      const byRes = contacts.find((c) => c.googleResourceName === incoming.resourceName);
      if (byRes) return byRes;
    }
    const cleanEmail = (incoming.email || '').trim().toLowerCase();
    if (cleanEmail) {
      const byEmail = contacts.find((c) => c.email.trim().toLowerCase() === cleanEmail);
      if (byEmail) return byEmail;
    }
    const cleanFull = `${incoming.firstName} ${incoming.lastName}`.trim().toLowerCase();
    if (cleanFull) {
      return contacts.find(
        (c) => `${c.firstName} ${c.lastName}`.trim().toLowerCase() === cleanFull
      );
    }
    return undefined;
  };

  const handleOpenGoogleImport = async () => {
    setGoogleImportOpen(true);
    setGoogleError('');
    setIsFetchingGoogle(true);
    try {
      const token = await authorizeContactsToken('read');
      const data = await fetchGoogleContacts(token);
      setGoogleGroups(data.groups);
      setGoogleContacts(data.contacts);
      setSelectedGoogleGroup('ALL');
      setSelectedGoogleResources(new Set(data.contacts.map((c) => c.resourceName)));
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'שגיאה בהתחברות לאנשי הקשר של Google'
      );
    } finally {
      setIsFetchingGoogle(false);
    }
  };

  const visibleGoogleContacts = useMemo(() => {
    if (selectedGoogleGroup === 'ALL') return googleContacts;
    return googleContacts.filter((c) =>
      c.groupResourceNames.includes(selectedGoogleGroup)
    );
  }, [googleContacts, selectedGoogleGroup]);

  const handleGroupSelectionChange = (groupRes: string) => {
    setSelectedGoogleGroup(groupRes);
    const matching =
      groupRes === 'ALL'
        ? googleContacts
        : googleContacts.filter((c) => c.groupResourceNames.includes(groupRes));
    setSelectedGoogleResources(new Set(matching.map((c) => c.resourceName)));
  };

  const handleConfirmGoogleImport = async () => {
    const picked = visibleGoogleContacts.filter((c) =>
      selectedGoogleResources.has(c.resourceName)
    );
    if (picked.length === 0) return;

    setIsImportingGoogle(true);
    try {
      const toCreate: ContactPayloadInput[] = [];
      const toUpdate: Array<{ id: string; data: ContactPayloadInput }> = [];

      for (const gc of picked) {
        const existing = findExistingMatch(gc);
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
      setGoogleImportOpen(false);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'שגיאה בשמירת אנשי הקשר');
    } finally {
      setIsImportingGoogle(false);
    }
  };

  const handleConfirmGoogleExport = async () => {
    const targetList = exportScope === 'filtered' ? filteredContacts : contacts;
    if (targetList.length === 0) return;

    setExportError('');
    setIsExportingGoogle(true);
    setExportProgress({ done: 0, total: targetList.length });
    try {
      const token = await authorizeContactsToken('write');
      const result = await exportContactsToGoogle({
        accessToken: token,
        contacts: targetList,
        targetGroupName: exportGroupLabel.trim() || undefined,
        onProgress: (done, total) => setExportProgress({ done, total }),
      });

      if (result.updatedRefs.length > 0) {
        const toUpdate: Array<{ id: string; data: ContactPayloadInput }> = [];
        for (const ref of result.updatedRefs) {
          const orig = targetList.find((c) => c.id === ref.id);
          if (!orig) continue;
          toUpdate.push({
            id: orig.id,
            data: {
              firstName: orig.firstName,
              lastName: orig.lastName,
              email: orig.email,
              phone: orig.phone,
              tags:
                exportGroupLabel.trim() && !orig.tags.includes(exportGroupLabel.trim())
                  ? [...orig.tags, exportGroupLabel.trim()]
                  : orig.tags,
              notes: orig.notes,
              googleResourceName: ref.googleResourceName,
              googleEtag: ref.googleEtag,
            },
          });
        }
        if (toUpdate.length > 0) {
          await onBulkUpsertContacts([], toUpdate);
        }
      }

      showToast(
        `ייצוא ל-Google Contacts הושלם: ${result.created} נוצרו, ${result.updated} עודכנו`
      );
      setGoogleExportOpen(false);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'שגיאה בייצוא ל-Google Contacts');
    } finally {
      setIsExportingGoogle(false);
      setExportProgress(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const lowerName = file.name.toLowerCase();
      const parsed = lowerName.endsWith('.vcf')
        ? parseVCardFile(text)
        : parseGoogleCsvFile(text);
      if (parsed.length === 0) {
        showToast('לא נמצאו אנשי קשר תקינים בקובץ שנבחר');
        return;
      }
      const toCreate: ContactPayloadInput[] = [];
      const toUpdate: Array<{ id: string; data: ContactPayloadInput }> = [];
      for (const item of parsed) {
        const existing = findExistingMatch(item);
        if (existing) {
          toUpdate.push({
            id: existing.id,
            data: {
              ...item,
              tags: Array.from(new Set([...(existing.tags || []), ...item.tags])),
              email: item.email || existing.email,
              phone: item.phone || existing.phone,
              notes: item.notes || existing.notes,
              googleResourceName: existing.googleResourceName,
              googleEtag: existing.googleEtag,
            },
          });
        } else {
          toCreate.push(item);
        }
      }
      const res = await onBulkUpsertContacts(toCreate, toUpdate);
      showToast(`יובאו מהקובץ: ${res.added} חדשים, ${res.updated} עודכנו`);
    } catch {
      showToast('שגיאה בקריאת קובץ אנשי הקשר');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-display text-purple-950 dark:text-[#fef9eb] flex items-center gap-2">
              <Users size={20} className="text-amber-700 dark:text-amber-400" />
              <span>ניהול אנשי קשר וסנכרון</span>
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-purple-200/75 mt-1">
              נהלו מספרי טלפון וכתובות מייל במקביל לרשימות — לשילוב אוטומטי בברכות ובתבניות היומן (
              <code className="px-1 py-0.5 rounded bg-amber-100/70 dark:bg-purple-900/50 text-[11px]">
                {'{{כתובת מייל}}'}
              </code>
              {' / '}
              <code className="px-1 py-0.5 rounded bg-amber-100/70 dark:bg-purple-900/50 text-[11px]">
                {'{{טלפון}}'}
              </code>
              ).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenGoogleImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/40 cursor-pointer"
            >
              <Download size={14} />
              <span>ייבוא מ-Google Contacts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExportError('');
                setGoogleExportOpen(true);
              }}
              disabled={contacts.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fffdf8] dark:bg-[#1d1033] text-purple-950 dark:text-amber-100 hover:bg-amber-50/70 dark:hover:bg-purple-900/40 cursor-pointer disabled:opacity-45"
            >
              <Upload size={14} />
              <span>ייצוא ל-Google Contacts</span>
            </button>
            <button
              type="button"
              onClick={openAddForm}
              className="royal-cta-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
            >
              <Plus size={15} />
              <span>הוסף איש קשר</span>
            </button>
          </div>
        </div>

        {/* KPIs + Quick Offline File Tools */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-amber-800/15 dark:border-amber-400/15">
          <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600 dark:text-purple-200/80">
            <span>
              סה״כ אנשי קשר:{' '}
              <strong className="font-mono-num text-purple-950 dark:text-amber-100">
                {kpis.total}
              </strong>
            </span>
            <span>
              עם מייל:{' '}
              <strong className="font-mono-num text-purple-950 dark:text-amber-100">
                {kpis.withEmail}
              </strong>
            </span>
            <span>
              עם טלפון:{' '}
              <strong className="font-mono-num text-purple-950 dark:text-amber-100">
                {kpis.withPhone}
              </strong>
            </span>
            {kpis.fromGoogle > 0 && (
              <span>
                מסונכרנים לגוגל:{' '}
                <strong className="font-mono-num text-emerald-700 dark:text-emerald-300">
                  {kpis.fromGoogle}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".vcf,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#f4ecdc] dark:bg-[#24133e] text-purple-950 dark:text-amber-100 hover:bg-[#eadcc3] dark:hover:bg-[#311a52] cursor-pointer"
            >
              <Upload size={12} />
              <span>ייבוא מקובץ VCF / CSV</span>
            </button>
            <button
              type="button"
              disabled={filteredContacts.length === 0}
              onClick={() =>
                downloadTextFile(
                  'luach-ivri-contacts.vcf',
                  generateVCardContent(filteredContacts),
                  'text/vcard;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#f4ecdc] dark:bg-[#24133e] text-purple-950 dark:text-amber-100 hover:bg-[#eadcc3] dark:hover:bg-[#311a52] cursor-pointer disabled:opacity-45"
            >
              <Download size={12} />
              <span>הורד vCard (.vcf)</span>
            </button>
            <button
              type="button"
              disabled={filteredContacts.length === 0}
              onClick={() =>
                downloadTextFile(
                  'google-contacts.csv',
                  generateGoogleContactsCsv(filteredContacts),
                  'text/csv;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#f4ecdc] dark:bg-[#24133e] text-purple-950 dark:text-amber-100 hover:bg-[#eadcc3] dark:hover:bg-[#311a52] cursor-pointer disabled:opacity-45"
            >
              <Download size={12} />
              <span>הורד CSV לגוגל</span>
            </button>
            {onMergeDuplicateContact && contacts.length > 1 && (
              <button
                type="button"
                onClick={() => setIsDupModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#f4ecdc] dark:bg-[#24133e] text-purple-950 dark:text-amber-100 hover:bg-[#eadcc3] dark:hover:bg-[#311a52] cursor-pointer"
              >
                <GitMerge size={12} />
                <span>
                  איתור כפילויות
                  {duplicateGroupsCount > 0 ? ` (${duplicateGroupsCount})` : ''}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Tag Filters */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חיפוש לפי שם, מייל, טלפון או תגית..."
              className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm rounded-xl border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setTagFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                tagFilter === 'ALL'
                  ? 'royal-cta-btn'
                  : 'bg-[#f4ecdc] dark:bg-[#24133e] text-stone-700 dark:text-purple-200'
              }`}
            >
              הכל ({contacts.length})
            </button>
            {allTags.map(([tagName, count]) => (
              <button
                key={tagName}
                type="button"
                onClick={() => setTagFilter(tagName)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                  tagFilter === tagName
                    ? 'royal-cta-btn'
                    : 'bg-[#f4ecdc] dark:bg-[#24133e] text-stone-700 dark:text-purple-200'
                }`}
              >
                <Tag size={11} />
                <span>
                  {tagName} ({count})
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contacts List */}
      {filteredContacts.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-3">
          <Users size={28} className="mx-auto text-amber-700/60 dark:text-amber-300/60" />
          <div className="text-sm font-semibold text-purple-950 dark:text-amber-100">
            {contacts.length === 0
              ? 'רשימת אנשי הקשר ריקה עדיין'
              : 'לא נמצאו אנשי קשר התואמים לחיפוש'}
          </div>
          <p className="text-xs text-stone-600 dark:text-purple-200/75 max-w-md mx-auto">
            ניתן להוסיף אנשי קשר ידנית או לייבא אותם מחשבון Google לפי תגית (קבוצה) בלחיצה אחת.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredContacts.map((c) => {
            const linkedCount = linkedEventCountByContact.get(c.id) || 0;
            const fullName = `${c.firstName} ${c.lastName}`.trim();
            return (
              <div
                key={c.id}
                className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-purple-950 dark:text-amber-50 truncate">
                      {fullName}
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs text-stone-600 dark:text-purple-200/80">
                      {c.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail size={12} className="text-amber-700 dark:text-amber-300 shrink-0" />
                          <a
                            href={`mailto:${encodeURIComponent(c.email)}`}
                            dir="ltr"
                            className="hover:underline truncate"
                          >
                            {c.email}
                          </a>
                        </div>
                      )}
                      {c.phone && (
                        <div className="flex items-center gap-2">
                          <Phone size={12} className="text-amber-700 dark:text-amber-300 shrink-0" />
                          <a href={`tel:${c.phone}`} dir="ltr" className="hover:underline">
                            {c.phone}
                          </a>
                          <a
                            href={`sms:${c.phone}`}
                            title="שלח SMS"
                            className="inline-flex items-center gap-0.5 text-[11px] text-purple-800 dark:text-amber-300 hover:underline"
                          >
                            <MessageSquare size={11} />
                            <span>SMS</span>
                          </a>
                        </div>
                      )}
                      {c.notes && (
                        <div className="text-[11px] text-stone-500 dark:text-purple-200/65 line-clamp-1">
                          {c.notes}
                        </div>
                      )}
                    </div>
                    {(c.tags?.length > 0 || linkedCount > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {c.tags.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-amber-100/80 dark:bg-amber-900/35 text-amber-900 dark:text-amber-200"
                          >
                            {t}
                          </span>
                        ))}
                        {linkedCount > 0 && (
                          <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-purple-100 dark:bg-purple-900/45 text-purple-900 dark:text-purple-200">
                            {linkedCount} אירועים מקושרים
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCreateEventForContact(c)}
                      title="צור אירוע לאיש קשר זה"
                      className="p-1.5 rounded-lg text-purple-800 dark:text-amber-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 cursor-pointer"
                    >
                      <CalendarPlus size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(c)}
                      title="ערוך"
                      className="p-1.5 rounded-lg text-stone-600 dark:text-purple-200 hover:bg-stone-100 dark:hover:bg-purple-900/40 cursor-pointer"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setContactPendingDelete({
                          contact: c,
                          linkedCount,
                        })
                      }
                      title="מחק"
                      className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Contact Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) setIsFormOpen(false);
          }}
        >
          <div className="w-full max-w-md surface-modal rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
              <h3 className="text-base font-bold font-display text-purple-950 dark:text-amber-50">
                {editingContact ? 'עריכת איש קשר' : 'הוספת איש קשר חדש'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                    שם פרטי
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                    שם משפחה
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  כתובת מייל
                </label>
                <input
                  type="email"
                  dir="ltr"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  טלפון
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="050-1234567"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  תגיות (מופרדות בפסיק)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="משפחה, קהילה, עבודה"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  הערות
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 hover:bg-stone-100 dark:hover:bg-purple-900/40 cursor-pointer"
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="royal-cta-btn px-5 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'שומר...' : 'שמור איש קשר'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Google Contacts Import Modal */}
      {googleImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isImportingGoogle) setGoogleImportOpen(false);
          }}
        >
          <div className="w-full max-w-2xl surface-modal rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
              <h3 className="text-lg font-bold font-display text-purple-950 dark:text-amber-50">
                ייבוא אנשי קשר מחשבון Google
              </h3>
              <button
                type="button"
                onClick={() => setGoogleImportOpen(false)}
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

              {isFetchingGoogle ? (
                <div className="py-10 text-center text-sm text-purple-900 dark:text-amber-200 flex items-center justify-center gap-2">
                  <RefreshCw size={16} className="animate-spin" />
                  <span>טוען תגיות ואנשי קשר מ-Google...</span>
                </div>
              ) : googleError ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                    {googleError}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenGoogleImport()}
                      className="royal-cta-btn px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      נסה שוב
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGoogleImportOpen(false);
                        fileInputRef.current?.click();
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
                        <option value="ALL">
                          כל אנשי הקשר ({googleContacts.length})
                        </option>
                        {googleGroups.map((g) => (
                          <option key={g.resourceName} value={g.resourceName}>
                            {g.formattedName} ({g.memberCount})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between text-xs text-stone-600 dark:text-purple-200/80 bg-[#f7f1e3] dark:bg-[#1e1133] px-3 py-2 rounded-lg">
                      <span>נבחרו: {selectedGoogleResources.size} מתוך {visibleGoogleContacts.length}</span>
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
                        אם קיים תאריך לידה ב-Google Contacts — הוסף אותו אוטומטית לרשימה "{activeList.name}"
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
                        const existing = findExistingMatch(gc);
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

            {!isFetchingGoogle && !googleError && (
              <div className="px-6 py-3.5 border-t border-amber-800/20 dark:border-amber-400/20 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGoogleImportOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 cursor-pointer"
                >
                  סגור
                </button>
                <button
                  type="button"
                  disabled={isImportingGoogle || selectedGoogleResources.size === 0}
                  onClick={() => void handleConfirmGoogleImport()}
                  className="royal-cta-btn px-5 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isImportingGoogle
                    ? 'מייבא...'
                    : `ייבא ${selectedGoogleResources.size} אנשי קשר`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Google Contacts Export Modal */}
      {googleExportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isExportingGoogle) setGoogleExportOpen(false);
          }}
        >
          <div className="w-full max-w-md surface-modal rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
              <h3 className="text-base font-bold font-display text-purple-950 dark:text-amber-50">
                ייצוא ישיר ל-Google Contacts
              </h3>
              <button
                type="button"
                onClick={() => setGoogleExportOpen(false)}
                className="p-1 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-stone-600 dark:text-purple-200/80">
                ניתן ליצור או לעדכן ישירות אנשי קשר בחשבון Google שלך (כולל שיוך לתגית ייעודית), או להוריד קובץ vCard/CSV לייבוא ידני.
              </p>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200">
                  אילו אנשי קשר לייצא?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setExportScope('all')}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                      exportScope === 'all'
                        ? 'royal-cta-btn border-transparent'
                        : 'border-amber-800/25 dark:border-amber-400/25 text-stone-700 dark:text-purple-200'
                    }`}
                  >
                    כל אנשי הקשר ({contacts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportScope('filtered')}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                      exportScope === 'filtered'
                        ? 'royal-cta-btn border-transparent'
                        : 'border-amber-800/25 dark:border-amber-400/25 text-stone-700 dark:text-purple-200'
                    }`}
                  >
                    הסינון הנוכחי ({filteredContacts.length})
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
                  שייך לתגית (Label) ב-Google Contacts (אופציונלי)
                </label>
                <input
                  type="text"
                  value={exportGroupLabel}
                  onChange={(e) => setExportGroupLabel(e.target.value)}
                  placeholder="למשל: Luach Ivri"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
                />
              </div>

              {exportProgress && (
                <div className="text-xs text-purple-900 dark:text-amber-200 flex items-center gap-2">
                  <Check size={14} />
                  <span>
                    מייצא {exportProgress.done} מתוך {exportProgress.total}...
                  </span>
                </div>
              )}

              {exportError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {exportError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
                <button
                  type="button"
                  onClick={() => {
                    const listToExport =
                      exportScope === 'filtered' ? filteredContacts : contacts;
                    downloadTextFile(
                      'luach-ivri-contacts.vcf',
                      generateVCardContent(listToExport),
                      'text/vcard;charset=utf-8'
                    );
                  }}
                  className="text-xs font-medium text-purple-900 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  הורד כקובץ vCard במקום
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGoogleExportOpen(false)}
                    className="px-3 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 cursor-pointer"
                  >
                    ביטול
                  </button>
                  <button
                    type="button"
                    disabled={isExportingGoogle}
                    onClick={() => void handleConfirmGoogleExport()}
                    className="royal-cta-btn px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {isExportingGoogle ? 'מייצא...' : 'ייצא עכשיו ל-Google'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <DuplicatesModal
        open={isDupModalOpen}
        mode="contacts"
        contacts={contacts}
        onMergeContactGroup={onMergeDuplicateContact}
        onClose={() => setIsDupModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(contactPendingDelete)}
        title="מחיקת איש קשר"
        description={
          contactPendingDelete
            ? `האם למחוק את איש הקשר "${
                [contactPendingDelete.contact.firstName, contactPendingDelete.contact.lastName]
                  .filter(Boolean)
                  .join(' ') || contactPendingDelete.contact.email || 'ללא שם'
              }"?` +
              (contactPendingDelete.linkedCount > 0
                ? ` שים לב: לאיש קשר זה מקושרים ${contactPendingDelete.linkedCount} אירועים ברשימה הפעילה — הקישור יוסר מהם אוטומטית.`
                : '')
            : ''
        }
        confirmLabel="מחק איש קשר"
        variant="danger"
        isBusy={isDeletingContact}
        onCancel={() => {
          if (!isDeletingContact) setContactPendingDelete(null);
        }}
        onConfirm={() => {
          if (!contactPendingDelete) return;
          const targetId = contactPendingDelete.contact.id;
          setIsDeletingContact(true);
          void onDeleteContact(targetId).finally(() => {
            setIsDeletingContact(false);
            setContactPendingDelete(null);
          });
        }}
      />
    </div>
  );
};
