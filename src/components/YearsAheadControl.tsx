import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

export const PRESET_YEARS_AHEAD = [1, 2, 5, 10, 20, 30] as const;

function isPresetValue(val: number): boolean {
  return (PRESET_YEARS_AHEAD as readonly number[]).includes(val);
}

function clampYears(val: number): number {
  if (!Number.isFinite(val)) return 10;
  return Math.max(1, Math.min(30, Math.floor(val)));
}

interface YearsAheadControlProps {
  value: number;
  onChange: (years: number) => void;
  variant?: 'inline' | 'compact' | 'field';
  ariaLabel?: string;
}

export const YearsAheadControl: React.FC<YearsAheadControlProps> = ({
  value,
  onChange,
  variant = 'inline',
  ariaLabel = 'טווח שנים לחישוב קדימה',
}) => {
  const safeValue = clampYears(value);
  const isPreset = isPresetValue(safeValue);

  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [draft, setDraft] = useState(String(safeValue));
  const [fieldCustomMode, setFieldCustomMode] = useState(!isPreset);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!fieldCustomMode && !isCustomOpen) {
      setDraft(String(safeValue));
    }
  }, [safeValue, fieldCustomMode, isCustomOpen]);

  useEffect(() => {
    if (isCustomOpen) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isCustomOpen]);

  const applyCustomInline = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(safeValue));
      setIsCustomOpen(false);
      return;
    }
    const clamped = clampYears(parsed);
    setIsCustomOpen(false);
    if (clamped !== safeValue) {
      onChange(clamped);
    }
  };

  if (variant === 'field') {
    const selectVal = fieldCustomMode ? 'custom' : String(safeValue);
    return (
      <div className="space-y-2">
        <select
          aria-label={ariaLabel}
          value={selectVal}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'custom') {
              setFieldCustomMode(true);
              setDraft(String(safeValue));
            } else {
              setFieldCustomMode(false);
              onChange(Number(v));
            }
          }}
          className="w-full px-3 py-2 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50 cursor-pointer"
        >
          {PRESET_YEARS_AHEAD.map((y) => (
            <option key={y} value={y}>
              {y} {y === 1 ? 'שנה' : 'שנים'}
            </option>
          ))}
          <option value="custom">בחירה אישית (עד 30 שנה)</option>
        </select>

        {fieldCustomMode && (
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={30}
              value={draft}
              onChange={(e) => {
                const raw = e.target.value;
                setDraft(raw);
                const num = Number(raw);
                if (raw !== '' && Number.isFinite(num)) {
                  onChange(clampYears(num));
                }
              }}
              onBlur={() => {
                const clamped = clampYears(Number(draft) || safeValue);
                setDraft(String(clamped));
                onChange(clamped);
              }}
              placeholder="1–30"
              className="w-full px-3 py-1.5 text-sm font-mono-num rounded-lg border border-amber-800/30 dark:border-amber-400/30 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
            />
            <span className="text-xs text-stone-500 dark:text-purple-200/70 whitespace-nowrap">
              שנים (1–30)
            </span>
          </div>
        )}
      </div>
    );
  }

  if (variant === 'compact') {
    if (isCustomOpen) {
      return (
        <div className="flex items-center gap-1">
          <input
            ref={inputRef}
            type="number"
            min={1}
            max={30}
            aria-label="מספר שנים אישי עד 30"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyCustomInline();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(String(safeValue));
                setIsCustomOpen(false);
              }
            }}
            className="w-14 px-1.5 py-0.5 text-xs font-mono-num rounded-md border border-purple-700/40 dark:border-amber-400/40 bg-[#fcf8ef] dark:bg-[#110820] text-purple-950 dark:text-amber-100 focus:outline-none"
          />
          <button
            type="button"
            onClick={applyCustomInline}
            title="אשר טווח שנים"
            className="p-1 rounded-md bg-purple-900 text-amber-100 dark:bg-amber-400 dark:text-purple-950 hover:opacity-90 cursor-pointer"
          >
            <Check size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(String(safeValue));
              setIsCustomOpen(false);
            }}
            title="ביטול"
            className="p-1 rounded-md text-stone-500 hover:text-stone-800 dark:text-purple-300 dark:hover:text-amber-100 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      );
    }

    return (
      <select
        aria-label={ariaLabel}
        value={isPreset ? String(safeValue) : 'custom_current'}
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'custom') {
            setDraft(String(safeValue));
            setIsCustomOpen(true);
          } else if (v !== 'custom_current') {
            onChange(Number(v));
          }
        }}
        className="px-2 py-1 text-xs font-mono-num rounded-md border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-purple-950 dark:text-amber-100 font-medium cursor-pointer"
      >
        {PRESET_YEARS_AHEAD.map((y) => (
          <option key={y} value={y}>
            {y} {y === 1 ? 'שנה' : 'שנים'}
          </option>
        ))}
        {!isPreset && (
          <option value="custom_current">
            {safeValue} {safeValue === 1 ? 'שנה' : 'שנים'} (אישי)
          </option>
        )}
        <option value="custom">בחירה אישית (עד 30)...</option>
      </select>
    );
  }

  // variant === 'inline' (EventsTable top bar)
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#130922] text-purple-950 dark:text-amber-100">
      <span>חישוב קדימה:</span>
      {isCustomOpen ? (
        <div className="inline-flex items-center gap-1">
          <input
            ref={inputRef}
            type="number"
            min={1}
            max={30}
            aria-label="מספר שנים אישי עד 30"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyCustomInline();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(String(safeValue));
                setIsCustomOpen(false);
              }
            }}
            className="w-14 px-1.5 py-0.5 text-xs font-mono-num font-semibold rounded border border-purple-700/40 dark:border-amber-400/40 bg-white dark:bg-[#1d1033] text-purple-950 dark:text-amber-200 focus:outline-none"
          />
          <span className="text-[11px] text-stone-500 dark:text-purple-200/70">
            / 30
          </span>
          <button
            type="button"
            onClick={applyCustomInline}
            title="אשר טווח שנים"
            className="p-1 rounded bg-purple-900 text-amber-100 dark:bg-amber-400 dark:text-purple-950 hover:opacity-90 cursor-pointer"
          >
            <Check size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(String(safeValue));
              setIsCustomOpen(false);
            }}
            title="ביטול"
            className="p-1 rounded text-stone-500 hover:text-stone-800 dark:text-purple-300 dark:hover:text-amber-100 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      ) : (
        <select
          aria-label={ariaLabel}
          value={isPreset ? String(safeValue) : 'custom_current'}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'custom') {
              setDraft(String(safeValue));
              setIsCustomOpen(true);
            } else if (v !== 'custom_current') {
              onChange(Number(v));
            }
          }}
          className="bg-transparent font-mono-num font-semibold text-purple-900 dark:text-amber-300 focus:outline-none cursor-pointer"
        >
          {PRESET_YEARS_AHEAD.map((y) => (
            <option
              key={y}
              value={y}
              className="bg-white dark:bg-[#180c2c] text-purple-950 dark:text-amber-50"
            >
              {y} {y === 1 ? 'שנה' : 'שנים'}
            </option>
          ))}
          {!isPreset && (
            <option
              value="custom_current"
              className="bg-white dark:bg-[#180c2c] text-purple-950 dark:text-amber-50"
            >
              {safeValue} {safeValue === 1 ? 'שנה' : 'שנים'} (אישי)
            </option>
          )}
          <option
            value="custom"
            className="bg-white dark:bg-[#180c2c] text-purple-950 dark:text-amber-50"
          >
            בחירה אישית (עד 30)...
          </option>
        </select>
      )}
    </div>
  );
};
