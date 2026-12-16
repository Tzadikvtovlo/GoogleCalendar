import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Download,
  GitMerge,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  ContactDoc,
  EventListDoc,
  HebrewEventDoc,
} from '../types/calendar';
import { authorizeContactsToken } from '../lib/firebase';
import { ContactPayloadInput } from '../lib/firestoreService';
import { findDuplicateContactGroups } from '../lib/hebrewEngine';
import { DuplicatesModal } from './DuplicatesModal';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalEscape } from '../lib/useModalEffects';
import {
  GoogleContactGroup,
  GoogleImportedContact,
  downloadTextFile,
  fetchGoogleContacts,
  generateGoogleContactsCsv,
  generateVCardContent,
  parseGoogleCsvFile,
  parseVCardFile,
} from '../lib/googleContactsSync';
import {
  GoogleContactsImportModal,
  findMatchingLocalContact,
} from './GoogleContactsImportModal';
import { GoogleContactsExportModal } from './GoogleContactsExportModal';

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

  // Google Contacts Export Modal
  const [googleExportOpen, setGoogleExportOpen] = useState(false);

  const [contactPendingDelete, setContactPendingDelete] = useState<{
    contact: ContactDoc;
    linkedCount: number;
  } | null>(null);
  const [isDeletingContact, setIsDeletingContact] = useState(false);

  useModalEscape(isFormOpen, () => setIsFormOpen(false), isSaving);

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

  const handleOpenGoogleImport = async () => {
    setGoogleImportOpen(true);
    setGoogleError('');
    setIsFetchingGoogle(true);
    try {
      const token = await authorizeContactsToken('read');
      const data = await fetchGoogleContacts(token);
      setGoogleGroups(data.groups);
      setGoogleContacts(data.contacts);
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'שגיאה בהתחברות לאנשי הקשר של Google'
      );
    } finally {
      setIsFetchingGoogle(false);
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
        const existing = findMatchingLocalContact(contacts, item);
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
              onClick={() => setGoogleExportOpen(true)}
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

      <GoogleContactsImportModal
        open={googleImportOpen}
        isFetching={isFetchingGoogle}
        error={googleError}
        groups={googleGroups}
        googleContacts={googleContacts}
        localContacts={contacts}
        events={events}
        activeList={activeList}
        isSignedIn={isSignedIn}
        onRetry={() => void handleOpenGoogleImport()}
        onFallbackFileImport={() => fileInputRef.current?.click()}
        onClose={() => setGoogleImportOpen(false)}
        onBulkUpsertContacts={onBulkUpsertContacts}
        onImportBirthdaysAsEvents={onImportBirthdaysAsEvents}
        showToast={showToast}
      />

      <GoogleContactsExportModal
        open={googleExportOpen}
        contacts={contacts}
        filteredContacts={filteredContacts}
        onClose={() => setGoogleExportOpen(false)}
        onBulkUpsertContacts={onBulkUpsertContacts}
        showToast={showToast}
      />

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
