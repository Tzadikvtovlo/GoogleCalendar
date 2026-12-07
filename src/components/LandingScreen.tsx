import React, { useMemo, useState } from 'react';
import { HDate } from '@hebcal/hdate';
import {
  ArrowLeft,
  Calendar,
  FileSpreadsheet,
  Link2,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  formatGregorianDate,
  formatHebrewDate,
  getParashaForHDate,
} from '../lib/hebrewEngine';

interface LandingScreenProps {
  onSignIn: () => void;
  onEnterDemo: () => void;
  isSigningIn: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenPrivacy?: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onSignIn,
  onEnterDemo,
  isSigningIn,
  theme,
  onToggleTheme,
  onOpenPrivacy,
}) => {
  const [previewTab, setPreviewTab] = useState<'agenda' | 'calendar'>('agenda');

  const todayInfo = useMemo(() => {
    const now = new Date();
    const hd = new HDate(now);
    return {
      hebrewDate: formatHebrewDate(hd.getDate(), hd.getMonth(), hd.getFullYear()),
      gregDate: formatGregorianDate(now),
      parasha: getParashaForHDate(hd),
    };
  }, []);

  const showcaseItems = [
    {
      name: 'יוסי כהן',
      typeLabel: 'יום הולדת · בר מצווה (גיל 13)',
      hebDate: 'י״ב באדר ב׳ תשפ״ז',
      gregDate: '21/03/2027',
      countdown: 'בעוד 18 ימים',
      calendarTitle: 'בר מצווה ליוסי כהן — גיל 13!',
      calendarDesc: 'מזל טוב לרגל הגיעו למצוות · פרשת צו',
    },
    {
      name: 'דוד ושרה לוי',
      typeLabel: 'יום נישואין · שנה 15',
      hebDate: 'ט״ו באב תשפ״ז',
      gregDate: '18/08/2027',
      countdown: 'בעוד 5 חודשים',
      calendarTitle: 'יום נישואין שמח לדוד ושרה לוי (15)',
      calendarDesc: 'ברכות לרגל 15 שנות נישואין · ט״ו באב',
    },
    {
      name: 'אברהם בן יצחק מזרחי',
      typeLabel: 'יום פטירה (יארצייט)',
      hebDate: 'י״ח באדר א׳ תשפ״ז',
      gregDate: '25/02/2027',
      countdown: 'בשנה הבאה',
      calendarTitle: 'יארצייט — אברהם בן יצחק מזרחי (שנה 22)',
      calendarDesc: 'יום הזיכרון לפטירה · י״ח באדר א׳',
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Subtle Top Controls Bar (keeps Header 3-zone clean while exposing Light/Dark immediately) */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>מערכת תאריכים עבריים · סנכרון חכם ליומן Google ולייצוא ICS</span>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800"
          role="group"
          aria-label="בחירת מצב תצוגה"
        >
          <button
            type="button"
            onClick={() => {
              if (theme !== 'light') onToggleTheme();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              theme === 'light'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sun size={13} />
            <span>מצב בהיר</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (theme !== 'dark') onToggleTheme();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              theme === 'dark'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Moon size={13} />
            <span>מצב כהה</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Split Hero (7 cols editorial statement + 5 cols live Hebrew calendar desk showcase) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Hero Copy & Primary Actions */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-8 sm:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60">
                Luach Ivri
              </span>
              <span>ימי הולדת</span>
              <span aria-hidden="true">·</span>
              <span>ימי נישואין</span>
              <span aria-hidden="true">·</span>
              <span>יארצייט וציוני דרך</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold font-display text-slate-900 dark:text-white leading-[1.12] tracking-tight">
              תאריכים עבריים ביומן גוגל, בפשטות ובדיוק מלא
            </h1>

            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              נהלו רשימות מסודרות למשפחה וקהילה, המירו טבלאות אקסל, קישורי Google Sheets וקבצי ICS בלחיצה, או ייבאו ישירות יומן Google קיים לעריכה — עם חישוב שקיעה, כללי אדר א׳/ב׳ וניסוחים מותאמים אישית.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3.5">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'מתחבר לחשבון Google...' : 'התחבר עם Google לשמירה וסנכרון'}
              />
              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center gap-2 px-5 h-10 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>כניסה מיידית ללא התחברות</span>
                <ArrowLeft size={15} />
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              התחברות בסיסית לשמירה בענן · בקשת הרשאת יומן מוצגת אך ורק בעת סנכרון יומן Google
            </div>
          </div>
        </div>

        {/* Live Interactive Hebrew Calendar Desk Showcase */}
        <div className="lg:col-span-5 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="celestial-header px-6 py-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-blue-100/90">
              <span>היום בלוח העברי</span>
              <span className="font-mono-num">{todayInfo.gregDate}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-2xl font-bold font-display tracking-tight">
                {todayInfo.hebrewDate}
              </div>
              <div className="text-xs text-amber-200 font-medium whitespace-nowrap">
                פרשת {todayInfo.parasha}
              </div>
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                תצוגה חיה מתוך הרשימה
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewTab('agenda')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    previewTab === 'agenda'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  לוח אירועים
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('calendar')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    previewTab === 'calendar'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  איך ייראה בגוגל
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200/75 dark:divide-slate-800/80">
              {showcaseItems.map((item) => (
                <div key={item.name} className="py-3 first:pt-1 last:pb-1 space-y-1">
                  {previewTab === 'agenda' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </span>
                        <span className="text-xs font-mono-num text-blue-700 dark:text-blue-400 font-medium">
                          {item.gregDate}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{item.typeLabel}</span>
                        <span>{item.hebDate}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.calendarTitle}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.calendarDesc} · {item.hebDate}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              ניתן לבדוק ולנסות הכל באופן מיידי במצב מקומי, או להתחבר לסנכרון מלא.
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Capabilities Bento Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Wide — Precision Halachic & Hebrew Date Engine */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                01. מנוע המרה מדויק
              </div>
              <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                שקיעה, אדר א׳/ב׳, ימי ל׳ וציוני דרך
              </h2>
            </div>
            <Calendar size={20} className="text-blue-700 dark:text-blue-400 shrink-0 mt-1" />
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            כל תאריך לועזי מוצג מיד כהשוואה בין לפני השקיעה לאחרי השקיעה. בשנה מעוברת תוכלו לקבוע אדר א׳, אדר ב׳ או שניהם לימי הולדת באדר רגיל, והמערכת מדגישה אוטומטית חלאקה (3), בת מצווה (12) ובר מצווה (13).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                חישוב שקיעה
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                הסטה אוטומטית ליום העברי הבא במידת הצורך
              </div>
            </div>
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                טווח שנים גמיש
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                חישוב 1 עד 30 שנים קדימה
              </div>
            </div>
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                סנכרון נקי מכפילויות
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                עדכון אירועים קיימים ללא כפילות גם בייצוא חוזר
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Flexible Importers */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                  02. ייבוא מכל מקור
                </div>
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                  אקסל, Google Sheets וקבצי ICS
                </h2>
              </div>
              <FileSpreadsheet
                size={20}
                className="text-amber-700 dark:text-amber-400 shrink-0 mt-1"
              />
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              זיהוי חכם של גיליונות מרובים ומספר טבלאות באותו גיליון, מיפוי טורים מסך אחר מסך, או טעינת קובץ יומן קיים (`.ics`) עם איחוד אוטומטי של מופעים שנתיים.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            אקסל (.xlsx/.csv) · קישור Google Sheets · קבצי iCalendar (.ics)
          </div>
        </div>

        {/* Card 3: Direct Google Calendar Import & Edit */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  03. חיבור דו-כיווני
                </div>
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                  עריכה ישירה של יומן Google קיים
                </h2>
              </div>
              <Link2 size={20} className="text-blue-700 dark:text-blue-400 shrink-0 mt-1" />
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              משכו יומן קיים מחשבון ה-Google שלכם, עדכנו תאריכים עבריים, שמות וניסוחים בממשק נוח, וסנכרנו בחזרה — האירועים המקוריים יוחלפו או יעודכנו בצורה מסודרת.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            תומך ביצירת יומן משני ייעודי או בעדכון יומן קיים
          </div>
        </div>

        {/* Card 4: Wide — Dynamic Templates & Dedicated Shared View */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                  04. התאמה אישית ושיתוף
                </div>
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                  תבניות מלל דינמיות ודף צפייה למשפחה
                </h2>
              </div>
              <SlidersHorizontal
                size={20}
                className="text-amber-700 dark:text-amber-400 shrink-0 mt-1"
              />
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              שנו את נוסח הכותרת והתיאור לכל סוג אירוע או לאירוע יחיד באמצעות תגיות כמו{' '}
              <span className="font-mono-num text-xs">{'{{שם מלא}}'}</span>,{' '}
              <span className="font-mono-num text-xs">{'{{גיל_באותיות}}'}</span>{' '}
              ו-<span className="font-mono-num text-xs">{'{{פרשה}}'}</span> — ושתפו דף ציר זמן ציבורי לקריאה בלבד.
            </p>
          </div>

          <div className="surface-inset rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              דוגמה לניסוח ביומן: מזל טוב ליוסי כהן — י״ג במצוות (ט״ו באדר)
            </span>
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
              צפייה מודפסת · שיתוף קישור
            </span>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="pt-5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>Luach Ivri (לוח עברי) — Hebrew Calendar Date Management &amp; Sync</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleTheme}
            className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
          >
            עבור ל{theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
          </button>
          <span aria-hidden="true">·</span>
          <a
            href="/privacy.html"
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
        </div>
      </footer>
    </div>
  );
};
