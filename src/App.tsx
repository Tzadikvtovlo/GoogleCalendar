import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { months } from '@hebcal/hdate';
import {
  AdarPreference,
  ContactDoc,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TEMPLATES,
  EventListDoc,
  EventSubmissionDoc,
  EventTemplates,
  EventType,
  HebrewEventDoc,
  MilestoneSettings,
  ReminderSettings,
} from './types/calendar';
import {
  initAuthListener,
  logoutUser,
  signInWithGoogle,
} from './lib/firebase';
import {
  ContactPayloadInput,
  addHebrewEvent,
  addUserContact,
  bulkImportEvents,
  bulkTransferEvents,
  bulkUpdateEventsType,
  bulkUpsertUserContacts,
  createEventList,
  deleteEventList,
  deleteHebrewEvent,
  deleteUserContact,
  ensureUserProfile,
  fetchSharedListPublic,
  subscribeListEvents,
  subscribeShareSubmissions,
  subscribeUserContacts,
  subscribeUserLists,
  syncSharedListSnapshot,
  updateHebrewEvent,
  updateListCalendarSync,
  updateListSettings,
  updateSubmissionStatus,
  updateUserContact,
  updateUserTheme,
} from './lib/firestoreService';
import {
  computeAllUpcomingOccurrences,
  computeListSyncSignature,
} from './lib/hebrewEngine';
import { downloadIcsFile, generateIcsContent } from './lib/icsGenerator';
import { exportEventsToExcel } from './lib/excelExport';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, Header } from './components/Header';
import { ListSidebar } from './components/ListSidebar';
import { EventsTable } from './components/EventsTable';
import { EventModal } from './components/EventModal';
import { ExcelImportBatch, ExcelImportModal } from './components/ExcelImportModal';
import {
  CalendarImportExecution,
  CalendarImportModal,
  CalendarImportTab,
} from './components/CalendarImportModal';
import { TemplatesStudio } from './components/TemplatesStudio';
import { TimelineDisplayPage } from './components/TimelineDisplayPage';
import { ListSettingsModal } from './components/ListSettingsModal';
import { ShareModal } from './components/ShareModal';
import { GoogleSyncModal } from './components/GoogleSyncModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LandingScreen } from './components/LandingScreen';
import { PrivacyPolicyModal, PrivacyPolicyPage } from './components/PrivacyPolicy';
import { ContactsDirectory } from './components/ContactsDirectory';
import { SubmissionModal } from './components/SubmissionModal';
import { SubmissionsInboxModal } from './components/SubmissionsInboxModal';

const OFFLINE_LISTS_KEY = 'luach_ivri_offline_lists_v1';
const OFFLINE_EVENTS_KEY = 'luach_ivri_offline_events_v1';
const OFFLINE_CONTACTS_KEY = 'luach_ivri_offline_contacts_v1';

const DEMO_LIST: EventListDoc = {
  id: 'offline_list_default',
  ownerId: 'offline',
  name: 'רשימה מקומית (אופליין)',
  description: 'נשמרת במחשב שלך לעבודה מלאה גם ללא חיבור לאינטרנט',
  yearsAhead: 10,
  defaultAdarPreference: 'adar_b',
  milestones: { chalakah: true, batMitzvah: true, barMitzvah: true, yahrzeit11Months: true, roundYears: true },
  templates: DEFAULT_TEMPLATES,
  googleCalendarId: '',
  googleCalendarSummary: '',
  lastSyncedIso: '',
  lastSyncedHash: '',
  reminderSettings: DEFAULT_REMINDER_SETTINGS,
  shareEnabled: false,
  shareId: '',
};

const DEMO_EVENTS: HebrewEventDoc[] = [
  {
    id: 'demo_1',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'יוסי',
    lastName: 'כהן',
    eventType: 'birthday',
    gender: 'male',
    sourceCalendar: 'gregorian',
    gregYear: 2014,
    gregMonth: 3,
    gregDay: 14,
    afterSunset: false,
    hebDay: 12,
    hebMonth: months.ADAR_II,
    hebYear: 5774,
    adarPreference: 'adar_b',
    enableMilestones: true,
    notes: 'עלייה לתורה',
  },
  {
    id: 'demo_2',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'נועה',
    lastName: 'ישראלי',
    eventType: 'birthday',
    gender: 'female',
    sourceCalendar: 'gregorian',
    gregYear: 2015,
    gregMonth: 1,
    gregDay: 30,
    afterSunset: true,
    hebDay: 11,
    hebMonth: months.SHVAT,
    hebYear: 5775,
    adarPreference: 'adar_b',
    enableMilestones: true,
    notes: '',
  },
  {
    id: 'demo_3',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'דוד ושרה',
    lastName: 'לוי',
    eventType: 'anniversary',
    gender: 'unspecified',
    sourceCalendar: 'hebrew',
    gregYear: 0,
    gregMonth: 0,
    gregDay: 0,
    afterSunset: false,
    hebDay: 15,
    hebMonth: months.AV,
    hebYear: 5772,
    adarPreference: 'adar_b',
    enableMilestones: false,
    notes: 'ט״ו באב',
  },
  {
    id: 'demo_4',
    listId: 'offline_list_default',
    ownerId: 'offline',
    firstName: 'אברהם בן יצחק',
    lastName: 'מזרחי',
    eventType: 'yahrzeit',
    gender: 'male',
    sourceCalendar: 'hebrew',
    gregYear: 0,
    gregMonth: 0,
    gregDay: 0,
    afterSunset: false,
    hebDay: 18,
    hebMonth: months.ADAR_I,
    hebYear: 5765,
    adarPreference: 'adar_a',
    enableMilestones: false,
    notes: 'סבא ז״ל',
  },
];

