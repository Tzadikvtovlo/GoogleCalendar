import React, { useState } from 'react';
import {
  Download,
  FileUp,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Settings2,
  Share2,
  Sun,
  Trash2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { EventListDoc } from '../types/calendar';

interface ListSidebarProps {
  lists: EventListDoc[];
  activeListId: string;
  onSelectList: (id: string) => void;
  onCreateList: (name: string) => void;
  onOpenListSettings: () => void;
  onUpdateYearsAhead: (years: number) => void;
  onDeleteList: (list: EventListDoc) => void;
  onDownloadIcs: () => void;
  onOpenCalendarImport: (tab?: 'ics' | 'google') => void;
  onOpenShareModal: () => void;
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
  onUpdateYearsAhead,
  onDeleteList,
  onDownloadIcs,
  onOpenCalendarImport,
  onOpenShareModal,
  theme,
  onToggleTheme,
  user,
  onSignIn,
  onSignOut,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateList(newName.trim());
    setNewName('');
    setIsAdding(false);
  };

  const activeList = lists.find((l) => l.id === activeListId) || null;

  return (
    <aside className="no-print w-full lg:w-[276px] shrink-0 space-y-5">
      {/* Lists Panel */}
      <div className="surface-card rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            הרשימות שלי
          </h2>
          <button
            type="button"
            onClick={() => setIsAdding(!isAdding)}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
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
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                צור רשימה
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setNewName('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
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
                    ? 'bg-sky-50/90 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-medium border border-sky-200/80 dark:border-blue-900/70'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 border border-transparent'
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
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                    title="מחק רשימה"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {activeList && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span>טווח חישוב</span>
              <select
                aria-label="טווח חישוב שנים קדימה"
                value={activeList.yearsAhead}
                onChange={(e) => onUpdateYearsAhead(Number(e.target.value))}
                className="px-2 py-1 text-xs font-mono-num rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-medium cursor-pointer"
              >
                {Array.from({ length: 30 }, (_, i) => i + 1).map((y) => (
                  <option key={y} value={y}>
                    {y} {y === 1 ? 'שנה' : 'שנים'}
                  </option>
                ))}
              </select>
            </div>
            {activeList.googleCalendarSummary && (
              <div className="flex items-center justify-between gap-2">
                <span>יומן מקושר</span>
                <span className="truncate max-w-[140px] text-slate-800 dark:text-slate-200 font-medium">
                  {activeList.googleCalendarSummary}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions & Exports */}
      {activeList && (
        <div className="surface-card rounded-2xl p-4 space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 pb-1">
            כלי הרשימה וייצוא
          </h3>

          <button
            type="button"
            onClick={onOpenListSettings}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer"
          >
            <Settings2 size={16} className="text-slate-500 shrink-0" />
            <span>הגדרות רשימה ושנים</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer"
          >
            <Share2 size={16} className="text-slate-500 shrink-0" />
            <span>קישור לדף תצוגה ייעודי</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCalendarImport('google')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer"
          >
            <FileUp size={16} className="text-slate-500 shrink-0" />
            <span>ייבוא מיומן Google / קובץ ICS</span>
          </button>

          <button
            type="button"
            onClick={onDownloadIcs}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 rounded-lg transition-colors cursor-pointer"
          >
            <Download size={16} className="text-slate-500 shrink-0" />
            <span>הורד קובץ ICS ליומן גוגל</span>
          </button>
        </div>
      )}

      {/* Account & Theme Controls */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            מראה ממשק
          </span>
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70"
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
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon size={13} />
              <span>כהה</span>
            </button>
          </div>
        </div>

        {user ? (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'משתמש מחובר'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="התנתק"
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors cursor-pointer"
            >
              <LogIn size={14} />
              <span>התחבר עם Google לשמירה וסנכרון</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
