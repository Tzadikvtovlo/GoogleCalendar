import React from 'react';
import { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';

export type AppView = 'events' | 'timeline' | 'templates' | 'contacts';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  user: User | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onOpenSync: () => void;
  onOpenExcel: () => void;
  isSharedMode?: boolean;
  hasPendingSync?: boolean;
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
  hasPendingSync = false,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 w-full bg-[#fffdf8]/88 dark:bg-[#110820]/88 backdrop-blur-xl border-b border-amber-800/20 dark:border-amber-400/20">
      <div className="gold-hairline w-full" />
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
          className="text-2xl font-bold font-display tracking-tight text-purple-950 dark:text-amber-100 whitespace-nowrap shrink-0"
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
                  ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              אירועים ורשימות
            </button>
            <button
              type="button"
              onClick={() => onSelectView('timeline')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'timeline'
                  ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              תצוגת לוח וציר זמן
            </button>
            <button
              type="button"
              onClick={() => onSelectView('templates')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'templates'
                  ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              תבניות ונוסחים
            </button>
            <button
              type="button"
              onClick={() => onSelectView('contacts')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === 'contacts'
                  ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
              }`}
            >
              אנשי קשר
            </button>
            <button
              type="button"
              onClick={onOpenExcel}
              className="py-1 border-b-2 border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ייבוא מאקסל
            </button>
          </nav>
        ) : (
          <div className="hidden md:block text-sm text-stone-600 dark:text-purple-200/75 whitespace-nowrap">
            תצוגת רשימה משותפת
          </div>
        )}

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {isSharedMode ? (
            <a
              href="./"
              className="royal-cta-btn px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0"
            >
              צור רשימה משלך
            </a>
          ) : user ? (
            <button
              type="button"
              onClick={onOpenSync}
              title={
                hasPendingSync
                  ? 'יש שינויים ברשימה שטרם סונכרנו ליומן Google'
                  : 'סנכרן ליומן גוגל'
              }
              className="royal-cta-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasPendingSync && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-300 dark:bg-amber-400 animate-pulse"
                  aria-label="ממתין לסנכרון"
                />
              )}
              <span>סנכרן ליומן גוגל</span>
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
