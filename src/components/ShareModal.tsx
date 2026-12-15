import React, { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { EventListDoc } from '../types/calendar';
import { useModalEscape } from '../lib/useModalEffects';

interface ShareModalProps {
  open: boolean;
  list: EventListDoc;
  onClose: () => void;
  onToggleShare: (enable: boolean, allowSubmissions?: boolean) => Promise<string>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  list,
  onClose,
  onToggleShare,
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [allowSubmissions, setAllowSubmissions] = useState(Boolean(list.allowSubmissions));

  React.useEffect(() => {
    if (open) {
      setAllowSubmissions(Boolean(list.allowSubmissions));
    }
  }, [open, list.allowSubmissions]);

  useModalEscape(open, onClose, isUpdating);

  if (!open) return null;

  const shareUrl = list.shareId
    ? `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(list.shareId)}`
    : '';

  const handleToggle = async () => {
    setIsUpdating(true);
    try {
      await onToggleShare(!list.shareEnabled, allowSubmissions);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleSubmissions = async (nextVal: boolean) => {
    setAllowSubmissions(nextVal);
    if (list.shareEnabled) {
      setIsUpdating(true);
      try {
        await onToggleShare(true, nextVal);
      } finally {
        setIsUpdating(false);
      }
    }
  };

  const handleRefreshSnapshot = async () => {
    setIsUpdating(true);
    try {
      await onToggleShare(true, allowSubmissions);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isUpdating) onClose();
      }}
    >
      <div className="w-full max-w-lg surface-modal rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            דף תצוגה ייעודי ושיתוף רשימה
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-stone-600 dark:text-purple-100/80 leading-relaxed">
          ניתן להפעיל קישור ציבורי לקריאה בלבד עבור הדף הייעודי שמציג את האירועים הקרובים, ציוני הדרך וציר הזמן של הרשימה <strong className="font-semibold text-purple-950 dark:text-amber-200">{list.name}</strong> — מושלם לשיתוף עם בני משפחה בלי לתת גישת עריכה.
        </p>

        <div className="flex items-center justify-between p-4 rounded-xl surface-inset">
          <div>
            <div className="text-sm font-medium text-purple-950 dark:text-amber-50">
              {list.shareEnabled ? 'שיתוף הדף פעיל' : 'שיתוף הדף כבוי'}
            </div>
            <div className="text-xs text-stone-600 dark:text-purple-200/70 mt-0.5">
              {list.shareEnabled
                ? 'כל מי שמחזיק בקישור יכול לצפות בלוח האירועים'
                : 'הרשימה פרטית לחשבון שלך בלבד'}
            </div>
          </div>

          <button
            type="button"
            disabled={isUpdating}
            onClick={handleToggle}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
              list.shareEnabled
                ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-100'
                : 'royal-cta-btn'
            }`}
          >
            {isUpdating
              ? 'מעדכן...'
              : list.shareEnabled
              ? 'כבה שיתוף'
              : 'הפעל קישור צפייה'}
          </button>
        </div>

        <label className="flex items-start gap-2.5 p-3.5 rounded-xl surface-inset text-xs text-stone-700 dark:text-purple-100 cursor-pointer">
          <input
            type="checkbox"
            disabled={isUpdating}
            checked={allowSubmissions}
            onChange={(e) => void handleToggleSubmissions(e.target.checked)}
            className="mt-0.5 rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
          />
          <span>
            <strong className="font-semibold text-purple-950 dark:text-amber-100 block">
              אפשר למבקרים לשלוח הצעה לתאריך חדש (&quot;הוסף את התאריך שלך&quot;)
            </strong>
            <span className="text-[11px] text-stone-600 dark:text-purple-200/75 block mt-0.5 leading-relaxed">
              בני משפחה יוכלו למלא טופס קצר בדף השיתוף. כל הצעה תמתין לאישור שלך לפני שתיכנס לרשימה (פרטי מייל וטלפון נשמרים לבעל הרשימה בלבד ולא נחשפים לציבור).
            </span>
          </span>
        </label>

        {list.shareEnabled && shareUrl && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                dir="ltr"
                className="flex-1 px-3 py-2 text-xs font-mono-num rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-700 dark:text-amber-100"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] hover:bg-[#e5dac2] dark:hover:bg-[#311b52] text-purple-950 dark:text-amber-100 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copied ? 'הועתק' : 'העתק'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleRefreshSnapshot}
                className="text-xs font-medium text-purple-900 dark:text-amber-300 hover:underline cursor-pointer"
              >
                רענן וסנכרן שינויים אחרונים לקישור
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-950 dark:text-amber-100 hover:text-purple-800 dark:hover:text-amber-300"
              >
                <span>פתח דף תצוגה</span>
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
