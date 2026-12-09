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
          1. כללי ואיסוף מידע בהתחברות (Google Sign-In)
        </h2>
        <p className="text-sm">
          בעת התחברות לאתר באמצעות Google Sign-In, המערכת מבקשת אך ורק פרטי זהות בסיסיים (
          <code className="text-xs px-1.5 py-0.5 rounded bg-[#efe7d6] dark:bg-[#24133e]" dir="ltr">
            openid, email, profile
          </code>
          ): שם תצוגה, כתובת אימייל ומזהה משתמש ייחודי. פרטים אלו משמשים לזיהוי החשבון שלך ולהפרדה מוחלטת של הרשימות והאירועים שלך משל משתמשים אחרים.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          2. שמירת נתונים ואבטחה (Cloud Firestore)
        </h2>
        <p className="text-sm">
          רשימות האירועים, התאריכים העבריים והתבניות שאתה יוצר נשמרים במסד הנתונים Cloud Firestore של Google Firebase תחת המזהה האישי שלך בלבד. חוקי האבטחה של השרת אוכפים שרק המשתמש המחובר יכול לצפות, לערוך או למחוק את הנתונים שלו. אם תבחר באופן יזום להפעיל &quot;קישור צפייה ציבורי&quot; לרשימה מסוימת, יישמר עותק קריאה בלבד של אותה רשימה תחת מזהה אקראי.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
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
        <h2 className="text-base font-bold text-purple-950 dark:text-amber-100">
          4. שליטה בנתונים, מחיקה ויצירת קשר
        </h2>
        <p className="text-sm">
          ניתן למחוק רשימות או אירועים בכל עת מתוך הממשק, לכבות קישורי שיתוף ציבוריים, וכן לבטל את הרשאות הגישה של האפליקציה דרך הגדרות האבטחה של חשבון Google שלך. לשאלות או בקשות למחיקת פרופיל, ניתן לפנות לכתובת:{' '}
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
          Luach Ivri Calendar uses Google Sign-In (basic identity scopes: openid, email, profile) solely to authenticate users and isolate their private Hebrew event lists in Cloud Firestore. Google Calendar scopes are requested separately and only upon explicit user action to sync events to a selected calendar. Access tokens remain in transient browser memory only.
        </p>
        <p>
          Use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements. For support or data deletion requests, contact{' '}
          <a href="mailto:q9411aa@gmail.com" className="underline text-purple-900 dark:text-amber-300">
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="מדיניות פרטיות"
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
