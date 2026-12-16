import React, { useEffect, useState } from 'react';
import { Bell, Scale, X } from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  DEFAULT_REMINDER_SETTINGS,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  GENERAL_DAY30_LABELS,
  GeneralDay30Rule,
  MilestoneSettings,
  REMINDER_PRESET_LABELS,
  ReminderSettings,
  ReminderTimingPreset,
  YAHRZEIT_11M_TIMING_LABELS,
  YAHRZEIT_DAY30_LABELS,
  Yahrzeit11MonthTiming,
  YahrzeitDay30Rule,
} from '../types/calendar';
import { YearsAheadControl } from './YearsAheadControl';
import { useModalEscape } from '../lib/useModalEffects';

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
    reminderSettings: ReminderSettings;
  }) => Promise<void>;
}

const EVENT_TYPES_FOR_REMINDERS: EventType[] = ['birthday', 'anniversary', 'yahrzeit', 'unspecified'];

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
  const [milestones, setMilestones] = useState<MilestoneSettings>({
    yahrzeit11Months: true,
    yahrzeit11MonthTiming: 'exact',
    yahrzeitDay30Rule: 'day29',
    generalDay30Rule: 'rosh_chodesh',
    ...list.milestones,
  });
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(
    list.reminderSettings || DEFAULT_REMINDER_SETTINGS
  );
  const [showPerTypeReminders, setShowPerTypeReminders] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useModalEscape(open, onClose, isSaving);

  useEffect(() => {
    if (!open) return;
    setName(list.name);
    setDescription(list.description);
    setYearsAhead(list.yearsAhead);
    setDefaultAdarPreference(list.defaultAdarPreference);
    setMilestones({
      yahrzeit11Months: true,
      yahrzeit11MonthTiming: 'exact',
      yahrzeitDay30Rule: 'day29',
      generalDay30Rule: 'rosh_chodesh',
      ...list.milestones,
    });
    const rem = list.reminderSettings || DEFAULT_REMINDER_SETTINGS;
    setReminderSettings(rem);
    setShowPerTypeReminders(
      Boolean(rem.perTypePresets && Object.keys(rem.perTypePresets).length > 0)
    );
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
        reminderSettings,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const updatePerTypePreset = (type: EventType, val: string) => {
    setReminderSettings((prev) => {
      const nextPerType = { ...(prev.perTypePresets || {}) };
      if (!val) {
        delete nextPerType[type];
      } else {
        nextPerType[type] = val as ReminderTimingPreset;
      }
      return {
        ...prev,
        perTypePresets: Object.keys(nextPerType).length > 0 ? nextPerType : undefined,
      };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d051a]/65 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-lg surface-modal rounded-2xl overflow-hidden my-6">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/20 dark:border-amber-400/20">
          <h2 className="text-lg font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            הגדרות רשימה ותזכורות
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-purple-950 dark:hover:text-amber-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

          {/* Reminders & Per-Type Overrides */}
          <div className="p-4 rounded-xl surface-inset space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-purple-950 dark:text-amber-100">
                <Bell size={15} className="text-purple-900 dark:text-amber-300" />
                <span>תזכורות אוטומטיות ביומן (Google + ICS)</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-purple-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderSettings.enabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setReminderSettings((prev) => {
                      const hasPerType = Boolean(
                        prev.perTypePresets &&
                          Object.values(prev.perTypePresets).some((p) => Boolean(p) && p !== 'none')
                      );
                      return {
                        ...prev,
                        enabled: checked,
                        preset:
                          checked && prev.preset === 'none' && !hasPerType
                            ? 'evening_before_20'
                            : prev.preset,
                      };
                    });
                  }}
                  className="rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                />
                <span>מופעל</span>
              </label>
            </div>

            {reminderSettings.enabled && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                    ברירת מחדל — מתי להקפיץ תזכורת?
                  </label>
                  <select
                    value={reminderSettings.preset}
                    onChange={(e) => {
                      const val = e.target.value as ReminderTimingPreset;
                      setReminderSettings((prev) => ({
                        ...prev,
                        enabled: true,
                        preset: val,
                      }));
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  >
                    {Object.entries(REMINDER_PRESET_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Per-Event-Type Custom Reminder Timings */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPerTypeReminders((prev) => !prev)}
                    className="text-[11px] font-semibold text-purple-900 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    {showPerTypeReminders
                      ? 'הסתר תזכורת שונה לפי סוג אירוע'
                      : '+ הגדר תזכורת שונה לפי סוג אירוע (יארצייט / יום הולדת / נישואין)'}
                  </button>
                  {showPerTypeReminders && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-lg bg-[#fffdf8]/70 dark:bg-[#110820]/60 border border-amber-800/15 dark:border-amber-400/15">
                      {EVENT_TYPES_FOR_REMINDERS.map((evType) => (
                        <div key={evType}>
                          <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                            {EVENT_TYPE_LABELS[evType]}
                          </label>
                          <select
                            value={reminderSettings.perTypePresets?.[evType] || ''}
                            onChange={(e) => updatePerTypePreset(evType, e.target.value)}
                            className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                          >
                            <option value="">כמו ברירת המחדל של הרשימה</option>
                            {Object.entries(REMINDER_PRESET_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <label className="flex items-start gap-2.5 text-xs text-stone-800 dark:text-purple-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminderSettings.advanceBeforeShabbatChag}
                    onChange={(e) =>
                      setReminderSettings((prev) => ({
                        ...prev,
                        advanceBeforeShabbatChag: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                  />
                  <span>
                    <strong className="font-semibold">
                      הקדם לערב שבת/חג אם המועד או התזכורת חלים בשבת או בחג
                    </strong>
                    <span className="block text-[11px] text-stone-500 dark:text-purple-200/70 mt-0.5 leading-relaxed">
                      חל אך ורק על שבת, ב׳ ימי ראש השנה, יום כיפור, יום א׳ דסוכות, שמחת תורה, יום א׳ ושביעי של פסח, ושבועות (ללא חול המועד, חנוכה, פורים ויום העצמאות).
                    </span>
                  </span>
                </label>

                {reminderSettings.advanceBeforeShabbatChag && (
                  <div className="flex items-center justify-between gap-3 pr-6">
                    <label className="text-[11px] font-medium text-stone-700 dark:text-purple-200">
                      שעת התזכורת בערב שבת/חג:
                    </label>
                    <select
                      value={reminderSettings.erevShabbatChagHour}
                      onChange={(e) =>
                        setReminderSettings((prev) => ({
                          ...prev,
                          erevShabbatChagHour: Number(e.target.value) || 13,
                        }))
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50 font-mono-num"
                    >
                      {[10, 11, 12, 13, 14, 15, 16].map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-amber-800/15 dark:border-amber-400/15 space-y-2">
              <label className="flex items-start gap-2.5 text-xs text-stone-800 dark:text-purple-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(reminderSettings.browserDigestEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setReminderSettings((prev) => ({
                      ...prev,
                      browserDigestEnabled: checked,
                    }));
                    if (
                      checked &&
                      typeof Notification !== 'undefined' &&
                      Notification.permission === 'default'
                    ) {
                      void Notification.requestPermission();
                    }
                  }}
                  className="mt-0.5 rounded border-amber-800/40 dark:border-amber-400/40 cursor-pointer"
                />
                <span>
                  <strong className="font-semibold">
                    התראת דפדפן יומית כשנכנסים לאתר ביום האירוע או יום לפניו
                  </strong>
                  <span className="block text-[11px] text-stone-500 dark:text-purple-200/70 mt-0.5">
                    מציג התראה שקטה בדפדפן (פעם ביום לרשימה) עבור אירועים החלים היום או מחר.
                  </span>
                </span>
              </label>
              {typeof Notification !== 'undefined' && (
                <div className="flex items-center justify-between gap-2 pr-6 text-[11px] text-stone-500 dark:text-purple-200/70">
                  <span>
                    סטטוס התראות דפדפן:{' '}
                    {Notification.permission === 'granted'
                      ? 'מאושר'
                      : Notification.permission === 'denied'
                      ? 'חסום בהגדרות הדפדפן'
                      : 'טרם אושר'}
                  </span>
                  {Notification.permission !== 'granted' && (
                    <button
                      type="button"
                      onClick={() => void Notification.requestPermission()}
                      className="text-purple-900 dark:text-amber-300 font-semibold hover:underline cursor-pointer"
                    >
                      בקש הרשאה
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Halachic Missing Day 30 Rules */}
          <div className="p-4 rounded-xl surface-inset space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-purple-950 dark:text-amber-100">
              <Scale size={15} className="text-purple-900 dark:text-amber-300" />
              <span>מנהגי יום ל׳ בחודש חסר (ל׳ חשון, ל׳ כסלו, ל׳ אדר א׳)</span>
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                  ביום פטירה (יארצייט) החל בל׳ בחודש כשהחודש חסר (בן 29 יום):
                </label>
                <select
                  value={milestones.yahrzeitDay30Rule || 'day29'}
                  onChange={(e) =>
                    setMilestones((m) => ({
                      ...m,
                      yahrzeitDay30Rule: e.target.value as YahrzeitDay30Rule,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                >
                  {Object.entries(YAHRZEIT_DAY30_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                  בימי הולדת, נישואין וכללי כשהחודש חסר:
                </label>
                <select
                  value={milestones.generalDay30Rule || 'rosh_chodesh'}
                  onChange={(e) =>
                    setMilestones((m) => ({
                      ...m,
                      generalDay30Rule: e.target.value as GeneralDay30Rule,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                >
                  {Object.entries(GENERAL_DAY30_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="pt-1 space-y-2.5">
            <div className="text-xs font-medium text-stone-700 dark:text-purple-200">
              הפעלת ציוני דרך אוטומטיים:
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
            <label className="flex items-start gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer pt-2 border-t border-amber-800/15 dark:border-amber-400/15">
              <input
                type="checkbox"
                checked={milestones.roundYears !== false}
                onChange={(e) =>
                  setMilestones((m) => ({ ...m, roundYears: e.target.checked }))
                }
                className="mt-1 rounded border-amber-800/40 dark:border-amber-400/40"
              />
              <span>
                <span>הדגשת שנים עגולות (10, 20, 25, 30...)</span>
                <span className="block text-[11px] text-stone-500 dark:text-purple-200/70 mt-0.5 leading-relaxed">
                  סימון מיוחד, ניסוח חגיגי והדגשה ביומן בימי הולדת עגולים (10, 20, 30...) ובימי נישואין עגולים (10, 20, 25, 30...).
                </span>
              </span>
            </label>
            <div className="pt-2 border-t border-amber-800/15 dark:border-amber-400/15 space-y-2">
              <label className="flex items-start gap-2.5 text-sm text-stone-700 dark:text-purple-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={milestones.yahrzeit11Months !== false}
                  onChange={(e) =>
                    setMilestones((m) => ({ ...m, yahrzeit11Months: e.target.checked }))
                  }
                  className="mt-1 rounded border-amber-800/40 dark:border-amber-400/40"
                />
                <span>
                  <span>סיום י״א חודש ליום פטירה (בשנה הראשונה)</span>
                  <span className="block text-[11px] text-stone-500 dark:text-purple-200/70 mt-0.5 leading-relaxed">
                    ליום פטירה שטרם חלפו ממנו 11 חודשים עבריים יתווסף אוטומטית ציון דרך לסיום אמירת קדיש.
                  </span>
                </span>
              </label>
              {milestones.yahrzeit11Months !== false && (
                <div className="pr-6">
                  <label className="block text-[11px] font-medium text-stone-700 dark:text-purple-200 mb-1">
                    מועד ציון סיום י״א חודש:
                  </label>
                  <select
                    value={milestones.yahrzeit11MonthTiming || 'exact'}
                    onChange={(e) =>
                      setMilestones((m) => ({
                        ...m,
                        yahrzeit11MonthTiming: e.target.value as Yahrzeit11MonthTiming,
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fffdf8] dark:bg-[#180c2c] text-stone-900 dark:text-amber-50"
                  >
                    {Object.entries(YAHRZEIT_11M_TIMING_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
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
