import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Settings2,
  Share2,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { EventListDoc } from '../types/calendar';
import type { AppView } from './Header';

interface ListSidebarProps {
  lists: EventListDoc[];
  activeListId: string;
  onSelectList: (id: string) => void;
  onCreateList: (name: string) => void;
  onOpenListSettings: () => void;
  onDeleteList: (list: EventListDoc) => void;
  onDownloadIcs: () => void;
  onExportExcel: () => void;
  onOpenShareModal: () => void;
  activeView?: AppView;
  onOpenContacts?: () => void;
  contactsCount?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const ListSidebar: React.FC<ListSidebarProps> = ({
  lists,
  activeListId,
  onSelectList,
  onCreateList,
  onOpenListSettings,
  onDeleteList,
  onDownloadIcs,
  onExportExcel,
  onOpenShareModal,
  activeView = 'events',
  onOpenContacts,
  contactsCount = 0,
  theme,
  onToggleTheme,
  user,
  onSignIn,
  onSignOut,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateList(newName.trim());
    setNewName('');
    setIsAdding(false);
  };

  const activeList = lists.find((l) => l.id === activeListId) || null;

  return (
    <aside className="no-print w-full lg:w-[276px] shrink-0 space-y-4 lg:space-y-5">
      {/* Mobile Collapsible Summary Header */}
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        className="lg:hidden w-full surface-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-right cursor-pointer"
      >
        <div className="min-w-0">
          <div className="text-[11px] text-stone-500 dark:text-purple-200/70">
            רשימה פעילה ({lists.length})
          </div>
          <div className="text-sm font-bold text-purple-950 dark:text-amber-100 truncate">
            {activeList?.name || 'הרשימות שלי'}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-900 dark:text-amber-300 shrink-0">
          <span>{mobileExpanded ? 'סגור תפריט' : 'רשימות וייצוא'}</span>
          {mobileExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      <div className={`${mobileExpanded ? 'space-y-4' : 'hidden'} lg:block lg:space-y-5`}>
      {/* Lists Panel */}
      <div className="surface-card rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-purple-950 dark:text-amber-100">
            הרשימות שלי
          </h2>
          <button
            type="button"
            onClick={() => setIsAdding(!isAdding)}
            className="inline-flex items-center gap-1 text-xs font-medium text-purple-900 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            <span>רשימה חדשה</span>
          </button>
        </div>

        {isAdding && (
          <form onSubmit={handleSubmit} className="space-y-2 pt-1">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="שם הרשימה (למשל: משפחה)"
              maxLength={100}
              autoFocus
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/30 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="royal-cta-btn flex-1 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
              >
                צור רשימה
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setNewName('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#efe7d7] dark:bg-[#24133e] text-stone-700 dark:text-purple-200 cursor-pointer"
              >
                ביטול
              </button>
            </div>
          </form>
        )}

        <div className="space-y-1">
          {lists.map((list) => {
            const isSelected = list.id === activeListId;
            return (
              <div
                key={list.id}
                className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isSelected
                    ? 'bg-purple-950 text-amber-100 dark:bg-[#2e1554] dark:text-amber-200 font-medium border border-amber-500/40 dark:border-amber-400/40 shadow-xs'
                    : 'text-stone-700 dark:text-purple-100/85 hover:bg-amber-50/80 dark:hover:bg-purple-900/30 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectList(list.id)}
                  className="flex-1 text-right truncate cursor-pointer"
                >
                  {list.name}
                </button>
                {lists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteList(list)}
                    className={`opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 focus:opacity-100 p-1 transition-opacity cursor-pointer ${
                      isSelected
                        ? 'text-amber-200/75 hover:text-red-300'
                        : 'text-stone-400 hover:text-red-600 dark:hover:text-red-400'
                    }`}
                    title="מחק רשימה"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {activeList && activeList.googleCalendarSummary && (
          <div className="pt-3 border-t border-amber-800/15 dark:border-amber-400/15 text-xs text-stone-600 dark:text-purple-200/75">
            <div className="flex items-center justify-between gap-2">
              <span>יומן מקושר</span>
              <span className="truncate max-w-[140px] text-purple-950 dark:text-amber-200 font-medium">
                {activeList.googleCalendarSummary}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Actions & Exports */}
      {activeList && (
        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <h3 className="text-xs font-semibold text-stone-600 dark:text-amber-300/80 pb-1">
            כלי הרשימה וייצוא
          </h3>
          {onOpenContacts && (
            <button
              type="button"
              onClick={onOpenContacts}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${
                activeView === 'contacts'
                  ? 'bg-purple-950 text-amber-100 dark:bg-[#2e1554] dark:text-amber-200 font-medium'
                  : 'text-stone-800 dark:text-purple-100 hover:bg-amber-50/80 dark:hover:bg-purple-900/30'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Users
                  size={16}
                  className={
                    activeView === 'contacts'
                      ? 'text-amber-300 shrink-0'
                      : 'text-purple-900 dark:text-amber-300 shrink-0'
                  }
                />
                <span>ספר אנשי קשר</span>
              </span>
              <span
                className={`px-1.5 py-0.5 text-[11px] font-mono-num rounded-full ${
                  activeView === 'contacts'
                    ? 'bg-amber-400/20 text-amber-200'
                    : 'bg-purple-100 dark:bg-purple-900/40 text-purple-900 dark:text-amber-200'
                }`}
              >
                {contactsCount}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenListSettings}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-stone-800 dark:text-purple-100 hover:bg-amber-50/80 dark:hover:bg-purple-900/30 rounded-lg transition-colors cursor-pointer"
          >
            <Settings2 size={16} className="text-purple-900 dark:text-amber-300 shrink-0" />
            <span>הגדרות רשימה ותזכורות</span>
          </button>
          <button
            type="button"
            onClick={onOpenShareModal}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-stone-800 dark:text-purple-100 hover:bg-amber-50/80 dark:hover:bg-purple-900/30 rounded-lg transition-colors cursor-pointer"
          >
            <Share2 size={16} className="text-purple-900 dark:text-amber-300 shrink-0" />
            <span>קישור לדף תצוגה ייעודי</span>
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-stone-800 dark:text-purple-100 hover:bg-amber-50/80 dark:hover:bg-purple-900/30 rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet size={16} className="text-purple-900 dark:text-amber-300 shrink-0" />
            <span>ייצוא לאקסל (XLSX)</span>
          </button>
          <button
            type="button"
            onClick={onDownloadIcs}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-stone-800 dark:text-purple-100 hover:bg-amber-50/80 dark:hover:bg-purple-900/30 rounded-lg transition-colors cursor-pointer"
          >
            <Download size={16} className="text-purple-900 dark:text-amber-300 shrink-0" />
            <span>הורד קובץ ICS ליומן גוגל</span>
          </button>
        </div>
      )}

      {/* Account & Theme Controls */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-stone-700 dark:text-purple-200">
            מראה ממשק
          </span>
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#efe7d6]/85 dark:bg-[#130922] border border-amber-800/25 dark:border-amber-400/20"
            role="group"
            aria-label="מראה ממשק"
          >
            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') onToggleTheme();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'royal-cta-btn shadow-xs'
                  : 'text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              <Sun size={13} />
              <span>בהיר</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') onToggleTheme();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'gold-foil-btn font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              <Moon size={13} />
              <span>כהה</span>
            </button>
          </div>
        </div>

        {user ? (
          <div className="pt-3 border-t border-amber-800/15 dark:border-amber-400/15 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-purple-950 dark:text-amber-100 truncate">
                {user.displayName || 'משתמש מחובר'}
              </div>
              <div className="text-[11px] text-stone-600 dark:text-purple-200/70 truncate">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="התנתק"
              className="p-2 text-stone-500 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg hover:bg-amber-50 dark:hover:bg-purple-900/35 transition-colors cursor-pointer shrink-0"
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <div className="pt-3 border-t border-amber-800/15 dark:border-amber-400/15">
            <button
              type="button"
              onClick={onSignIn}
              className="royal-cta-btn w-full flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg cursor-pointer"
            >
              <LogIn size={14} />
              <span>התחבר עם Google לשמירה וסנכרון</span>
            </button>
          </div>
        )}
      </div>
      </div>
    </aside>
  );
};
