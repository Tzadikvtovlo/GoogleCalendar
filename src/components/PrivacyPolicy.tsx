import React from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { useModalEscape } from '../lib/useModalEffects';

interface PrivacyPolicyContentProps {
  standalone?: boolean;
  onBackHome?: () => void;
}

const PrivacyPolicyContent: React.FC<PrivacyPolicyContentProps> = ({
  standalone = false,
  onBackHome,
}) => {
  return (
    <div className="space-y-6 text-stone-700 dark:text-purple-100/85 leading-relaxed">
      <div className="border-b border-amber-800/20 dark:border-amber-400/20 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-purple-900 dark:text-amber-300 text-xs font-semibold">
            <ShieldCheck size={16} />
            <span>שקיפות ואבטחת מידע</span>
          </div>
          <h1 className="text-2xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            מדיניות פרטיות / Privacy Policy
          </h1>
          <p className="text-xs text-stone-500 dark:text-purple-200/70">
            מערכת &quot;לוח עברי ליומן גוגל&quot; · עדכון אחרון: דצמבר 2026
          </p>
        </div>

        {standalone && onBackHome && (
          <a
            href="./"
            onClick={(e) => {
              e.preventDefault();
              onBackHome();
            }}
            className="royal-cta-btn inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg"
          >
            <ArrowRight size={15} />
            <span>חזרה לאפליקציה</span>
          </a>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          1. גישה לנתונים ואיסוף מידע בהתחברות (Data Access)
        </h2>
        <p className="text-sm">
          בעת התחברות מרצון לאתר באמצעות Google Sign-In, המערכת מבקשת אך ורק פרטי זהות בסיסיים (
          <code className="text-xs px-1.5 py-0.5 rounded bg-[#efe7d6] dark:bg-[#24133e]" dir="ltr">
            openid, email, profile
          </code>
          ): שם תצוגה, כתובת אימייל ומזהה משתמש ייחודי. פרטים אלו משמשים לזיהוי החשבון שלך ולהפרדה מוחלטת של הרשימות והאירועים שלך משל משתמשים אחרים. המערכת אינה אוספת נתונים מצרפיים או אנונימיים מחשבון Google.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          2. הגנת נתונים ושמירה בענן (Data Protection &amp; Storage)
        </h2>
        <p className="text-sm">
          כל התקשורת בין הדפדפן, שרתי Google ומסד הנתונים מוצפנת בתעבורה (HTTPS/TLS). רשימות האירועים, התאריכים העבריים והתבניות שאתה יוצר נשמרים ב־Cloud Firestore של Google Firebase תחת המזהה האישי שלך בלבד, עם חוקי אבטחה בשרת האוכפים שרק המשתמש המחובר יכול לצפות, לערוך או למחוק את נתוניו. אם תבחר באופן יזום להפעיל &quot;קישור צפייה ציבורי&quot; לרשימה מסוימת, יישמר עותק קריאה בלבד של פריטי התצוגה של אותה רשימה תחת מזהה אקראי.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          3. הרשאות יומן Google, שימוש מוגבל ואי־שיתוף (Google Calendar &amp; Limited Use)
        </h2>
        <p className="text-sm">
          הרשאות הגישה ליומן Google (
          <code className="text-xs px-1.5 py-0.5 rounded bg-[#efe7d6] dark:bg-[#24133e]" dir="ltr">
            calendar.calendarlist.readonly, calendar.calendars, calendar.events
          </code>
          ) וכן הרשאות הגישה האופציונליות לאנשי הקשר של Google (
          <code className="text-xs px-1.5 py-0.5 rounded bg-[#efe7d6] dark:bg-[#24133e]" dir="ltr">
            contacts.readonly, contacts
          </code>
          ) אינן מבוקשות בעת ההתחברות הרגילה לאתר, אלא אך ורק כאשר המשתמש בוחר באופן יזום ללחוץ על ייבוא או סנכרון ליומן או על ייבוא/ייצוא אנשי קשר ומאשר זאת במפורש.
        </p>
        <p className="text-sm">
          אסימון הגישה ליומן נשמר בזיכרון הדפדפן הזמני של ההפעלה הנוכחית בלבד, אינו נשמר בעוגיות או בשרתים חיצוניים, ונמחק מיד בהתנתקות או בסגירת הלשונית. המערכת אינה מוכרת, משכירה או משתפת מידע מיומן Google עם צדדים שלישיים, אינה משתמשת בו לפרסום, ואינה משתמשת בו לאימון מודלי AI/ML, בהתאם מלא ל־Google API Services User Data Policy (כולל דרישות Limited Use).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          4. שמירת מידע, מחיקה ויצירת קשר (Retention &amp; Deletion)
        </h2>
        <p className="text-sm">
          רשימות נשמרות עד למחיקתן על ידי המשתמש. ניתן למחוק אירועים או רשימות בכל עת מתוך הממשק, לכבות קישורי שיתוף ציבוריים, וכן לבטל את הרשאות הגישה של האפליקציה דרך הגדרות האבטחה של חשבון Google שלך. לשאלות או בקשות למחיקת פרופיל, ניתן לפנות לכתובת:{' '}
          <a
            href="mailto:q9411aa@gmail.com"
            className="text-purple-900 dark:text-amber-300 underline font-medium"
            dir="ltr"
          >
            q9411aa@gmail.com
          </a>
          .
        </p>
      </section>

      <section
        dir="ltr"
        className="p-4 rounded-xl surface-inset space-y-2 text-xs text-stone-600 dark:text-purple-200/75"
      >
        <div className="font-semibold text-purple-950 dark:text-amber-100">
          English Summary — Privacy Policy &amp; Google API Limited Use Disclosure
        </div>
        <p>
          <strong>Data Access &amp; Use:</strong> Luach Ivri uses Google Sign-In (openid, email, profile) solely to authenticate users and isolate private Hebrew event lists. Google Calendar scopes (calendar.calendarlist.readonly, calendar.calendars, calendar.events) and optional Google Contacts scopes (contacts.readonly, contacts) are requested separately and incrementally only upon explicit user action to import/sync calendar events or import/export contacts requested by the user. No aggregated or anonymized Google user data is collected.
        </p>
        <p>
          <strong>Data Transfer, Protection &amp; Retention:</strong> All traffic uses HTTPS/TLS. OAuth access tokens exist only in transient browser memory and are cleared upon sign-out or closing the tab; saved lists remain in Cloud Firestore under per-user security rules until deleted by the user. We do not sell, transfer, or use Google user data for advertising or AI/ML model training.
        </p>
        <p>
          The use of raw or derived user data received from Workspace APIs will adhere to the Google User Data Policy, including the Limited Use requirements. Revoke permissions anytime in Google Account settings or contact{' '}
          <a href="mailto:q9411aa@gmail.com" className="underline text-purple-900 dark:text-amber-300">
            q9411aa@gmail.com
          </a>{' '}
          for data deletion.
        </p>
      </section>
    </div>
  );
};

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ open, onClose }) => {
  useModalEscape(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="מדיניות פרטיות"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto surface-modal rounded-2xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="סגור"
          className="absolute top-4 left-4 p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
        >
          <X size={18} />
        </button>
        <PrivacyPolicyContent />
      </div>
    </div>
  );
};

export const PrivacyPolicyPage: React.FC<{ onBackHome: () => void }> = ({ onBackHome }) => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="surface-card rounded-2xl p-6 sm:p-10">
        <PrivacyPolicyContent standalone onBackHome={onBackHome} />
      </div>
    </div>
  );
};
