import React from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useModalEscape } from '../lib/useModalEffects';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel = 'אישור',
  cancelLabel = 'ביטול',
  variant = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  useModalEscape(open, onCancel, isBusy);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
    >
      <div className="w-full max-w-md surface-modal rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                variant === 'danger'
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                  : 'bg-[#fcf3dc] dark:bg-[#2a154a] text-purple-900 dark:text-amber-300'
              }`}
            >
              <AlertCircle size={18} />
            </div>
            <h3 className="text-lg font-semibold text-purple-950 dark:text-amber-50">
              {title}
            </h3>
          </div>
          <button
            onClick={onCancel}
            disabled={isBusy}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-md transition-colors cursor-pointer"
            aria-label="סגור"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-stone-600 dark:text-purple-100/80 leading-relaxed">
          {description}
        </p>

        {details && details.length > 0 && (
          <ul className="text-xs text-stone-600 dark:text-purple-100/80 surface-inset rounded-lg p-3 space-y-1.5 max-h-40 overflow-y-auto">
            {details.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            onClick={onCancel}
            disabled={isBusy}
            className="px-4 py-2 text-sm font-medium text-stone-700 dark:text-purple-100 bg-[#efe7d6] dark:bg-[#24133e] hover:bg-[#e5dac2] dark:hover:bg-[#311b52] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={isBusy}
            className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              variant === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'royal-cta-btn'
            }`}
          >
            {isBusy ? 'מבצע...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
