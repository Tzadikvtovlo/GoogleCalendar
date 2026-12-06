import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  EventListDoc,
  MilestoneSettings,
} from '../types/calendar';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            הגדרות רשימה
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              שם הרשימה
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              תיאור קצר
            </label>
            <input
              type="text"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                שנים קדימה לחישוב וסנכרון
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={yearsAhead}
                onChange={(e) => setYearsAhead(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                ברירת מחדל לאדר בשנה מעוברת
              </label>
              <select
                value={defaultAdarPreference}
                onChange={(e) =>
                  setDefaultAdarPreference(e.target.value as AdarPreference)
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              הפעלת ציוני דרך אוטומטיים בימי הולדת:
            </div>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.chalakah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, chalakah: e.target.checked }))
                }
                className="rounded border-slate-300 dark:border-slate-600"
              />
              <span>חלאקה (גיל 3)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.batMitzvah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, batMitzvah: e.target.checked }))
                }
                className="rounded border-slate-300 dark:border-slate-600"
              />
              <span>בת מצווה (גיל 12)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={milestones.barMitzvah}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, barMitzvah: e.target.checked }))
                }
                className="rounded border-slate-300 dark:border-slate-600"
              />
              <span>בר מצווה (גיל 13)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'שומר...' : 'שמור הגדרות'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
