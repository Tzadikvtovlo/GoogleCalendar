import React, { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { EventListDoc } from '../types/calendar';

interface ShareModalProps {
  open: boolean;
  list: EventListDoc;
  onClose: () => void;
  onToggleShare: (enable: boolean) => Promise<string>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  list,
  onClose,
  onToggleShare,
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const shareUrl = list.shareId
    ? `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(list.shareId)}`
    : '';

  const handleToggle = async () => {
    setIsUpdating(true);
    try {
      await onToggleShare(!list.shareEnabled);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRefreshSnapshot = async () => {
    setIsUpdating(true);
    try {
      await onToggleShare(true);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            דף תצוגה ייעודי ושיתוף רשימה
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          ניתן להפעיל קישור ציבורי לקריאה בלבד עבור הדף הייעודי שמציג את האירועים הקרובים, ציוני הדרך וציר הזמן של הרשימה <strong className="font-semibold">{list.name}</strong> — מושלם לשיתוף עם בני משפחה בלי לתת גישת עריכה.
        </p>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {list.shareEnabled ? 'שיתוף הדף פעיל' : 'שיתוף הדף כבוי'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
                : 'bg-blue-700 hover:bg-blue-800 text-white'
            }`}
          >
            {isUpdating
              ? 'מעדכן...'
              : list.shareEnabled
              ? 'כבה שיתוף'
              : 'הפעל קישור צפייה'}
          </button>
        </div>

        {list.shareEnabled && shareUrl && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                dir="ltr"
                className="flex-1 px-3 py-2 text-xs font-mono-num rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                <span>{copied ? 'הועתק' : 'העתק'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleRefreshSnapshot}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                רענן וסנכרן שינויים אחרונים לקישור
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400"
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
