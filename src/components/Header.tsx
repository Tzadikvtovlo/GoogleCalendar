import React from 'react';
import { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';

export type AppView = 'events' | 'timeline' | 'templates';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  user: User | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onOpenSync: () => void;
  onOpenExcel: () => void;
  isSharedMode?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onSelectView,
  user,
  isSigningIn,
  onSignIn,
  onOpenSync,
  onOpenExcel,
  isSharedMode = false,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 w-full bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="h-[2px] w-full bg-gradient-to-l from-amber-500/80 via-blue-700 to-sky-500" />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <a
          href={isSharedMode ? './' : '#/'}
          onClick={(e) => {
            if (!isSharedMode) {
              e.preventDefault();
              onSelectView('events');
            }
          }}
          className="text-2xl font-bold font-display tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Luach Ivri · לוח עברי
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        {!isSharedMode ? (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => onSelectView('events')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'events'
                  ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              אירועים ורשימות
            </button>
            <button
              type="button"
              onClick={() => onSelectView('timeline')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'timeline'
                  ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              תצוגת לוח וציר זמן
            </button>
            <button
              type="button"
              onClick={() => onSelectView('templates')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'templates'
                  ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              תבניות ונוסחים
            </button>
            <button
              type="button"
              onClick={onOpenExcel}
              className="py-1 border-b-2 border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ייבוא מאקסל
            </button>
          </nav>
        ) : (
          <div className="hidden md:block text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
            תצוגת רשימה משותפת
          </div>
        )}

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {isSharedMode ? (
            <a
              href="./"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              צור רשימה משלך
            </a>
          ) : user ? (
            <button
              type="button"
              onClick={onOpenSync}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              סנכרן ליומן גוגל
            </button>
          ) : (
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'מתחבר...' : 'כניסה עם Google'}
            />
          )}
        </div>
      </div>
    </header>
  );
};