function loadOfflineLists(): EventListDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_LISTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as EventListDoc[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((l) => ({
          ...DEMO_LIST,
          ...l,
          milestones: {
            ...DEMO_LIST.milestones,
            ...(l.milestones || {}),
          },
          reminderSettings: {
            ...DEFAULT_REMINDER_SETTINGS,
            ...(l.reminderSettings || {}),
          },
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [DEMO_LIST];
}

function loadOfflineContacts(): ContactDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_CONTACTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ContactDoc[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function loadOfflineEvents(): HebrewEventDoc[] {
  try {
    const raw = localStorage.getItem(OFFLINE_EVENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HebrewEventDoc[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEMO_EVENTS;
}

function MainApp() {
  const shareParam = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('share');
  }, []);

  const privacyParam = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('privacy') === '1';
  }, []);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('luach_ivri_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('luach_ivri_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  // Shared public view state
  const [sharedData, setSharedData] = useState<{
    loading: boolean;
    notFound: boolean;
    list: EventListDoc | null;
    events: HebrewEventDoc[];
  }>({
    loading: Boolean(shareParam),
    notFound: false,
    list: null,
    events: [],
  });

  useEffect(() => {
    if (!shareParam) return;
    let active = true;
    fetchSharedListPublic(shareParam)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setSharedData({ loading: false, notFound: true, list: null, events: [] });
        } else {
          setSharedData({
            loading: false,
            notFound: false,
            list: res.list,
            events: res.events,
          });
        }
      })
      .catch(() => {
        if (active) {
          setSharedData({ loading: false, notFound: true, list: null, events: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [shareParam]);

  // Auth & Workspace State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const [lists, setLists] = useState<EventListDoc[]>([]);
  const [activeListId, setActiveListId] = useState<string>('');
  const [events, setEvents] = useState<HebrewEventDoc[]>([]);
  const [contacts, setContacts] = useState<ContactDoc[]>([]);
  const [submissions, setSubmissions] = useState<EventSubmissionDoc[]>([]);
  const [isLoadingLists, setIsLoadingLists] = useState(false);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const isBootstrappingDefaultListRef = useRef(false);

  // Local Demo Workspace state
  const [offlineLists, setOfflineLists] = useState<EventListDoc[]>(loadOfflineLists);
  const [offlineEvents, setOfflineEvents] = useState<HebrewEventDoc[]>(loadOfflineEvents);
  const [offlineContacts, setOfflineContacts] = useState<ContactDoc[]>(loadOfflineContacts);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_LISTS_KEY, JSON.stringify(offlineLists));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineLists]);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_EVENTS_KEY, JSON.stringify(offlineEvents));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineEvents]);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_CONTACTS_KEY, JSON.stringify(offlineContacts));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineContacts]);

  // UI Navigation & Modals
  const [activeView, setActiveView] = useState<AppView>('events');
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<HebrewEventDoc | null>(null);
  const [prefillContactForEvent, setPrefillContactForEvent] = useState<ContactDoc | null>(null);
  const [isSubmissionModalOpen, setIsSubmissionModalOpen] = useState(false);
  const [isSubmissionsInboxOpen, setIsSubmissionsInboxOpen] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [calendarImportState, setCalendarImportState] = useState<{
    open: boolean;
    tab: CalendarImportTab;
  }>({ open: false, tab: 'ics' });
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string>('');

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    details?: string[];
    confirmLabel: string;
    variant: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  // Listen to Firebase Auth
  useEffect(() => {
    if (shareParam || privacyParam) {
      setAuthReady(true);
      return;
    }
    const unsub = initAuthListener((u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        setDemoMode(false);
        ensureUserProfile({
          uid: u.uid,
          displayName: u.displayName || 'משתמש',
          email: u.email || '',
        })
          .then((profile) => {
            if (profile.theme === 'dark' || profile.theme === 'light') {
              setTheme(profile.theme);
            }
          })
          .catch(() => {});
      } else {
        setLists([]);
        setEvents([]);
        setContacts([]);
        setSubmissions([]);
        setActiveListId('');
      }
    });
    return unsub;
  }, [shareParam, privacyParam]);

  // Subscribe to user's Firestore lists
  useEffect(() => {
    if (!user) return;
    setIsLoadingLists(true);
    const unsub = subscribeUserLists(user.uid, (fetchedLists) => {
      setLists(fetchedLists);
      setIsLoadingLists(false);
      if (fetchedLists.length === 0 && !isBootstrappingDefaultListRef.current) {
        isBootstrappingDefaultListRef.current = true;
        createEventList(user.uid, {
          name: 'הרשימה שלי',
          description: 'ימי הולדת, נישואין ואירועים עבריים',
        })
          .then((created) => {
            setActiveListId(created.id);
          })
          .finally(() => {
            isBootstrappingDefaultListRef.current = false;
          });
      } else if (fetchedLists.length > 0) {
        setActiveListId((prev) =>
          fetchedLists.some((l) => l.id === prev) ? prev : fetchedLists[0].id
        );
      }
    });
    return unsub;
  }, [user]);

  // Subscribe to events of active list
  useEffect(() => {
    if (!user || !activeListId) {
      setEvents([]);
      return;
    }
    setIsLoadingEvents(true);
    const unsub = subscribeListEvents(activeListId, user.uid, (items) => {
      setEvents(items);
      setIsLoadingEvents(false);
    });
    return unsub;
  }, [user, activeListId]);

  // Subscribe to user's Firestore contacts
  useEffect(() => {
    if (!user) {
      setContacts([]);
      return;
    }
    const unsub = subscribeUserContacts(user.uid, (items) => {
      setContacts(items);
    });
    return unsub;
  }, [user]);

  const effectiveLists = user ? lists : demoMode ? offlineLists : [];
  const effectiveActiveList =
    effectiveLists.find((l) => l.id === activeListId) || effectiveLists[0] || null;
  const effectiveEvents = user
    ? events
    : demoMode && effectiveActiveList
    ? offlineEvents.filter((e) => e.listId === effectiveActiveList.id)
    : [];
  const effectiveContacts = user ? contacts : demoMode ? offlineContacts : [];

  // Subscribe to public submissions when share link is enabled
  useEffect(() => {
    if (!user || !effectiveActiveList?.shareId || !effectiveActiveList?.shareEnabled) {
      setSubmissions([]);
      return;
    }
    const unsub = subscribeShareSubmissions(
      effectiveActiveList.shareId,
      user.uid,
      (items) => setSubmissions(items)
    );
    return unsub;
  }, [user, effectiveActiveList?.shareId, effectiveActiveList?.shareEnabled]);

  const pendingSubmissionsCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );

  // Daily browser notification digest check
  useEffect(() => {
    if (
      !effectiveActiveList?.reminderSettings?.browserDigestEnabled ||
      effectiveEvents.length === 0 ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const storageKey = 'luach_ivri_notif_' + effectiveActiveList.id + '_' + todayIso;
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch {
      return;
    }
    const occs = computeAllUpcomingOccurrences(
      effectiveEvents,
      effectiveActiveList,
      effectiveContacts
    ).filter((o) => o.daysFromToday === 0 || o.daysFromToday === 1);
    if (occs.length === 0) return;

    const preview = occs
      .slice(0, 3)
      .map((o) => (o.daysFromToday === 0 ? 'היום: ' : 'מחר: ') + o.renderedTitle)
      .join(' · ');
    const more = occs.length > 3 ? ' ועוד ' + (occs.length - 3) : '';
    try {
      new Notification('לוח עברי — ' + effectiveActiveList.name, {
        body: preview + more,
        tag: storageKey,
      });
      localStorage.setItem(storageKey, '1');
    } catch {
      // ignore Notification errors
    }
  }, [effectiveActiveList, effectiveEvents, effectiveContacts]);

  const hasPendingSync = useMemo(() => {
    if (!user || !effectiveActiveList || !effectiveActiveList.googleCalendarId) {
      return false;
    }
    if (effectiveEvents.length === 0) return false;
    const currentHash = computeListSyncSignature(
      effectiveActiveList,
      effectiveEvents,
      effectiveContacts
    );
    if (!effectiveActiveList.lastSyncedHash) {
      return true;
    }
    return effectiveActiveList.lastSyncedHash !== currentHash;
  }, [user, effectiveActiveList, effectiveEvents, effectiveContacts]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
      showToast('התחברת בהצלחה עם חשבון Google');
    } catch (err: any) {
      showToast(err?.message || 'ההתחברות בוטלה או נכשלה');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logoutUser();
    setDemoMode(false);
    showToast('התנתקת מהמערכת');
  };

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      void updateUserTheme(
        user.uid,
        user.displayName || 'משתמש',
        user.email || '',
        next
      ).catch(() => {});
    }
  };

  const handleCreateList = async (name: string) => {
    if (user) {
      const created = await createEventList(user.uid, { name });
      setActiveListId(created.id);
      showToast(`נוצרה רשימה חדשה: ${created.name}`);
    } else if (demoMode) {
      const newId = `offline_list_${Date.now()}`;
      const created: EventListDoc = {
        ...DEMO_LIST,
        id: newId,
        name,
        description: 'רשימה מקומית במחשב (אופליין)',
      };
      setOfflineLists((prev) => [...prev, created]);
      setActiveListId(newId);
      showToast(`נוצרה רשימה מקומית: ${created.name}`);
    }
  };

  const handleDeleteList = (target: EventListDoc) => {
    setConfirmState({
      open: true,
      title: `מחיקת רשימה "${target.name}"`,
      description:
        'פעולה זו תמחק את הרשימה ואת כל האירועים שבתוכה לצמיתות (אירועים שכבר סונכרנו ליומן גוגל לא יימחקו אוטומטית).',
      confirmLabel: 'מחק רשימה',
      variant: 'danger',
      onConfirm: async () => {
        if (user) {
          await deleteEventList(target.id);
        } else {
          setOfflineLists((prev) => prev.filter((l) => l.id !== target.id));
          setOfflineEvents((prev) => prev.filter((e) => e.listId !== target.id));
        }
        showToast(`הרשימה "${target.name}" נמחקה`);
      },
    });
  };

  const handleSaveEvent = async (
    payload: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!effectiveActiveList) return;
    if (user) {
      if (editingEvent) {
        await updateHebrewEvent(effectiveActiveList.id, editingEvent.id, payload);
        showToast('האירוע עודכן');
      } else {
        await addHebrewEvent(effectiveActiveList.id, user.uid, payload);
        showToast('האירוע נוסף לרשימה');
      }
    } else if (demoMode) {
      if (editingEvent) {
        setOfflineEvents((prev) =>
          prev.map((e) =>
            e.id === editingEvent.id ? { ...e, ...payload } : e
          )
        );
      } else {
        setOfflineEvents((prev) => [
          ...prev,
          {
            ...payload,
            id: `offline_ev_${Date.now()}`,
            listId: effectiveActiveList.id,
            ownerId: 'offline',
          },
        ]);
      }
      showToast(editingEvent ? 'האירוע עודכן ונשמר מקומית' : 'האירוע נוסף ונשמר מקומית');
    }
  };

  const handleDeleteEvent = (ev: HebrewEventDoc) => {
    if (!effectiveActiveList) return;
    const fullName = [ev.firstName, ev.lastName].filter(Boolean).join(' ');
    setConfirmState({
      open: true,
      title: `מחיקת האירוע של ${fullName}`,
      description: 'האם למחוק אירוע זה מהרשימה?',
      confirmLabel: 'מחק אירוע',
      variant: 'danger',
      onConfirm: async () => {
        if (user) {
          await deleteHebrewEvent(effectiveActiveList.id, ev.id);
        } else {
          setOfflineEvents((prev) => prev.filter((e) => e.id !== ev.id));
        }
        showToast(`האירוע של ${fullName} נמחק`);
      },
    });
  };

  const handleBulkUpdateType = async (
    selected: HebrewEventDoc[],
    newType: EventType
  ) => {
    if (!effectiveActiveList || selected.length === 0) return;
    if (user) {
      await bulkUpdateEventsType(effectiveActiveList.id, user.uid, selected, newType);
    } else if (demoMode) {
      const idSet = new Set(selected.map((s) => s.id));
      setOfflineEvents((prev) =>
        prev.map((e) =>
          idSet.has(e.id)
            ? {
                ...e,
                eventType: newType,
                enableMilestones: newType === 'birthday' ? e.enableMilestones : false,
              }
            : e
        )
      );
    }
    showToast(`סוג האירוע עודכן עבור ${selected.length} אירועים`);
  };

  const handleBulkTransfer = async (
    selected: HebrewEventDoc[],
    targetListId: string,
    mode: 'move' | 'copy'
  ) => {
    if (!effectiveActiveList || selected.length === 0 || !targetListId) return;
    const targetList = effectiveLists.find((l) => l.id === targetListId);
    if (user) {
      await bulkTransferEvents(
        effectiveActiveList.id,
        targetListId,
        user.uid,
        selected,
        mode
      );
    } else if (demoMode) {
      const stamp = Date.now();
      const clones: HebrewEventDoc[] = selected.map((ev, idx) => ({
        ...ev,
        id: `offline_tr_${stamp}_${idx}`,
        listId: targetListId,
      }));
      const idSet = new Set(selected.map((s) => s.id));
      setOfflineEvents((prev) => {
        const base = mode === 'move' ? prev.filter((e) => !idSet.has(e.id)) : prev;
        return [...base, ...clones];
      });
    }
    const targetName = targetList?.name || 'הרשימה הנבחרת';
    showToast(
      mode === 'move'
        ? `${selected.length} אירועים הועברו לרשימת "${targetName}"`
        : `${selected.length} אירועים הועתקו לרשימת "${targetName}"`
    );
  };

  const handleExportExcel = () => {
    if (!effectiveActiveList) return;
    exportEventsToExcel(effectiveActiveList, effectiveEvents, effectiveContacts);
    showToast('קובץ האקסל הורד למחשב שלך');
  };

  const handleAddContact = async (input: ContactPayloadInput): Promise<string> => {
    if (user) {
      return addUserContact(user.uid, input);
    }
    const id = 'offline_ct_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    setOfflineContacts((prev) => [
      ...prev,
      {
        id,
        ownerId: 'offline',
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email: (input.email || '').trim(),
        phone: (input.phone || '').trim(),
        notes: (input.notes || '').trim(),
        tags: input.tags || [],
      },
    ]);
    return id;
  };

  const handleUpdateContact = async (
    contactId: string,
    input: ContactPayloadInput
  ): Promise<void> => {
    if (user) {
      await updateUserContact(user.uid, contactId, input);
      return;
    }
    setOfflineContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? {
              ...c,
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              email: (input.email || '').trim(),
              phone: (input.phone || '').trim(),
              notes: (input.notes || '').trim(),
              tags: input.tags || [],
            }
          : c
      )
    );
  };

  const handleMergeDuplicateEvent = async (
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
  ): Promise<void> => {
    if (!effectiveActiveList) return;
    if (user) {
      await updateHebrewEvent(effectiveActiveList.id, keptEvent.id, {
        ...keptEvent,
        ...patch,
      });
      for (const dupId of duplicateIdsToDelete) {
        await deleteHebrewEvent(effectiveActiveList.id, dupId);
      }
    } else if (demoMode) {
      const delSet = new Set(duplicateIdsToDelete);
      setOfflineEvents((prev) =>
        prev
          .filter((e) => !delSet.has(e.id))
          .map((e) => (e.id === keptEvent.id ? { ...e, ...patch } : e))
      );
    }
    showToast(`מוזגו ונוקו ${duplicateIdsToDelete.length} כפילויות`);
  };

  const handleMergeDuplicateContact = async (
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
  ): Promise<void> => {
    if (user) {
      await updateUserContact(user.uid, keptContact.id, {
        ...patch,
        googleResourceName: keptContact.googleResourceName,
        googleEtag: keptContact.googleEtag,
      });
      const delSet = new Set(duplicateIdsToDelete);
      for (const ev of effectiveEvents) {
        if (ev.contactId && delSet.has(ev.contactId) && effectiveActiveList) {
          await updateHebrewEvent(effectiveActiveList.id, ev.id, {
            ...ev,
            contactId: keptContact.id,
          });
        }
      }
      for (const dupId of duplicateIdsToDelete) {
        await deleteUserContact(user.uid, dupId);
      }
    } else if (demoMode) {
      const delSet = new Set(duplicateIdsToDelete);
      setOfflineContacts((prev) =>
        prev
          .filter((c) => !delSet.has(c.id))
          .map((c) => (c.id === keptContact.id ? { ...c, ...patch } : c))
      );
      setOfflineEvents((prev) =>
        prev.map((e) =>
          e.contactId && delSet.has(e.contactId) ? { ...e, contactId: keptContact.id } : e
        )
      );
    }
    showToast(`מוזגו ${duplicateIdsToDelete.length} אנשי קשר כפולים`);
  };

  const handleDeleteContact = async (contactId: string): Promise<void> => {
    if (user) {
      await deleteUserContact(user.uid, contactId);
      return;
    }
    setOfflineContacts((prev) => prev.filter((c) => c.id !== contactId));
  };

  const handleBulkUpsertContacts = async (
    toCreate: ContactPayloadInput[],
    toUpdate: Array<{ id: string; data: ContactPayloadInput }> = []
  ): Promise<{ added: number; updated: number }> => {
    if (user) {
      return bulkUpsertUserContacts(user.uid, toCreate, toUpdate);
    }
    const stamp = Date.now();
    const updMap = new Map(toUpdate.map((u) => [u.id, u.data]));
    setOfflineContacts((prev) => [
      ...prev.map((c) => {
        const u = updMap.get(c.id);
        return u
          ? {
              ...c,
              firstName: u.firstName.trim(),
              lastName: u.lastName.trim(),
              email: (u.email || '').trim(),
              phone: (u.phone || '').trim(),
              notes: (u.notes || '').trim(),
              tags: u.tags || [],
            }
          : c;
      }),
      ...toCreate.map((c, idx) => ({
        id: 'offline_ct_' + stamp + '_' + idx,
        ownerId: 'offline',
        firstName: c.firstName.trim(),
        lastName: c.lastName.trim(),
        email: (c.email || '').trim(),
        phone: (c.phone || '').trim(),
        notes: (c.notes || '').trim(),
        tags: c.tags || [],
      })),
    ]);
    return { added: toCreate.length, updated: toUpdate.length };
  };

  const handleImportBirthdaysAsEvents = async (
    items: Array<
      Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>
    >
  ): Promise<number> => {
    if (!effectiveActiveList || items.length === 0) return 0;
    if (user) {
      const res = await bulkImportEvents(effectiveActiveList.id, user.uid, items, []);
      return res.added;
    }
    const stamp = Date.now();
    setOfflineEvents((prev) => [
      ...prev,
      ...items.map((item, idx) => ({
        ...item,
        id: 'offline_ct_ev_' + stamp + '_' + idx,
        listId: effectiveActiveList.id,
        ownerId: 'offline',
      })),
    ]);
    return items.length;
  };

  const handleBulkDelete = (selected: HebrewEventDoc[]) => {
    if (!effectiveActiveList || selected.length === 0) return;
    setConfirmState({
      open: true,
      title: `מחיקת ${selected.length} אירועים`,
      description: 'האירועים המסומנים יימחקו מהרשימה.',
      details: selected
        .slice(0, 8)
        .map((s) => `• ${[s.firstName, s.lastName].filter(Boolean).join(' ')}`),
      confirmLabel: `מחק ${selected.length} אירועים`,
      variant: 'danger',
      onConfirm: async () => {
        if (user) {
          for (const ev of selected) {
            await deleteHebrewEvent(effectiveActiveList.id, ev.id);
          }
        } else {
          const idSet = new Set(selected.map((s) => s.id));
          setOfflineEvents((prev) => prev.filter((e) => !idSet.has(e.id)));
        }
        showToast(`נמחקו ${selected.length} אירועים`);
      },
    });
  };

  const handleExcelImport = async (batches: ExcelImportBatch[]) => {
    if (!effectiveActiveList || batches.length === 0) return;

    let totalAdded = 0;
    let totalUpdated = 0;
    let newListsCount = 0;
    let lastCreatedListId = '';

    for (let bIdx = 0; bIdx < batches.length; bIdx++) {
      const batch = batches[bIdx];
      let targetListId = effectiveActiveList.id;

      if (batch.targetMode === 'new') {
        const listName = (batch.newListName || 'ייבוא מאקסל').slice(0, 100);
        if (user) {
          const created = await createEventList(user.uid, {
            name: listName,
            description: 'רשימה שיובאה מקובץ אקסל / Google Sheets',
          });
          targetListId = created.id;
          lastCreatedListId = created.id;
          newListsCount++;
        } else if (demoMode) {
          const newId = `offline_list_${Date.now()}_${bIdx}`;
          const created: EventListDoc = {
            ...DEMO_LIST,
            id: newId,
            name: listName,
            description: 'רשימה שיובאה מקובץ אקסל (אופליין)',
          };
          setOfflineLists((prev) => [...prev, created]);
          targetListId = newId;
          lastCreatedListId = newId;
          newListsCount++;
        }
      }

      if (user) {
        const res = await bulkImportEvents(
          targetListId,
          user.uid,
          batch.toAdd,
          batch.toUpdate
        );
        totalAdded += res.added;
        totalUpdated += res.updated;
      } else if (demoMode) {
        const updMap = new Map(batch.toUpdate.map((u) => [u.eventId, u.data]));
        const nowStamp = Date.now();
        setOfflineEvents((prev) => [
          ...prev.map((e) => (updMap.has(e.id) ? { ...e, ...updMap.get(e.id)! } : e)),
          ...batch.toAdd.map((a, idx) => ({
            ...a,
            id: `offline_imp_${nowStamp}_${bIdx}_${idx}`,
            listId: targetListId,
            ownerId: 'offline',
          })),
        ]);
        totalAdded += batch.toAdd.length;
        totalUpdated += batch.toUpdate.length;
      }
    }

    if (lastCreatedListId) {
      setActiveListId(lastCreatedListId);
    }

    if (newListsCount > 0) {
      showToast(`יובאו ${totalAdded} אירועים לתוך ${newListsCount} רשימות חדשות`);
    } else if (user) {
      showToast(`יובאו ${totalAdded} אירועים חדשים ועודכנו ${totalUpdated} קיימים`);
    } else {
      showToast(`יובאו ${totalAdded} אירועים ונשמרו מקומית`);
    }
  };

  const handleCalendarImportComplete = async (payload: CalendarImportExecution) => {
    if (!effectiveActiveList) return;
    let targetListId = effectiveActiveList.id;

    if (payload.targetMode === 'new') {
      const listName = payload.newListName || 'יומן מיובא';
      const desc = payload.linkGoogleCalendar
        ? `מיובא ומקושר לעריכה ישירה מול יומן Google: ${payload.linkGoogleCalendar.calendarSummary}`
        : 'רשימה שיובאה מקובץ יומן (ICS)';

      if (user) {
        const created = await createEventList(user.uid, {
          name: listName,
          description: desc,
        });
        targetListId = created.id;
        setActiveListId(created.id);
      } else if (demoMode) {
        const newId = `offline_list_${Date.now()}`;
        const created: EventListDoc = {
          ...DEMO_LIST,
          id: newId,
          name: listName,
          description: desc,
        };
        setOfflineLists((prev) => [...prev, created]);
        targetListId = newId;
        setActiveListId(newId);
      }
    }

    if (user) {
      if (payload.linkGoogleCalendar) {
        await updateListCalendarSync(
          targetListId,
          payload.linkGoogleCalendar.calendarId,
          payload.linkGoogleCalendar.calendarSummary,
          ''
        );
      }
      const res = await bulkImportEvents(
        targetListId,
        user.uid,
        payload.toAdd,
        payload.toUpdate
      );
      if (payload.linkGoogleCalendar) {
        showToast(
          `יובאו ${res.added} אירועים וקושרו ליומן "${payload.linkGoogleCalendar.calendarSummary}". ניתן לערוך ולסנכרן ישירות.`
        );
      } else {
        showToast(`יובאו ${res.added} אירועים חדשים ועודכנו ${res.updated} קיימים`);
      }
    } else if (demoMode) {
      const updMap = new Map(payload.toUpdate.map((u) => [u.eventId, u.data]));
      setOfflineEvents((prev) => [
        ...prev.map((e) => (updMap.has(e.id) ? { ...e, ...updMap.get(e.id)! } : e)),
        ...payload.toAdd.map((a, idx) => ({
          ...a,
          id: `offline_cal_${Date.now()}_${idx}`,
          listId: targetListId,
          ownerId: 'offline',
        })),
      ]);
      showToast(`יובאו ${payload.toAdd.length} אירועים ונשמרו מקומית`);
    }
  };

  const handleSaveListSettings = async (updates: {
    name: string;
    description: string;
    yearsAhead: number;
    defaultAdarPreference: AdarPreference;
    milestones: MilestoneSettings;
    reminderSettings: ReminderSettings;
  }) => {
    if (!effectiveActiveList) return;
    if (user) {
      await updateListSettings(effectiveActiveList.id, {
        ...updates,
        templates: effectiveActiveList.templates,
      });
    } else if (demoMode) {
      setOfflineLists((prev) =>
        prev.map((l) => (l.id === effectiveActiveList.id ? { ...l, ...updates } : l))
      );
    }
    showToast('הגדרות הרשימה נשמרו');
  };

  const handleUpdateYearsAhead = async (years: number) => {
    if (!effectiveActiveList) return;
    const clamped = Math.max(1, Math.min(30, Math.floor(years)));
    if (user) {
      await updateListSettings(effectiveActiveList.id, {
        name: effectiveActiveList.name,
        description: effectiveActiveList.description,
        yearsAhead: clamped,
        defaultAdarPreference: effectiveActiveList.defaultAdarPreference,
        milestones: effectiveActiveList.milestones,
        templates: effectiveActiveList.templates,
      });
    } else if (demoMode) {
      setOfflineLists((prev) =>
        prev.map((l) =>
          l.id === effectiveActiveList.id ? { ...l, yearsAhead: clamped } : l
        )
      );
    }
    showToast(`טווח החישוב עודכן ל-${clamped} שנים קדימה`);
  };

  const handleSaveTemplates = async (templates: EventTemplates) => {
    if (!effectiveActiveList) return;
    if (user) {
      await updateListSettings(effectiveActiveList.id, {
        name: effectiveActiveList.name,
        description: effectiveActiveList.description,
        yearsAhead: effectiveActiveList.yearsAhead,
        defaultAdarPreference: effectiveActiveList.defaultAdarPreference,
        milestones: effectiveActiveList.milestones,
        templates,
      });
    } else if (demoMode) {
      setOfflineLists((prev) =>
        prev.map((l) =>
          l.id === effectiveActiveList.id ? { ...l, templates } : l
        )
      );
    }
    showToast('התבניות נשמרו בהצלחה');
  };

  const handleDownloadIcs = () => {
    if (!effectiveActiveList) return;
    const occs = computeAllUpcomingOccurrences(
      effectiveEvents,
      effectiveActiveList,
      effectiveContacts
    ).filter(
      (o) => o.daysFromToday >= 0
    );
    const content = generateIcsContent(
      effectiveActiveList.name,
      occs,
      effectiveActiveList.reminderSettings || DEFAULT_REMINDER_SETTINGS
    );
    downloadIcsFile(effectiveActiveList.name, content);
    showToast('קובץ ICS הורד למחשב שלך');
  };

  const handleToggleShare = async (
    enable: boolean,
    allowSubmissions?: boolean
  ): Promise<string> => {
    if (!effectiveActiveList || !user) {
      showToast('יש להתחבר עם Google כדי להפעיל קישור שיתוף ציבורי');
      return '';
    }
    const shareId = await syncSharedListSnapshot(
      effectiveActiveList,
      effectiveEvents,
      enable,
      allowSubmissions
    );
    showToast(enable ? 'קישור הצפייה הציבורי פעיל ומעודכן' : 'השיתוף הציבורי כובה');
    return shareId;
  };

  const handleApproveSubmission = async (
    sub: EventSubmissionDoc,
    alsoSaveContact: boolean
  ) => {
    if (!user || !effectiveActiveList || !effectiveActiveList.shareId) return;
    let linkedContactId = '';
    if (alsoSaveContact && (sub.email || sub.phone)) {
      const existing = effectiveContacts.find(
        (c) =>
          (sub.email && c.email.toLowerCase() === sub.email.toLowerCase()) ||
          (sub.phone && c.phone.replace(/[^\d+]/g, '') === sub.phone.replace(/[^\d+]/g, ''))
      );
      if (existing) {
        linkedContactId = existing.id;
      } else {
        linkedContactId = await handleAddContact({
          firstName: sub.firstName,
          lastName: sub.lastName,
          email: sub.email,
          phone: sub.phone,
          notes: sub.notes,
          tags: ['משותף'],
        });
      }
    }
    const addedEv: Omit<
      HebrewEventDoc,
      'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'
    > = {
      firstName: sub.firstName,
      lastName: sub.lastName,
      eventType: sub.eventType,
      gender: sub.gender,
      sourceCalendar: sub.sourceCalendar,
      gregYear: sub.gregYear,
      gregMonth: sub.gregMonth,
      gregDay: sub.gregDay,
      afterSunset: sub.afterSunset,
      hebDay: sub.hebDay,
      hebMonth: sub.hebMonth,
      hebYear: sub.hebYear,
      adarPreference: sub.adarPreference,
      enableMilestones: sub.eventType === 'birthday',
      email: sub.email || '',
      phone: sub.phone || '',
      contactId: linkedContactId,
      notes: sub.notes || '',
    };
    const newId = await addHebrewEvent(effectiveActiveList.id, user.uid, addedEv);
    await updateSubmissionStatus(
      effectiveActiveList.shareId,
      sub.id,
      'approved',
      user.uid
    );
    if (effectiveActiveList.shareEnabled) {
      await syncSharedListSnapshot(
        effectiveActiveList,
        [
          ...effectiveEvents,
          {
            ...addedEv,
            id: newId,
            listId: effectiveActiveList.id,
            ownerId: user.uid,
          },
        ],
        true,
        effectiveActiveList.allowSubmissions
      );
    }
    showToast('האירוע של ' + [sub.firstName, sub.lastName].filter(Boolean).join(' ') + ' אושר ונוסף לרשימה');
  };

  const handleRejectSubmission = async (sub: EventSubmissionDoc) => {
    if (!user || !effectiveActiveList?.shareId) return;
    await updateSubmissionStatus(
      effectiveActiveList.shareId,
      sub.id,
      'rejected',
      user.uid
    );
    showToast('הבקשה סומנה כנדחתה');
  };

  // ---------- Render: Standalone Privacy Policy Mode (?privacy=1) ----------
  if (privacyParam) {
    return (
      <div
        dir="rtl"
        className="min-h-screen app-canvas text-stone-900 dark:text-amber-50"
      >
        <Header
          activeView="events"
          onSelectView={() => {}}
          user={null}
          isSigningIn={false}
          onSignIn={() => {}}
          onOpenSync={() => {}}
          onOpenExcel={() => {}}
          isSharedMode
        />
        <PrivacyPolicyPage
          onBackHome={() => {
            window.location.href = window.location.pathname;
          }}
        />
      </div>
    );
  }

  // ---------- Render: Public Shared View Mode ----------
  if (shareParam) {
    return (
      <div
        dir="rtl"
        className="min-h-screen app-canvas text-stone-900 dark:text-amber-50"
      >
        <Header
          activeView="timeline"
          onSelectView={() => {}}
          user={null}
          isSigningIn={false}
          onSignIn={() => {}}
          onOpenSync={() => {}}
          onOpenExcel={() => {}}
          isSharedMode
        />
        <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
          {sharedData.loading ? (
            <div className="surface-card rounded-xl p-10 text-center text-sm text-slate-500">
              טוען רשימה משותפת...
            </div>
          ) : sharedData.notFound || !sharedData.list ? (
            <div className="surface-card rounded-xl p-10 text-center space-y-3">
              <h1 className="text-xl font-bold">הרשימה לא נמצאה או שהשיתוף כובה</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                ודאו שקיבלתם קישור עדכני מבעל הרשימה.
              </p>
            </div>
          ) : (
            <>
              <TimelineDisplayPage
                list={sharedData.list}
                events={sharedData.events}
                isSharedView
                onOpenSubmissionModal={
                  sharedData.list.allowSubmissions
                    ? () => setIsSubmissionModalOpen(true)
                    : undefined
                }
              />
              {shareParam && sharedData.list.allowSubmissions && (
                <SubmissionModal
                  open={isSubmissionModalOpen}
                  shareId={shareParam}
                  list={sharedData.list}
                  onClose={() => setIsSubmissionModalOpen(false)}
                />
              )}
            </>
          )}
        </main>
      </div>
    );
  }

  // ---------- Render: Main Application ----------
  return (
    <div
      dir="rtl"
      className="min-h-screen flex flex-col app-canvas text-stone-900 dark:text-amber-50"
    >
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        user={user}
        isSigningIn={isSigningIn}
        onSignIn={() => void handleSignIn()}
        onOpenSync={() => {
          if (!user) {
            showToast('יש להתחבר עם Google לסנכרון ישיר ליומן (או להוריד ICS מהסרגל לעבודה אופליין)');
            return;
          }
          setIsSyncModalOpen(true);
        }}
        onOpenExcel={() => {
          if (!effectiveActiveList) {
            setDemoMode(true);
          }
          setIsExcelModalOpen(true);
        }}
        hasPendingSync={hasPendingSync}
        contactsCount={effectiveContacts.length}
      />

      {/* Mobile Navigation Strip */}
      {(user || demoMode) && (
        <div className="no-print md:hidden bg-[#fffdf8]/95 dark:bg-[#130922]/95 border-b border-amber-800/20 dark:border-amber-400/20 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { k: 'events', l: 'אירועים' },
              { k: 'timeline', l: 'ציר זמן' },
              { k: 'templates', l: 'תבניות' },
              { k: 'contacts', l: 'אנשי קשר' },
            ] as const
          ).map((item) => (
            <button
              key={item.k}
              type="button"
              onClick={() => setActiveView(item.k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === item.k
                  ? 'royal-cta-btn'
                  : 'bg-[#f4ecdc] dark:bg-[#22123c] text-purple-950 dark:text-amber-100'
              }`}
            >
              {item.l}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsExcelModalOpen(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#f4ecdc] dark:bg-[#22123c] text-purple-950 dark:text-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ייבוא אקסל
          </button>
          <button
            type="button"
            onClick={() => setCalendarImportState({ open: true, tab: 'ics' })}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#f4ecdc] dark:bg-[#22123c] text-purple-950 dark:text-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ייבוא יומן / ICS
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#f4ecdc] dark:bg-[#22123c] text-purple-950 dark:text-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? 'בהיר' : 'כהה'}
          </button>
        </div>
      )}

      {/* Offline / Local Mode Info Bar */}
      {!user && demoMode && (
        <div className="no-print bg-[#fcf4df]/95 dark:bg-[#1e1033]/95 border-b border-amber-700/30 dark:border-amber-400/25 px-4 py-2.5 text-xs text-purple-950 dark:text-amber-100">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              מצב עבודה מקומי (אופליין) — הנתונים נשמרים בדפדפן במחשב שלך. תוכלו להוריד קובץ ICS בכל רגע, או להתחבר ל-Google לסנכרון ישיר ליומן.
            </span>
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="font-semibold text-amber-900 dark:text-amber-300 underline cursor-pointer"
            >
              התחבר עם Google עכשיו
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        {!authReady ? (
          <div className="p-12 text-center text-sm font-medium text-purple-950 dark:text-amber-200">
            טוען מערכת...
          </div>
        ) : !user && !demoMode ? (
          <LandingScreen
            onSignIn={() => void handleSignIn()}
            onEnterDemo={() => {
              setDemoMode(true);
              setActiveListId(offlineLists[0]?.id || DEMO_LIST.id);
            }}
            isSigningIn={isSigningIn}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenPrivacy={() => setIsPrivacyModalOpen(true)}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <ListSidebar
              lists={effectiveLists}
              activeListId={effectiveActiveList?.id || ''}
              onSelectList={(id) => setActiveListId(id)}
              onCreateList={(name) => void handleCreateList(name)}
              onOpenListSettings={() => setIsSettingsModalOpen(true)}
              onDeleteList={handleDeleteList}
              onDownloadIcs={handleDownloadIcs}
              onExportExcel={handleExportExcel}
              onOpenShareModal={() => {
                if (!user) {
                  showToast('יש להתחבר עם Google כדי להפעיל קישור שיתוף ציבורי');
                  return;
                }
                setIsShareModalOpen(true);
              }}
              activeView={activeView}
              onOpenContacts={() => setActiveView('contacts')}
              contactsCount={effectiveContacts.length}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              user={user}
              onSignIn={() => void handleSignIn()}
              onSignOut={() => void handleSignOut()}
            />

            <div className="flex-1 min-w-0 w-full">
              {!effectiveActiveList ? (
                <div className="surface-card rounded-xl p-10 text-center text-sm text-slate-500">
                  {isLoadingLists ? 'טוען רשימות...' : 'בונה רשימה ראשונה...'}
                </div>
              ) : activeView === 'events' ? (
                <EventsTable
                  list={effectiveActiveList}
                  lists={effectiveLists}
                  events={effectiveEvents}
                  contacts={effectiveContacts}
                  isLoading={isLoadingEvents}
                  hasPendingSync={hasPendingSync}
                  pendingSubmissionsCount={pendingSubmissionsCount}
                  onOpenSubmissionsInbox={() => setIsSubmissionsInboxOpen(true)}
                  onAddEvent={() => {
                    setEditingEvent(null);
                    setPrefillContactForEvent(null);
                    setIsEventModalOpen(true);
                  }}
                  onEditEvent={(ev) => {
                    setEditingEvent(ev);
                    setPrefillContactForEvent(null);
                    setIsEventModalOpen(true);
                  }}
                  onDeleteEvent={handleDeleteEvent}
                  onBulkDelete={handleBulkDelete}
                  onBulkUpdateType={handleBulkUpdateType}
                  onBulkTransfer={handleBulkTransfer}
                  onOpenExcelImport={() => setIsExcelModalOpen(true)}
                  onOpenCalendarImport={(tab = 'ics') =>
                    setCalendarImportState({ open: true, tab })
                  }
                  onOpenGoogleSync={() => {
                    if (!user) {
                      showToast('יש להתחבר עם Google לסנכרון ישיר ליומן');
                      return;
                    }
                    setIsSyncModalOpen(true);
                  }}
                  onUpdateYearsAhead={(y) => void handleUpdateYearsAhead(y)}
                  onMergeDuplicateEvent={handleMergeDuplicateEvent}
                />
              ) : activeView === 'timeline' ? (
                <TimelineDisplayPage
                  list={effectiveActiveList}
                  events={effectiveEvents}
                  contacts={effectiveContacts}
                  userEmail={user?.email || ''}
                />
              ) : activeView === 'contacts' ? (
                <ContactsDirectory
                  contacts={effectiveContacts}
                  events={effectiveEvents}
                  activeList={effectiveActiveList}
                  isSignedIn={Boolean(user)}
                  onAddContact={handleAddContact}
                  onUpdateContact={handleUpdateContact}
                  onDeleteContact={handleDeleteContact}
                  onBulkUpsertContacts={handleBulkUpsertContacts}
                  onImportBirthdaysAsEvents={handleImportBirthdaysAsEvents}
                  onCreateEventForContact={(contact) => {
                    setEditingEvent(null);
                    setPrefillContactForEvent(contact);
                    setIsEventModalOpen(true);
                  }}
                  onMergeDuplicateContact={handleMergeDuplicateContact}
                  showToast={showToast}
                />
              ) : (
                <TemplatesStudio
                  list={effectiveActiveList}
                  onSaveTemplates={handleSaveTemplates}
                  onOpenGoogleSync={
                    user ? () => setIsSyncModalOpen(true) : undefined
                  }
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      {effectiveActiveList && (
        <>
          <EventModal
            open={isEventModalOpen}
            list={effectiveActiveList}
            editingEvent={editingEvent}
            contacts={effectiveContacts}
            prefillContact={prefillContactForEvent}
            onSaveContact={handleAddContact}
            onClose={() => {
              setIsEventModalOpen(false);
              setEditingEvent(null);
              setPrefillContactForEvent(null);
            }}
            onSave={handleSaveEvent}
          />

          <SubmissionsInboxModal
            open={isSubmissionsInboxOpen}
            submissions={submissions}
            onClose={() => setIsSubmissionsInboxOpen(false)}
            onApprove={handleApproveSubmission}
            onReject={handleRejectSubmission}
          />

          <ExcelImportModal
            open={isExcelModalOpen}
            list={effectiveActiveList}
            existingEvents={effectiveEvents}
            onClose={() => setIsExcelModalOpen(false)}
            onImport={handleExcelImport}
          />

          <CalendarImportModal
            open={calendarImportState.open}
            initialTab={calendarImportState.tab}
            isSignedIn={Boolean(user)}
            activeList={effectiveActiveList}
            existingEvents={effectiveEvents}
            onSignIn={handleSignIn}
            onClose={() => setCalendarImportState((prev) => ({ ...prev, open: false }))}
            onImport={handleCalendarImportComplete}
          />

          <ListSettingsModal
            open={isSettingsModalOpen}
            list={effectiveActiveList}
            onClose={() => setIsSettingsModalOpen(false)}
            onSave={handleSaveListSettings}
          />

          <ShareModal
            open={isShareModalOpen}
            list={effectiveActiveList}
            onClose={() => setIsShareModalOpen(false)}
            onToggleShare={handleToggleShare}
          />

          <GoogleSyncModal
            open={isSyncModalOpen}
            list={effectiveActiveList}
            events={effectiveEvents}
            contacts={effectiveContacts}
            onClose={() => setIsSyncModalOpen(false)}
            onOpenReminderSettings={() => {
              setIsSyncModalOpen(false);
              setIsSettingsModalOpen(true);
            }}
            onSyncComplete={async (calId, calSummary, syncedIso, syncedHash) => {
              await updateListCalendarSync(
                effectiveActiveList.id,
                calId,
                calSummary,
                syncedIso,
                syncedHash
              );
              showToast('הסנכרון ליומן גוגל נשמר בהצלחה');
            }}
          />
        </>
      )}

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          details={confirmState.details}
          confirmLabel={confirmState.confirmLabel}
          variant={confirmState.variant}
          isBusy={isConfirmBusy}
          onCancel={() => {
            if (!isConfirmBusy) setConfirmState(null);
          }}
          onConfirm={async () => {
            setIsConfirmBusy(true);
            try {
              await confirmState.onConfirm();
              setConfirmState(null);
            } finally {
              setIsConfirmBusy(false);
            }
          }}
        />
      )}

      <PrivacyPolicyModal
        open={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />

      {/* Subtle Toast */}
      {toastMsg && (
        <div
          role="status"
          className="no-print fixed bottom-5 left-5 z-50 px-4 py-2.5 rounded-lg bg-purple-950 dark:bg-amber-300 text-amber-50 dark:text-purple-950 border border-amber-400/40 text-sm font-medium shadow-xl"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
