import React from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';

interface PrivacyPolicyContentProps {
  standalone?: boolean;
  onBackHome?: () => void;
}

const PrivacyPolicyContent: React.FC<PrivacyPolicyContentProps> = ({
  standalone = false,
  onBackHome,
}) => {
  return (
    <div className="space-y-6 text-slate-700 dark:text-slate-300 leading-relaxed">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-blue-700 dark:text-blue-400 text-xs font-semibold">
            <ShieldCheck size={16} />
            <span>שקיפות ואבטחת מידע</span>
          </div>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            מדיניות פרטיות / Privacy Policy
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors"
          >
            <ArrowRight size={15} />
            <span>חזרה לאפליקציה</span>
          </a>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          1. כללי ואיסוף מידע בהתחברות (Google Sign-In)
        </h2>
        <p className="text-sm">
          בעת התחברות לאתר באמצעות Google Sign-In, המערכת מבקשת אך ורק פרטי זהות בסיסיים (
          <code className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800" dir="ltr">
            openid, email, profile
          </code>
          ): שם תצוגה, כתובת אימייל ומזהה משתמש ייחודי. פרטים אלו משמשים לזיהוי החשבון שלך ולהפרדה מוחלטת של הרשימות והאירועים שלך משל משתמשים אחרים.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          2. שמירת נתונים ואבטחה (Cloud Firestore)
        </h2>
        <p className="text-sm">
          רשימות האירועים, התאריכים העבריים והתבניות שאתה יוצר נשמרים במסד הנתונים Cloud Firestore של Google Firebase תחת המזהה האישי שלך בלבד. חוקי האבטחה של השרת אוכפים שרק המשתמש המחובר יכול לצפות, לערוך או למחוק את הנתונים שלו. אם תבחר באופן יזום להפעיל &quot;קישור צפייה ציבורי&quot; לרשימה מסוימת, יישמר עותק קריאה בלבד של אותה רשימה תחת מזהה אקראי.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          3. הרשאות סנכרון ליומן Google (Google Calendar API)
        </h2>
        <p className="text-sm">
          הרשאות הגישה ליומן Google (צפייה ברשימת היומנים, יצירת יומן משני וניהול אירועים) אינן מבוקשות בעת ההתחברות הרגילה לאתר, אלא אך ורק כאשר המשתמש בוחר ללחוץ על &quot;סנכרן ליומן גוגל&quot; ומאשר זאת במפורש.
        </p>
        <p className="text-sm">
          אסימון הגישה ליומן נשמר בזיכרון הדפדפן הזמני של ההפעלה הנוכחית בלבד, אינו נשמר בשרתים חיצוניים, ומשמש אך ורק ליצירה, עדכון ומחיקה של אירועי הלוח העברי ביומן שבחרת. המערכת אינה מוכרת, משכירה או משתפת מידע מיומן Google עם צדדים שלישיים או למטרות פרסום, בהתאם למדיניות השימוש המוגבל של Google (Google API Services User Data Policy).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          4. שליטה בנתונים, מחיקה ויצירת קשר
        </h2>
        <p className="text-sm">
          ניתן למחוק רשימות או אירועים בכל עת מתוך הממשק, לכבות קישורי שיתוף ציבוריים, וכן לבטל את הרשאות הגישה של האפליקציה דרך הגדרות האבטחה של חשבון Google שלך. לשאלות או בקשות למחיקת פרופיל, ניתן לפנות לכתובת:{' '}
          <a
            href="mailto:q9411aa@gmail.com"
            className="text-blue-700 dark:text-blue-400 underline font-medium"
            dir="ltr"
          >
            q9411aa@gmail.com
          </a>
          .
        </p>
      </section>

      <section
        dir="ltr"
        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400"
      >
        <div className="font-semibold text-slate-800 dark:text-slate-200">
          English Summary — Privacy Policy &amp; Google API Limited Use Disclosure
        </div>
        <p>
          Luach Ivri Calendar uses Google Sign-In (basic identity scopes: openid, email, profile) solely to authenticate users and isolate their private Hebrew event lists in Cloud Firestore. Google Calendar scopes are requested separately and only upon explicit user action to sync events to a selected calendar. Access tokens remain in transient browser memory only.
        </p>
        <p>
          Use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements. For support or data deletion requests, contact{' '}
          <a href="mailto:q9411aa@gmail.com" className="underline text-blue-700 dark:text-blue-400">
            q9411aa@gmail.com
          </a>
          .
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
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="מדיניות פרטיות"
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="סגור"
          className="absolute top-4 left-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-sm">
        <PrivacyPolicyContent standalone onBackHome={onBackHome} />
      </div>
    </div>
  );
};
