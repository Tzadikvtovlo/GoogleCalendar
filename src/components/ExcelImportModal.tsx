import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Link2,
  Loader2,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import {
  ADAR_PREFERENCE_LABELS,
  AdarPreference,
  EVENT_TYPE_LABELS,
  EventListDoc,
  EventType,
  ExcelColumnField,
  HebrewEventDoc,
} from '../types/calendar';
import {
  EXCEL_MAPPING_OPTIONS,
  ParsedWorkbook,
  PreviewImportedRow,
  autoDetectColumnMappings,
  buildImportPreview,
  downloadSampleExcel,
  fetchGoogleSheetWorkbook,
  guessEventTypeFromSheetName,
  parseExcelFile,
} from '../lib/excelParser';

export type SheetDestinationMode = 'current' | 'shared_new' | 'separate';

export interface ExcelImportBatch {
  targetMode: 'current' | 'new';
  newListName?: string;
  toAdd: Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>[];
  toUpdate: Array<{
    eventId: string;
    data: Omit<HebrewEventDoc, 'id' | 'listId' | 'ownerId' | 'createdAt' | 'updatedAt'>;
  }>;
}

interface SheetImportConfig {
  mappings: Record<string, ExcelColumnField>;
  defaultEventType: EventType;
  defaultAdarPref: AdarPreference;
  defaultAfterSunset: boolean;
  destinationMode: SheetDestinationMode;
  separateListName: string;
}

type WizardPhase = 'upload' | 'sheets' | 'map' | 'preview';

