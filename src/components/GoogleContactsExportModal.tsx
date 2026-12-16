import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { ContactDoc } from '../types/calendar';
import { authorizeContactsToken } from '../lib/firebase';
import { ContactPayloadInput } from '../lib/firestoreService';
import {
  downloadTextFile,
  exportContactsToGoogle,
  generateVCardContent,
} from '../lib/googleContactsSync';
import { useModalEscape } from '../lib/useModalEffects';

export interface GoogleContactsExportModalProps {
  open: boolean;
  contacts: ContactDoc[];
  filteredContacts: ContactDoc[];
  onClose: () => void;
  onBulkUpsertContacts: (
    toCreate: ContactPayloadInput[],
    toUpdate?: Array<{ id: string; data: ContactPayloadInput }>
  ) => Promise<{ added: number; updated: number }>;
  showToast: (msg: string) => void;
}

export const GoogleContactsExportModal: React.FC<GoogleContactsExportModalProps> = ({
  open,
  contacts,
  filteredContacts,
  onClose,
  onBulkUpsertContacts,
  showToast,
}) => {
  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [exportGroupLabel, setExportGroupLabel] = useState('Luach Ivri');
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [exportError, setExportError] = useState('');

  useModalEscape(open, onClose, isExporting);

  if (!open) return null;

  const handleConfirmExport = async () => {
    const targetList = exportScope === 'filtered' ? filteredContacts : contacts;
    if (targetList.length === 0) return;

    setExportError('');
    setIsExporting(true);
    setExportProgress({ done: 0, total: targetList.length });
    try {
      const token = await authorizeContactsToken('write');
      const result = await exportContactsToGoogle({
        accessToken: token,
        contacts: targetList,
        targetGroupName: exportGroupLabel.trim() || undefined,
        onProgress: (done, total) => setExportProgress({ done, total }),
      });

      if (result.updatedRefs.length > 0) {
        const toUpdate: Array<{ id: string; data: ContactPayloadInput }> = [];
        for (const ref of result.updatedRefs) {
          const orig = targetList.find((c) => c.id === ref.id);
          if (!orig) continue;
          toUpdate.push({
            id: orig.id,
            data: {
              firstName: orig.firstName,
              lastName: orig.lastName,
              email: orig.email,
              phone: orig.phone,
              tags:
                exportGroupLabel.trim() && !orig.tags.includes(exportGroupLabel.trim())
                  ? [...orig.tags, exportGroupLabel.trim()]
                  : orig.tags,
              notes: orig.notes,
              googleResourceName: ref.googleResourceName,
              googleEtag: ref.googleEtag,
            },
          });
        }
        if (toUpdate.length > 0) {
          await onBulkUpsertContacts([], toUpdate);
        }
      }

      showToast(
        `ייצוא ל-Google Contacts הושלם: ${result.created} נוצרו, ${result.updated} עודכנו`
      );
      onClose();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'שגיאה בייצוא ל-Google Contacts');
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="w-full max-w-md surface-modal rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h3 className="text-base font-bold font-display text-purple-950 dark:text-amber-50">
            ייצוא ישיר ל-Google Contacts
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-stone-600 dark:text-purple-200/80">
            ניתן ליצור או לעדכן ישירות אנשי קשר בחשבון Google שלך (כולל שיוך לתגית ייעודית), או להוריד קובץ vCard/CSV לייבוא ידני.
          </p>
          <div className="space-y-2">
            <label className="block text-xs font-medium text-stone-700 dark:text-purple-200">
              אילו אנשי קשר לייצא?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExportScope('all')}
                className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                  exportScope === 'all'
                    ? 'royal-cta-btn border-transparent'
                    : 'border-amber-800/25 dark:border-amber-400/25 text-stone-700 dark:text-purple-200'
                }`}
              >
                כל אנשי הקשר ({contacts.length})
              </button>
              <button
                type="button"
                onClick={() => setExportScope('filtered')}
                className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                  exportScope === 'filtered'
                    ? 'royal-cta-btn border-transparent'
                    : 'border-amber-800/25 dark:border-amber-400/25 text-stone-700 dark:text-purple-200'
                }`}
              >
                הסינון הנוכחי ({filteredContacts.length})
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1">
              שייך לתגית (Label) ב-Google Contacts (אופציונלי)
            </label>
            <input
              type="text"
              value={exportGroupLabel}
              onChange={(e) => setExportGroupLabel(e.target.value)}
              placeholder="למשל: Luach Ivri"
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>
          {exportProgress && (
            <div className="text-xs text-purple-900 dark:text-amber-200 flex items-center gap-2">
              <Check size={14} />
              <span>
                מייצא {exportProgress.done} מתוך {exportProgress.total}...
              </span>
            </div>
          )}
          {exportError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {exportError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
            <button
              type="button"
              onClick={() => {
                const listToExport = exportScope === 'filtered' ? filteredContacts : contacts;
                downloadTextFile(
                  'luach-ivri-contacts.vcf',
                  generateVCardContent(listToExport),
                  'text/vcard;charset=utf-8'
                );
              }}
              className="text-xs font-medium text-purple-900 dark:text-amber-300 hover:underline cursor-pointer"
            >
              הורד כקובץ vCard במקום
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium rounded-lg text-stone-600 dark:text-purple-200 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleConfirmExport()}
                className="royal-cta-btn px-4 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isExporting ? 'מייצא...' : 'ייצא עכשיו ל-Google'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
