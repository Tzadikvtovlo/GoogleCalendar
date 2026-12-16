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
  showAppNav?: boolean;
  hasPendingSync?: boolean;
  contactsCount?: number;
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
  showAppNav = true,
  hasPendingSync = false,
  contactsCount = 0,
}) => {
  const navItems: Array<{ key: AppView; label: string; badge?: number }> = [
    { key: 'events', label: 'אירועים ורשימות' },
    { key: 'timeline', label: 'תצוגת לוח וציר זמן' },
    { key: 'templates', label: 'תבניות ונוסחים' },
    { key: 'contacts', label: 'אנשי קשר', badge: contactsCount },
  ];

  return (
    <header className="no-print sticky top-0 z-30 w-full bg-[#fffdf8]/88 dark:bg-[#110820]/88 backdrop-blur-xl border-b border-amber-800/20 dark:border-amber-400/20">
      <div className="gold-hairline w-full" />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <a
          href={isSharedMode ? './' : '#/'}
          onClick={(e) => {
            if (!isSharedMode) {
              e.preventDefault();
              onSelectView('events');
            }
          }}
          className="text-xl sm:text-2xl font-bold font-display tracking-tight text-purple-950 dark:text-amber-100 whitespace-nowrap shrink-0"
        >
          Luach Ivri · לוח עברי
        </a>

        {/* Zone 2: Clean single-line text navigation links (Desktop) */}
        {!isSharedMode && showAppNav ? (
          <nav className="hidden lg:flex items-center gap-4 xl:gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectView(item.key)}
                className={`py-1 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeView === item.key
                    ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                    : 'border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-900 dark:text-amber-200">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={onOpenExcel}
              className="py-1 border-b-2 border-transparent text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ייבוא מאקסל
            </button>
          </nav>
        ) : isSharedMode ? (
          <div className="hidden lg:block text-sm text-stone-600 dark:text-purple-200/75 whitespace-nowrap">
            תצוגת רשימה משותפת
          </div>
        ) : null}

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
              className="royal-cta-btn inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Mobile / Narrow Viewport Navigation Strip */}
      {!isSharedMode && showAppNav && (
        <nav
          aria-label="ניווט ראשי במובייל"
          className="flex lg:hidden flex-wrap items-center gap-x-4 gap-y-1.5 px-4 pb-2.5 pt-1 border-t border-amber-800/10 dark:border-amber-400/10 text-xs font-medium"
        >
          {navItems.map((item) => (
            <button
              key={`mob_${item.key}`}
              type="button"
              onClick={() => onSelectView(item.key)}
              className={`py-1 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === item.key
                  ? 'border-purple-900 text-purple-950 dark:border-amber-400 dark:text-amber-300 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-purple-200/75'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono-num rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-900 dark:text-amber-200">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={onOpenExcel}
            className="py-1 border-b-2 border-transparent text-stone-600 dark:text-purple-200/75 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ייבוא מאקסל
          </button>
        </nav>
      )}
    </header>
  );
};