interface ExcelImportModalProps {
  open: boolean;
  list: EventListDoc;
  existingEvents: HebrewEventDoc[];
  onClose: () => void;
  onImport: (batches: ExcelImportBatch[]) => Promise<void>;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  open,
  list,
  existingEvents,
  onClose,
  onImport,
}) => {
  const [phase, setPhase] = useState<WizardPhase>('upload');
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [mappingIndex, setMappingIndex] = useState<number>(0);
  const [sheetConfigs, setSheetConfigs] = useState<Record<string, SheetImportConfig>>({});
  const [sharedNewListName, setSharedNewListName] = useState<string>('');
  const [googleSheetUrl, setGoogleSheetUrl] = useState<string>('');
  const [duplicateMode, setDuplicateMode] = useState<'update' | 'add' | 'skip'>('update');
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState('');

  const nonEmptySheetNames = useMemo(() => {
    if (!workbook) return [];
    return workbook.sheetNames.filter((n) => (workbook.sheets[n]?.rows.length || 0) > 0);
  }, [workbook]);

  const currentSheetKey = selectedSheets[mappingIndex] || '';
  const currentSheetData =
    workbook && currentSheetKey ? workbook.sheets[currentSheetKey] : null;
  const currentSheetLabel = currentSheetData?.displayName || currentSheetKey;
  const currentConfig = currentSheetKey ? sheetConfigs[currentSheetKey] : undefined;

  const previewRows: PreviewImportedRow[] = useMemo(() => {
    if (!workbook || phase !== 'preview') return [];
    const combined: PreviewImportedRow[] = [];
    for (const sKey of selectedSheets) {
      const sheetObj = workbook.sheets[sKey];
      const cfg = sheetConfigs[sKey];
      if (!sheetObj || !cfg) continue;
      const rows = buildImportPreview(
        sheetObj.rows,
        cfg.mappings,
        {
          eventType: cfg.defaultEventType,
          adarPreference: cfg.defaultAdarPref,
          afterSunset: cfg.defaultAfterSunset,
        },
        cfg.destinationMode === 'current' ? existingEvents : [],
        sheetObj.displayName || sKey,
        sKey
      );
      combined.push(...rows);
    }
    return combined;
  }, [workbook, phase, selectedSheets, sheetConfigs, existingEvents]);

  const stats = useMemo(() => {
    const valid = previewRows.filter((r) => r.valid).length;
    const invalid = previewRows.filter((r) => !r.valid).length;
    const warnings = previewRows.filter((r) => r.valid && r.warning).length;
    const duplicates = previewRows.filter((r) => r.valid && r.isDuplicateExisting).length;
    return { valid, invalid, warnings, duplicates };
  }, [previewRows]);

  if (!open) return null;

  const resetAndClose = () => {
    setPhase('upload');
    setWorkbook(null);
    setSelectedSheets([]);
    setMappingIndex(0);
    setSheetConfigs({});
    setSharedNewListName('');
    setGoogleSheetUrl('');
    setError('');
    onClose();
  };

  const initializeWorkbookFlow = (parsed: ParsedWorkbook) => {
    const validKeys = parsed.sheetNames.filter(
      (n) => (parsed.sheets[n]?.rows.length || 0) > 0
    );
    if (validKeys.length === 0) {
      setError('הקובץ או הגיליון ריקים משורות נתונים.');
      return;
    }

    const baseFileTitle = parsed.fileName.replace(/\.[^.]+$/, '').trim() || 'ייבוא מאקסל';
    const initialConfigs: Record<string, SheetImportConfig> = {};
    for (const key of validKeys) {
      const sheetObj = parsed.sheets[key];
      const hintName = sheetObj.tableName || sheetObj.displayName || key;
      initialConfigs[key] = {
        mappings: autoDetectColumnMappings(sheetObj.headers),
        defaultEventType: guessEventTypeFromSheetName(hintName),
        defaultAdarPref: list.defaultAdarPreference,
        defaultAfterSunset: false,
        destinationMode: 'current',
        separateListName: (sheetObj.displayName || key).slice(0, 100),
      };
    }

    setWorkbook(parsed);
    setSheetConfigs(initialConfigs);
    setSharedNewListName(baseFileTitle.slice(0, 100));
    setSelectedSheets(validKeys);
    setMappingIndex(0);
    setPhase(validKeys.length > 1 ? 'sheets' : 'map');
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setIsParsing(true);
    setError('');
    try {
      const parsed = await parseExcelFile(file);
      initializeWorkbookFlow(parsed);
    } catch (e: any) {
      setError(`לא ניתן לקרוא את הקובץ: ${e?.message || 'פורמט לא נתמך'}`);
    } finally {
      setIsParsing(false);
    }
  };

  const handleFetchGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleSheetUrl.trim()) {
      setError('יש להדביק קישור ל-Google Sheets.');
      return;
    }
    setIsParsing(true);
    setError('');
    try {
      const parsed = await fetchGoogleSheetWorkbook(googleSheetUrl);
      initializeWorkbookFlow(parsed);
    } catch (err: any) {
      setError(err?.message || 'שליפת הנתונים מ-Google Sheets נכשלה');
    } finally {
      setIsParsing(false);
    }
  };

  const toggleSheetSelection = (key: string) => {
    setSelectedSheets((prev) => {
      if (prev.includes(key)) {
        return prev.filter((n) => n !== key);
      }
      return nonEmptySheetNames.filter((n) => n === key || prev.includes(n));
    });
  };

  const updateCurrentSheetConfig = (patch: Partial<SheetImportConfig>) => {
    if (!currentSheetKey) return;
    setSheetConfigs((prev) => ({
      ...prev,
      [currentSheetKey]: {
        ...prev[currentSheetKey],
        ...patch,
      },
    }));
  };

  const applyDestinationToAll = (mode: SheetDestinationMode) => {
    setSheetConfigs((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        next[key] = { ...next[key], destinationMode: mode };
      }
      return next;
    });
  };

  const hasSharedNewDestination = selectedSheets.some(
    (sKey) => sheetConfigs[sKey]?.destinationMode === 'shared_new'
  );

  const handleConfirmImport = async () => {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) return;

    setIsImporting(true);
    setError('');
    try {
      const existingByKey = new Map<string, HebrewEventDoc>();
      for (const ev of existingEvents) {
        const key = `${ev.firstName.trim().toLowerCase()}|${ev.lastName.trim().toLowerCase()}|${ev.eventType}`;
        existingByKey.set(key, ev);
      }

      const batchesByDest = new Map<string, ExcelImportBatch>();
      const getOrCreateBatch = (
        destKey: string,
        targetMode: 'current' | 'new',
        newListName?: string
      ): ExcelImportBatch => {
        const found = batchesByDest.get(destKey);
        if (found) return found;
        const created: ExcelImportBatch = {
          targetMode,
          newListName,
          toAdd: [],
          toUpdate: [],
        };
        batchesByDest.set(destKey, created);
        return created;
      };

      for (const r of validRows) {
        const sKey = r.sheetKey || '';
        const cfg = sKey ? sheetConfigs[sKey] : undefined;
        const destMode: SheetDestinationMode = cfg?.destinationMode || 'current';
        const payload = {
          firstName: r.firstName,
          lastName: r.lastName,
          eventType: r.eventType,
          gender: r.gender,
          sourceCalendar: r.sourceCalendar,
          gregYear: r.gregYear,
          gregMonth: r.gregMonth,
          gregDay: r.gregDay,
          afterSunset: r.afterSunset,
          hebDay: r.hebDay,
          hebMonth: r.hebMonth,
          hebYear: r.hebYear,
          adarPreference: r.adarPreference,
          enableMilestones: r.eventType === 'birthday',
          notes: r.notes,
        };

        if (destMode === 'separate') {
          const listTitle =
            (cfg?.separateListName || r.sheetName || sKey || 'טבלה מיובאת').trim().slice(0, 100);
          const batch = getOrCreateBatch(`separate::${sKey}`, 'new', listTitle);
          batch.toAdd.push(payload);
        } else if (destMode === 'shared_new') {
          const listTitle = (sharedNewListName.trim() || 'ייבוא מאקסל').slice(0, 100);
          const batch = getOrCreateBatch('shared_new', 'new', listTitle);
          batch.toAdd.push(payload);
        } else {
          const batch = getOrCreateBatch('current', 'current');
          const key = `${r.firstName.trim().toLowerCase()}|${r.lastName.trim().toLowerCase()}|${r.eventType}`;
          const existingMatch = existingByKey.get(key);

          if (existingMatch && duplicateMode === 'update') {
            batch.toUpdate.push({ eventId: existingMatch.id, data: payload });
          } else if (existingMatch && duplicateMode === 'skip') {
            continue;
          } else {
            batch.toAdd.push(payload);
          }
        }
      }

      const batches = Array.from(batchesByDest.values()).filter(
        (b) => b.toAdd.length > 0 || b.toUpdate.length > 0
      );
      if (batches.length === 0) {
        resetAndClose();
        return;
      }

      await onImport(batches);
      resetAndClose();
    } catch (err: any) {
      setError(err?.message || 'שגיאה בייבוא הרשומות');
    } finally {
      setIsImporting(false);
    }
  };

  const subtitleText =
    phase === 'upload'
      ? 'העלאת קובץ אקסל / CSV או שליפה מקישור Google Sheets'
      : phase === 'sheets'
      ? `זוהו ${nonEmptySheetNames.length} טבלאות / גיליונות — בחרו אילו לייבא`
      : phase === 'map'
      ? selectedSheets.length > 1
        ? `מיפוי טבלה ${mappingIndex + 1} מתוך ${selectedSheets.length}: "${currentSheetLabel}"`
        : 'שיוך טורים וכללי ברירת מחדל'
      : `תצוגה מקדימה מאוחדת (${selectedSheets.length} ${
          selectedSheets.length === 1 ? 'טבלה' : 'טבלאות'
        })`;

  const nextButtonLabel =
    mappingIndex < selectedSheets.length - 1
      ? `הבא: ${
          workbook?.sheets[selectedSheets[mappingIndex + 1]]?.displayName ||
          selectedSheets[mappingIndex + 1]
        }`
      : 'המשך לתצוגה מקדימה';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
              אשף ייבוא אקסל / Google Sheets לרשימה &quot;{list.name}&quot;
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              {subtitleText}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {phase === 'upload' && (
            <div className="space-y-5">
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0] || null;
                  void handleFileChange(f);
                }}
                className="flex flex-col items-center justify-center p-8 sm:p-10 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 hover:border-blue-600 transition-colors cursor-pointer text-center space-y-3"
              >
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                  {isParsing ? <Loader2 size={22} className="animate-spin" /> : <Upload size={22} />}
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isParsing
                      ? 'קורא ומנתח גיליונות וטבלאות...'
                      : 'גררו לכאן קובץ אקסל (.xlsx / .xls) או CSV, או לחצו לבחירה'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    תמיכה מלאה בגיליונות מרובים ובמספר טבלאות נפרדות באותו גיליון (טבלאות Excel מוגדרות או טבלאות מופרדות)
                  </div>
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
                />
              </label>

              {/* Google Sheets Link Import */}
              <form
                onSubmit={(e) => void handleFetchGoogleSheet(e)}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Link2 size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
                  <span>ייבוא ישיר מקישור Google Sheets</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="url"
                    dir="ltr"
                    value={googleSheetUrl}
                    onChange={(e) => setGoogleSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={isParsing}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {isParsing ? <Loader2 size={15} className="animate-spin" /> : null}
                    <span>שלוף טבלאות</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  ודאו שבהרשאות השיתוף של הגיליון ב-Google Sheets בחרתם &quot;כל מי שקיבל את הקישור יכול לצפות&quot;. גיליונות מרובים או מספר טבלאות באותו גיליון יופיעו בנפרד לבחירתכם.
                </p>
              </form>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet size={20} className="text-slate-500 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      רוצים לראות מבנה מומלץ?
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      הורידו קובץ אקסל לדוגמה הכולל תאריכים לועזיים, עבריים, שקיעה ותאריך חלקי
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={downloadSampleExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Download size={14} />
                  <span>הורד קובץ דוגמה</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'sheets' && workbook && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                <div className="flex items-start gap-3">
                  <Layers size={18} className="text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      זוהו {nonEmptySheetNames.length} טבלאות / גיליונות נתונים
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      בחרו אילו טבלאות לייבא. בשלב הבא תעברו מסך אחר מסך כדי לפרש ולשייך כל טבלה בנפרד (כולל טבלאות שונות באותו גיליון).
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSheets(nonEmptySheetNames)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    בחר הכל
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSheets([])}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    נקה בחירה
                  </button>
                </div>
              </div>

              {/* Destination choice across sheets/tables */}
              {selectedSheets.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      יעד השמירה לטבלאות שנבחרו (ניתן גם לבחור יעד שונה לכל טבלה למטה):
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyDestinationToAll('current')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                      >
                        כולן לרשימה הנוכחית (&quot;{list.name}&quot;)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDestinationToAll('shared_new')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                      >
                        כולן לרשימה חדשה אחת
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDestinationToAll('separate')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                      >
                        רשימה נפרדת לכל טבלה
                      </button>
                    </div>
                  </div>

                  {hasSharedNewDestination && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                      <label className="text-xs text-slate-600 dark:text-slate-300 shrink-0">
                        שם הרשימה החדשה המשותפת:
                      </label>
                      <input
                        type="text"
                        value={sharedNewListName}
                        onChange={(e) => setSharedNewListName(e.target.value)}
                        maxLength={100}
                        placeholder="לדוגמה: ייבוא משפחה"
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {nonEmptySheetNames.map((key) => {
                  const sheetObj = workbook.sheets[key];
                  const isChecked = selectedSheets.includes(key);
                  const cfg = sheetConfigs[key];
                  const sourceTag =
                    sheetObj.tableSource === 'excel-table'
                      ? 'טבלה מוגדרת באקסל'
                      : sheetObj.tableSource === 'auto-split'
                      ? 'טבלה מופרדת בגיליון'
                      : 'גיליון';

                  return (
                    <div
                      key={key}
                      className={`flex flex-col gap-2.5 p-4 rounded-xl border transition-colors ${
                        isChecked
                          ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSheetSelection(key)}
                          className="mt-1 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                              <Table2 size={14} className="text-blue-700 dark:text-blue-400 shrink-0" />
                              <span className="truncate">{sheetObj.displayName || key}</span>
                            </span>
                            <span className="text-xs font-mono-num text-blue-700 dark:text-blue-400 shrink-0">
                              {sheetObj.rows.length} שורות
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sourceTag} · טורים: {sheetObj.headers.slice(0, 4).join(' · ')}
                            {sheetObj.headers.length > 4 ? ' ...' : ''}
                          </div>
                        </div>
                      </label>

                      {isChecked && cfg && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              יעד:
                            </span>
                            <select
                              value={cfg.destinationMode}
                              onChange={(e) =>
                                setSheetConfigs((prev) => ({
                                  ...prev,
                                  [key]: {
                                    ...prev[key],
                                    destinationMode: e.target.value as SheetDestinationMode,
                                  },
                                }))
                              }
                              className="flex-1 px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              <option value="current">רשימה נוכחית (&quot;{list.name}&quot;)</option>
                              <option value="shared_new">רשימה חדשה משותפת</option>
                              <option value="separate">רשימה נפרדת משלה</option>
                            </select>
                          </div>

                          {cfg.destinationMode === 'separate' && (
                            <input
                              type="text"
                              value={cfg.separateListName}
                              onChange={(e) =>
                                setSheetConfigs((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], separateListName: e.target.value },
                                }))
                              }
                              maxLength={100}
                              placeholder="שם הרשימה החדשה"
                              className="w-full px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {phase === 'map' && workbook && currentSheetData && currentConfig && (
            <div className="space-y-5">
              {/* Multi-table / multi-sheet screen-by-screen stepper */}
              {selectedSheets.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                  <span className="text-xs font-semibold text-blue-900 dark:text-blue-200 ml-2">
                    טבלה {mappingIndex + 1} מתוך {selectedSheets.length}:
                  </span>
                  {selectedSheets.map((sKey, idx) => {
                    const label = workbook.sheets[sKey]?.displayName || sKey;
                    return (
                      <button
                        key={sKey}
                        type="button"
                        onClick={() => setMappingIndex(idx)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          idx === mappingIndex
                            ? 'bg-blue-700 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                        }`}
                      >
                        {idx + 1}. {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Table Defaults */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    סוג אירוע בטבלה זו (אם לא מופיע בטור)
                  </label>
                  <select
                    value={currentConfig.defaultEventType}
                    onChange={(e) =>
                      updateCurrentSheetConfig({
                        defaultEventType: e.target.value as EventType,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(EVENT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    ברירת מחדל לאדר רגיל בשנה מעוברת
                  </label>
                  <select
                    value={currentConfig.defaultAdarPref}
                    onChange={(e) =>
                      updateCurrentSheetConfig({
                        defaultAdarPref: e.target.value as AdarPreference,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(ADAR_PREFERENCE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentConfig.defaultAfterSunset}
                      onChange={(e) =>
                        updateCurrentSheetConfig({
                          defaultAfterSunset: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    <span>ברירת מחדל: אחרי שקיעה</span>
                  </label>
                </div>
              </div>

              {/* Column Mapper */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  שיוך טורי &quot;{currentSheetLabel}&quot; ({currentSheetData.rows.length} שורות)
                </h3>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-right border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4">כותרת הטור בטבלה</th>
                        <th className="py-2.5 px-4">דוגמת ערכים</th>
                        <th className="py-2.5 px-4 w-72">שיוך לשדה במערכת</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {currentSheetData.headers.map((header) => {
                        const samples = currentSheetData.rows
                          .slice(0, 3)
                          .map((r) => String(r[header] ?? '').trim())
                          .filter(Boolean)
                          .join(' · ');

                        const mappedVal = currentConfig.mappings[header] || 'ignore';

                        return (
                          <tr key={header}>
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                              {header}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">
                              {samples || '—'}
                            </td>
                            <td className="py-2.5 px-4">
                              <select
                                value={mappedVal}
                                onChange={(e) =>
                                  updateCurrentSheetConfig({
                                    mappings: {
                                      ...currentConfig.mappings,
                                      [header]: e.target.value as ExcelColumnField,
                                    },
                                  })
                                }
                                className={`w-full px-2.5 py-1.5 text-xs rounded-lg border ${
                                  mappedVal !== 'ignore'
                                    ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/30 text-slate-900 dark:text-white font-medium'
                                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {EXCEL_MAPPING_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {phase === 'preview' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">שורות תקינות</div>
                  <div className="text-xl font-bold font-mono-num text-green-700 dark:text-green-400 mt-0.5">
                    {stats.valid}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">שגיאות (ידולגו)</div>
                  <div className="text-xl font-bold font-mono-num text-red-600 dark:text-red-400 mt-0.5">
                    {stats.invalid}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">תאריכים חלקיים</div>
                  <div className="text-xl font-bold font-mono-num text-amber-600 dark:text-amber-400 mt-0.5">
                    {stats.warnings}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">רשומות קיימות</div>
                  <div className="text-xl font-bold font-mono-num text-blue-700 dark:text-blue-400 mt-0.5">
                    {stats.duplicates}
                  </div>
                </div>
              </div>

              {stats.duplicates > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    זוהו {stats.duplicates} רשומות עם שם וסוג שכבר קיימים ברשימה:
                  </span>
                  <select
                    value={duplicateMode}
                    onChange={(e) =>
                      setDuplicateMode(e.target.value as 'update' | 'add' | 'skip')
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="update">עדכן רשומות קיימות</option>
                    <option value="skip">דלג על קיימות</option>
                    <option value="add">הוסף כרשומות חדשות</option>
                  </select>
                </div>
              )}

              {/* Preview Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-80">
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      {selectedSheets.length > 1 && <th className="py-2.5 px-3">מקור / טבלה</th>}
                      <th className="py-2.5 px-3">שורה</th>
                      <th className="py-2.5 px-3">שם</th>
                      <th className="py-2.5 px-3">סוג</th>
                      <th className="py-2.5 px-3">תאריך עברי מחושב</th>
                      <th className="py-2.5 px-3">סטטוס</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewRows.map((row, idx) => (
                      <tr key={`${row.sheetName || 's'}_${row.rowIndex}_${idx}`}>
                        {selectedSheets.length > 1 && (
                          <td className="py-2 px-3 text-slate-500 dark:text-slate-400">
                            {row.sheetName}
                          </td>
                        )}
                        <td className="py-2 px-3 font-mono-num text-slate-400">
                          {row.rowIndex}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                          {[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                          {EVENT_TYPE_LABELS[row.eventType]}
                        </td>
                        <td className="py-2 px-3 text-slate-900 dark:text-slate-100">
                          {row.hebrewPreview}
                          {row.afterSunset && ' · אחרי שקיעה'}
                        </td>
                        <td className="py-2 px-3">
                          {!row.valid ? (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                              <AlertTriangle size={13} />
                              <span>{row.error}</span>
                            </span>
                          ) : row.warning ? (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <AlertTriangle size={13} />
                              <span>{row.warning}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
                              <CheckCircle2 size={13} />
                              <span>
                                {row.isDuplicateExisting ? 'מוכן (קיים)' : 'מוכן לייבוא'}
                              </span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            {phase !== 'upload' && (
              <button
                type="button"
                onClick={() => {
                  if (phase === 'preview') {
                    setMappingIndex(Math.max(0, selectedSheets.length - 1));
                    setPhase('map');
                  } else if (phase === 'map') {
                    if (mappingIndex > 0) {
                      setMappingIndex(mappingIndex - 1);
                    } else if (nonEmptySheetNames.length > 1) {
                      setPhase('sheets');
                    } else {
                      setPhase('upload');
                    }
                  } else if (phase === 'sheets') {
                    setPhase('upload');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ArrowRight size={15} />
                <span>חזרה</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-4 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              ביטול
            </button>

            {phase === 'sheets' && (
              <button
                type="button"
                disabled={selectedSheets.length === 0}
                onClick={() => {
                  setMappingIndex(0);
                  setPhase('map');
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
              >
                <span>המשך למיפוי 1 מתוך {selectedSheets.length}</span>
                <ArrowLeft size={15} />
              </button>
            )}

            {phase === 'map' && (
              <button
                type="button"
                onClick={() => {
                  if (mappingIndex < selectedSheets.length - 1) {
                    setMappingIndex(mappingIndex + 1);
                  } else {
                    setPhase('preview');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                <span>{nextButtonLabel}</span>
                <ArrowLeft size={15} />
              </button>
            )}

            {phase === 'preview' && (
              <button
                type="button"
                disabled={isImporting || stats.valid === 0}
                onClick={() => void handleConfirmImport()}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50 font-mono-num"
              >
                {isImporting ? 'מייבא...' : `ייבא ${stats.valid} אירועים`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
