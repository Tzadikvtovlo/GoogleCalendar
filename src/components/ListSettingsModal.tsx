import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  EventListDoc,
  MilestoneSettings,
} from '../types/calendar';
import { YearsAheadControl } from './YearsAheadControl';

interface ListSettingsModalProps {
  open: boolean;
  list: EventListDoc;
  onClose: () => void;
  onSave: (updates: {
    name: string;
    description: string;
    yearsAhead: number;
    defaultAdarPreference: AdarPreference;
    milestones: MilestoneSettings;
  }) => Promise<void>;
}

export const ListSettingsModal: React.FC<ListSettingsModalProps> = ({
  open,
  list,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description);
  const [yearsAhead, setYearsAhead] = useState(list.yearsAhead);
  const [defaultAdarPreference, setDefaultAdarPreference] = useState<AdarPreference>(
    list.defaultAdarPreference
  );
  const [milestones, setMilestones] = useState<MilestoneSettings>(list.milestones);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(list.name);
    setDescription(list.description);
    setYearsAhead(list.yearsAhead);
    setDefaultAdarPreference(list.defaultAdarPreference);
    setMilestones(list.milestones);
  }, [open, list]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        yearsAhead: Math.max(1, Math.min(30, Number(yearsAhead) || 10)),
        defaultAdarPreference,
        milestones,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg surface-modal rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            הגדרות רשימה
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
              שם הרשימה
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
              תיאור קצר
            </label>
            <input
              type="text"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                שנים קדימה לחישוב וסנכרון
              </label>
              <YearsAheadControl
                value={yearsAhead}
                onChange={setYearsAhead}
                variant="field"
                ariaLabel="שנים קדימה לחישוב וסנכרון"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
                ברירת מחדל לאדר בשנה מעוברת
              </label>
              <select
                value={defaultAdarPreference}
                onChange={(e) =>
                  setDefaultAdarPreference(e.target.value as AdarPreference)
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              >
                {Object.entries(ADAR_PREFERENCE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <div className="text-xs font-medium text-stone-700 dark:text-purple-200">
              הפעלת ציוני דרך אוטומטיים בימי הולדת:
            </div>
            <label className="flex items-center gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.chalakah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, chalakah: e.target.checked }))
                }
                className="rounded border-amber-800/40 dark:border-amber-400/40"
              />
              <span>חלאקה (גיל 3)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.batMitzvah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, batMitzvah: e.target.checked }))
                }
                className="rounded border-amber-800/40 dark:border-amber-400/40"
              />
              <span>בת מצווה (גיל 12)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.barMitzvah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, barMitzvah: e.target.checked }))
                }
                className="rounded border-amber-800/40 dark:border-amber-400/40"
              />
              <span>בר מצווה (גיל 13)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-amber-800/15 dark:border-amber-400/15">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#efe7d6] dark:bg-[#24133e] text-stone-700 dark:text-purple-100 cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="royal-cta-btn px-5 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'שומר...' : 'שמור הגדרות'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
