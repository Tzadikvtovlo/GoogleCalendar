import React from 'react';
import { Calendar, FileSpreadsheet, SlidersHorizontal } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface LandingScreenProps {
  onSignIn: () => void;
  onEnterDemo: () => void;
  isSigningIn: boolean;
  onOpenPrivacy?: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onSignIn,
  onEnterDemo,
  isSigningIn,
  onOpenPrivacy,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-10">
      {/* Hero */}
      <div className="surface-card rounded-2xl p-8 sm:p-12 space-y-6">
        <div className="space-y-4 max-w-2xl">
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 tracking-wide">
            ימי הולדת · ימי נישואין · יארצייט
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold font-display text-slate-900 dark:text-white leading-tight">
            תאריכים עבריים ביומן גוגל, בפשטות ובדיוק מלא
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            נהלו רשימות נפרדות למשפחה וקהילה, המירו קבצי אקסל מרובי גיליונות וטבלאות או קישורי Google Sheets בלחיצה, הגדירו כללי אדר א׳/ב׳, לפני/אחרי שקיעה וניסוחים מותאמים — וסנכרנו ישירות ליומן Google או לקובץ ICS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3.5 pt-2">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'מתחבר לחשבון Google...' : 'התחבר עם Google לשמירה וסנכרון'}
          />
          <button
            type="button"
            onClick={onEnterDemo}
            className="px-5 py-2.5 h-10 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            נסו את המערכת ללא התחברות
          </button>
        </div>
      </div>

      {/* 3 Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="surface-card rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-sky-100/80 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center">
            <Calendar size={18} />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            חישוב עברי חכם וללא כפילויות
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            תמיכה מלאה בשקיעה, כללי אדר א׳/ב׳ לימי הולדת באדר רגיל, בחירת טווח שנים קדימה, וחישוב אוטומטי של גיל, חלאקה (3), בת מצווה (12) ובר מצווה (13).
          </p>
        </div>

        <div className="surface-card rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-teal-100/80 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <FileSpreadsheet size={18} />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            אקסל מרובה טבלאות ו-Google Sheets
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            העלו קבצי אקסל עם גיליונות מרובים או מספר טבלאות באותו גיליון, או הדביקו קישור Google Sheets — ומפו כל טבלה בנפרד מסך אחר מסך.
          </p>
        </div>

        <div className="surface-card rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <SlidersHorizontal size={18} />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            תבניות מלל וניסוחים מותאמים
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            עצבו את נוסח הכותרת והתיאור לכל סוג אירוע או לאירוע בודד עם תגיות חכמות, סנכרנו ישירות ליומן גוגל, הורידו ICS או שתפו דף צפייה ייעודי.
          </p>
        </div>
      </div>

      <footer className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>לוח עברי ליומן גוגל — ניהול רשימות תאריכים עבריים</span>
        <a
          href="/?privacy=1"
          onClick={(e) => {
            if (onOpenPrivacy) {
              e.preventDefault();
              onOpenPrivacy();
            }
          }}
          className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 underline underline-offset-4"
        >
          מדיניות פרטיות / Privacy Policy
        </a>
      </footer>
    </div>
  );
};
