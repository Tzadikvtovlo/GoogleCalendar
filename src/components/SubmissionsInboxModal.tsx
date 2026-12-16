import React, { useState } from 'react';
import { Check, Inbox, Mail, Phone, Trash2, X } from 'lucide-react';
import { EVENT_TYPE_LABELS, EventSubmissionDoc } from '../types/calendar';
import { formatHebrewDate } from '../lib/hebrewEngine';
import { useModalEscape } from '../lib/useModalEffects';

interface SubmissionsInboxModalProps {
  open: boolean;
  submissions: EventSubmissionDoc[];
  onClose: () => void;
  onApprove: (sub: EventSubmissionDoc, alsoSaveContact: boolean) => Promise<void>;
  onReject: (sub: EventSubmissionDoc) => Promise<void>;
  onDelete?: (sub: EventSubmissionDoc) => Promise<void>;
}

export const SubmissionsInboxModal: React.FC<SubmissionsInboxModalProps> = ({
  open,
  submissions,
  onClose,
  onApprove,
  onReject,
  onDelete,
}) => {
  const [alsoSaveContact, setAlsoSaveContact] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showRejected, setShowRejected] = useState(false);

  useModalEscape(open, onClose, Boolean(busyId));

  if (!open) return null;

  const pending = submissions.filter((s) => s.status === 'pending');
  const rejected = submissions.filter((s) => s.status === 'rejected');

  const handleApprove = async (sub: EventSubmissionDoc) => {
    setBusyId(sub.id);
    try {
      await onApprove(sub, alsoSaveContact);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (sub: EventSubmissionDoc) => {
    setBusyId(sub.id);
    try {
      await onReject(sub);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (sub: EventSubmissionDoc) => {
    if (!onDelete) return;
    setBusyId(sub.id);
    try {
      await onDelete(sub);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyId) onClose();
      }}
    >
      <div className="w-full max-w-xl surface-modal rounded-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <div className="flex items-center gap-2">
            <Inbox size={18} className="text-purple-900 dark:text-amber-300" />
            <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
              תאריכים שהתקבלו מקישור השיתוף ({pending.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {pending.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500 dark:text-purple-200/75">
              אין כרגע הצעות חדשות הממתינות לאישור.
            </div>
          ) : (
            <>
              <label className="flex items-center gap-2 text-xs text-purple-950 dark:text-amber-100 p-3 rounded-xl surface-inset cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoSaveContact}
                  onChange={(e) => setAlsoSaveContact(e.target.checked)}
                  className="rounded accent-purple-800"
                />
                <span>בעת אישור הצעה הכוללת מייל או טלפון — שמור אוטומטית גם באנשי הקשר שלי</span>
              </label>

              <div className="space-y-3">
                {pending.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl border border-amber-800/20 dark:border-amber-400/20 bg-[#fcf8ef]/80 dark:bg-[#1a0d30]/70 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-purple-950 dark:text-amber-50">
                          {sub.firstName} {sub.lastName}
                        </div>
                        <div className="text-xs text-stone-600 dark:text-purple-200/80 mt-0.5">
                          {EVENT_TYPE_LABELS[sub.eventType]} ·{' '}
                          <span className="font-semibold text-purple-900 dark:text-amber-200">
                            {formatHebrewDate(sub.hebDay, sub.hebMonth, sub.hebYear)}
                          </span>
                          {' · נשלח ע״י '}
                          <span className="font-medium">{sub.submitterName}</span>
                        </div>
                        {(sub.email || sub.phone) && (
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-stone-600 dark:text-purple-200/75">
                            {sub.email && (
                              <span className="inline-flex items-center gap-1" dir="ltr">
                                <Mail size={12} /> {sub.email}
                              </span>
                            )}
                            {sub.phone && (
                              <span className="inline-flex items-center gap-1" dir="ltr">
                                <Phone size={12} /> {sub.phone}
                              </span>
                            )}
                          </div>
                        )}
                        {sub.notes && (
                          <div className="text-xs text-stone-500 dark:text-purple-200/65 mt-1">
                            הערה: {sub.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => void handleApprove(sub)}
                          className="royal-cta-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          <Check size={13} />
                          <span>אשר והוסף</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => void handleReject(sub)}
                          title="דחה הצעה"
                          className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 cursor-pointer disabled:opacity-50"
                        >
                          <X size={15} />
                        </button>
                        {onDelete && (
                          <button
                            type="button"
                            disabled={busyId === sub.id}
                            onClick={() => void handleDelete(sub)}
                            title="מחק פנייה לצמיתות"
                            className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {rejected.length > 0 && (
            <div className="pt-3 border-t border-amber-800/15 dark:border-amber-400/15 space-y-2">
              <button
                type="button"
                onClick={() => setShowRejected((v) => !v)}
                className="text-xs font-medium text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
              >
                {showRejected ? 'הסתר פניות שנדחו' : `הצג פניות שנדחו (${rejected.length})`}
              </button>
              {showRejected && (
                <div className="space-y-2">
                  {rejected.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl border border-amber-800/15 dark:border-amber-400/15 bg-[#f8f2e6]/60 dark:bg-[#130824]/60 flex items-center justify-between gap-3 opacity-80"
                    >
                      <div className="text-xs">
                        <span className="font-semibold text-purple-950 dark:text-amber-100">
                          {sub.firstName} {sub.lastName}
                        </span>{' '}
                        <span className="text-stone-500 dark:text-purple-200/70">
                          · {EVENT_TYPE_LABELS[sub.eventType]} · {formatHebrewDate(sub.hebDay, sub.hebMonth, sub.hebYear)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => void handleApprove(sub)}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-amber-800/25 dark:border-amber-400/25 text-purple-950 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-purple-900/40 cursor-pointer disabled:opacity-50"
                        >
                          אשר בכל זאת
                        </button>
                        {onDelete && (
                          <button
                            type="button"
                            disabled={busyId === sub.id}
                            onClick={() => void handleDelete(sub)}
                            title="מחק פנייה לצמיתות"
                            className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
