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
      calendarTitle: 'בר מצווה ליוסי כהן — גיל 13!',
      calendarDesc: 'מזל טוב לרגל הגיעו למצוות · פרשת צו',
    },
    {
      name: 'דוד ושרה לוי',
      typeLabel: 'יום נישואין · שנה 15',
      hebDate: 'ט״ו באב תשפ״ז',
      gregDate: '18/08/2027',
      calendarTitle: 'יום נישואין שמח לדוד ושרה לוי (15)',
      calendarDesc: 'ברכות לרגל 15 שנות נישואין · ט״ו באב',
    },
    {
      name: 'אברהם בן יצחק מזרחי',
      typeLabel: 'יום פטירה (יארצייט)',
      hebDate: 'י״ח באדר א׳ תשפ״ז',
      gregDate: '25/02/2027',
      calendarTitle: 'יארצייט — אברהם בן יצחק מזרחי (שנה 22)',
      calendarDesc: 'יום הזיכרון לפטירה · י״ח באדר א׳',
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Subtle Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-purple-950 dark:text-purple-200/80">
        <span>מערכת תאריכים עבריים · סנכרון חכם ליומן Google ולייצוא ICS</span>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#fffdf7]/95 dark:bg-[#1a0f2e]/95 border border-amber-900/35 dark:border-amber-400/30 shadow-xs"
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
                ? 'royal-cta-btn shadow-xs'
                : 'text-stone-600 dark:text-purple-200/80 hover:text-purple-950 dark:hover:text-amber-200'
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
                ? 'gold-foil-btn font-semibold shadow-xs'
                : 'text-stone-600 dark:text-purple-200/80 hover:text-purple-950 dark:hover:text-amber-200'
            }`}
          >
            <Moon size={13} />
            <span>מצב כהה</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Split Hero (7 cols Matte-to-Sparkling Gold + Deep Plum hero card, 5 cols Royal Plum Calendar Desk) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Hero Copy & Primary Actions */}
        <div className="lg:col-span-7 gold-matte-card rounded-2xl overflow-hidden flex flex-col">
          <div className="gold-hairline w-full" />
          <div className="p-8 sm:p-10 flex-1 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-purple-950 dark:text-amber-300">
                <span className="font-mono-num uppercase tracking-widest text-[#3b0764] dark:text-amber-200">
                  Luach Ivri
                </span>
                <span aria-hidden="true" className="text-purple-900/50 dark:text-amber-400/50">
                  |
                </span>
                <span>ימי הולדת</span>
                <span aria-hidden="true">·</span>
                <span>ימי נישואין</span>
                <span aria-hidden="true">·</span>
                <span>יארצייט וציוני דרך</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold font-display text-[#20053d] dark:text-[#fef9eb] leading-[1.12] tracking-tight">
                תאריכים עבריים ביומן גוגל, בפשטות ובדיוק מלא
              </h1>

              <p className="text-base text-[#2b0c4b] dark:text-purple-100/85 leading-relaxed max-w-xl">
                נהלו רשימות מסודרות למשפחה וקהילה, המירו טבלאות אקסל, קישורי Google Sheets וקבצי ICS בלחיצה, או ייבאו ישירות יומן Google קיים לעריכה — עם חישוב שקיעה, כללי אדר א׳/ב׳ וניסוחים מותאמים אישית.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3.5">
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  label={
                    isSigningIn
                      ? 'מתחבר לחשבון Google...'
                      : 'התחבר עם Google לשמירה וסנכרון'
                  }
                />
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="royal-cta-btn inline-flex items-center gap-2 px-5 h-10 text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <span>כניסה מיידית ללא התחברות</span>
                  <ArrowLeft size={15} />
                </button>
              </div>

              <div className="text-xs font-medium text-[#2d0f4d] dark:text-purple-200/75">
                התחברות בסיסית לשמירה בענן · בקשת הרשאת יומן מוצגת אך ורק בעת סנכרון יומן Google
              </div>
            </div>
          </div>
        </div>

        {/* Live Interactive Hebrew Calendar Desk Showcase */}
        <div className="lg:col-span-5 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="royal-plum-surface px-6 py-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-amber-200/90">
              <span>היום בלוח העברי</span>
              <span className="font-mono-num">{todayInfo.gregDate}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <div className="text-2xl font-bold font-display tracking-tight text-white">
                {todayInfo.hebrewDate}
              </div>
              <div className="text-xs text-amber-300 font-semibold whitespace-nowrap">
                פרשת {todayInfo.parasha}
              </div>
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-purple-950 dark:text-amber-100">
                תצוגה חיה מתוך הרשימה
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#efe7d6]/80 dark:bg-[#140a24] border border-amber-700/20 dark:border-amber-400/20">
                <button
                  type="button"
                  onClick={() => setPreviewTab('agenda')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    previewTab === 'agenda'
                      ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs'
                      : 'text-stone-600 dark:text-purple-200/80'
                  }`}
                >
                  לוח אירועים
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('calendar')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    previewTab === 'calendar'
                      ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 shadow-xs'
                      : 'text-stone-600 dark:text-purple-200/80'
                  }`}
                >
                  איך ייראה בגוגל
                </button>
              </div>
            </div>

            <div className="divide-y divide-amber-800/15 dark:divide-amber-400/15">
              {showcaseItems.map((item) => (
                <div key={item.name} className="py-3 first:pt-1 last:pb-1 space-y-1">
                  {previewTab === 'agenda' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-purple-950 dark:text-amber-50">
                          {item.name}
                        </span>
                        <span className="text-xs font-mono-num text-amber-800 dark:text-amber-300 font-semibold">
                          {item.gregDate}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-purple-200/75">
                        <span>{item.typeLabel}</span>
                        <span>{item.hebDate}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold text-purple-950 dark:text-amber-50">
                        {item.calendarTitle}
                      </div>
                      <div className="text-xs text-stone-600 dark:text-purple-200/75">
                        {item.calendarDesc} · {item.hebDate}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-amber-800/15 dark:border-amber-400/15 text-[11px] text-stone-600 dark:text-purple-200/70">
              ניתן לבדוק ולנסות הכל באופן מיידי במצב מקומי, או להתחבר לסנכרון מלא.
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Capabilities Bento Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Wide — Royal Plum & Gold Engine Overview */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-purple-800 dark:text-amber-300">
                01. מנוע המרה מדויק
              </div>
              <h2 className="text-xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
                שקיעה, אדר א׳/ב׳, ימי ל׳ וציוני דרך
              </h2>
            </div>
            <Calendar
              size={20}
              className="text-purple-900 dark:text-amber-300 shrink-0 mt-1"
            />
          </div>

          <p className="text-sm text-stone-700 dark:text-purple-100/80 leading-relaxed">
            כל תאריך לועזי מוצג מיד כהשוואה בין לפני השקיעה לאחרי השקיעה. בשנה מעוברת תוכלו לקבוע אדר א׳, אדר ב׳ או שניהם לימי הולדת באדר רגיל, והמערכת מדגישה אוטומטית חלאקה (3), בת מצווה (12) ובר מצווה (13).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-purple-950 dark:text-amber-100">
                התחשבות בשקיעה
              </div>
              <div className="text-xs text-stone-600 dark:text-purple-200/75">
                סימון &quot;אחרי שקיעה&quot; מסיט אוטומטית ליום העברי הבא
              </div>
            </div>
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-purple-950 dark:text-amber-100">
                טווח שנים גמיש
              </div>
              <div className="text-xs text-stone-600 dark:text-purple-200/75 font-mono-num">
                חישוב 1 עד 30 שנים קדימה
              </div>
            </div>
            <div className="surface-inset rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-purple-950 dark:text-amber-100">
                סנכרון נקי מכפילויות
              </div>
              <div className="text-xs text-stone-600 dark:text-purple-200/75">
                עדכון אירועים קיימים ללא כפילות גם בייצוא חוזר
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Matte Gold Highlight Card — Flexible Importers */}
        <div className="lg:col-span-5 gold-matte-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#3b0764] dark:text-amber-300">
                  02. ייבוא מכל מקור
                </div>
                <h2 className="text-xl font-bold font-display text-[#20053d] dark:text-[#fef9eb]">
                  אקסל, Google Sheets וקבצי ICS
                </h2>
              </div>
              <FileSpreadsheet
                size={20}
                className="text-[#3b0764] dark:text-amber-300 shrink-0 mt-1"
              />
            </div>

            <p className="text-sm text-[#2b0c4b] dark:text-purple-100/85 leading-relaxed">
              זיהוי חכם של גיליונות מרובים ומספר טבלאות באותו גיליון, מיפוי טורים מסך אחר מסך, או טעינת קובץ יומן קיים (`.ics`) עם איחוד אוטומטי של מופעים שנתיים.
            </p>
          </div>

          <div className="pt-3 border-t border-purple-950/20 dark:border-amber-400/20 text-xs text-[#2b0c4b] dark:text-amber-200/85 font-semibold">
            אקסל (.xlsx/.csv) · קישור Google Sheets · קבצי iCalendar (.ics)
          </div>
        </div>

        {/* Card 3: Direct Google Calendar Import & Edit */}
        <div className="lg:col-span-5 royal-plum-surface rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4 border border-amber-400/35 shadow-lg">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-amber-300">
                  03. חיבור דו-כיווני
                </div>
                <h2 className="text-xl font-bold font-display text-white">
                  עריכה ישירה של יומן Google קיים
                </h2>
              </div>
              <Link2 size={20} className="text-amber-300 shrink-0 mt-1" />
            </div>

            <p className="text-sm text-purple-100/85 leading-relaxed">
              משכו יומן קיים מחשבון ה-Google שלכם, עדכנו תאריכים עבריים, שמות וניסוחים בממשק נוח, וסנכרנו בחזרה — האירועים המקוריים יוחלפו או יעודכנו בצורה מסודרת.
            </p>
          </div>

          <div className="pt-3 border-t border-amber-300/25 text-xs text-amber-200/90">
            תומך ביצירת יומן משני ייעודי או בעדכון יומן קיים
          </div>
        </div>

        {/* Card 4: Wide — Dynamic Templates & Dedicated Shared View */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  04. התאמה אישית ושיתוף
                </div>
                <h2 className="text-xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
                  תבניות מלל דינמיות ודף צפייה למשפחה
                </h2>
              </div>
              <SlidersHorizontal
                size={20}
                className="text-purple-900 dark:text-amber-300 shrink-0 mt-1"
              />
            </div>

            <p className="text-sm text-stone-700 dark:text-purple-100/80 leading-relaxed">
              שנו את נוסח הכותרת והתיאור לכל סוג אירוע או לאירוע יחיד באמצעות תגיות כמו{' '}
              <span className="font-mono-num text-xs text-purple-900 dark:text-amber-300">
                {'{{שם מלא}}'}
              </span>
              ,{' '}
              <span className="font-mono-num text-xs text-purple-900 dark:text-amber-300">
                {'{{גיל_באותיות}}'}
              </span>{' '}
              ו-
              <span className="font-mono-num text-xs text-purple-900 dark:text-amber-300">
                {'{{פרשה}}'}
              </span>{' '}
              — ושתפו דף ציר זמן ציבורי לקריאה בלבד.
            </p>
          </div>

          <div className="surface-inset rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-purple-950 dark:text-amber-100">
              דוגמה לניסוח ביומן: מזל טוב ליוסי כהן — י״ג במצוות (ט״ו באדר)
            </span>
            <span className="text-stone-600 dark:text-purple-200/75 whitespace-nowrap">
              צפייה מודפסת · שיתוף קישור
            </span>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="pt-5 border-t border-purple-950/20 dark:border-amber-400/20 flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-purple-950 dark:text-purple-200/80">
        <span>Luach Ivri (לוח עברי) — Hebrew Calendar Date Management &amp; Sync</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleTheme}
            className="text-purple-900 dark:text-amber-200 hover:text-amber-800 dark:hover:text-amber-300 cursor-pointer font-medium"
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
            className="text-purple-900 dark:text-amber-200 hover:text-amber-800 dark:hover:text-amber-300 underline underline-offset-4"
          >
            מדיניות פרטיות / Privacy Policy
          </a>
        </div>
      </footer>
    </div>
  );
};
