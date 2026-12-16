import type * as XLSXTypes from 'xlsx';
import {
  AdarPreference,
  EventType,
  ExcelColumnField,
  Gender,
  HebrewEventDoc,
} from '../types/calendar';
import {
  clampGregorianDay,
  convertGregorianToHebrew,
  formatHebrewDate,
  isValidTimeHHMM,
  parseGregorianFlexible,
  parseHebrewDateString,
  parseHebrewMonthInput,
  parseHebrewNumberOrGematriya,
  parseHebrewYearFlexible,
} from './hebrewEngine';
import { months } from '@hebcal/hdate';

export interface ParsedSheetData {
  sheetName: string;
  displayName?: string;
  parentSheet?: string;
  tableName?: string;
  tableSource?: 'excel-table' | 'auto-split' | 'sheet';
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, ParsedSheetData>;
}

export interface ColumnMappingOption {
  value: ExcelColumnField;
  label: string;
  group: string;
}

export const EXCEL_MAPPING_OPTIONS: ColumnMappingOption[] = [
  { value: 'ignore', label: 'התעלם מטור זה', group: 'כללי' },
  { value: 'fullName', label: 'שם מלא (פיצול אוטומטי לפרטי ומשפחה)', group: 'שמות ופרטים' },
  { value: 'firstName', label: 'שם פרטי', group: 'שמות ופרטים' },
  { value: 'lastName', label: 'שם משפחה', group: 'שמות ופרטים' },
  { value: 'eventType', label: 'סוג אירוע (יום הולדת / נישואין / פטירה / לא מוגדר)', group: 'שמות ופרטים' },
  { value: 'gender', label: 'מגדר (זכר / נקבה — לבר/בת מצווה)', group: 'שמות ופרטים' },
  { value: 'startTime', label: 'שעה / שעת התחלה (לדוגמה 09:00 או 09:00–10:00)', group: 'שמות ופרטים' },
  { value: 'endTime', label: 'שעת סיום (לדוגמה 10:30)', group: 'שמות ופרטים' },
  { value: 'recurrenceFrequency', label: 'תדירות חזרה (שנתי / חודשי)', group: 'שמות ופרטים' },
  { value: 'email', label: 'אימייל / כתובת מייל', group: 'שמות ופרטים' },
  { value: 'phone', label: 'טלפון / נייד', group: 'שמות ופרטים' },
  { value: 'notes', label: 'הערות', group: 'שמות ופרטים' },
  { value: 'gregFullDate', label: 'תאריך לועזי מלא (לדוגמה 15/05/1995)', group: 'תאריך לועזי' },
  { value: 'gregPartialDate', label: 'תאריך לועזי חלקי (יום וחודש בלבד, 15/05)', group: 'תאריך לועזי' },
  { value: 'gregDay', label: 'יום לועזי (מספר 1–31)', group: 'תאריך לועזי' },
  { value: 'gregMonth', label: 'חודש לועזי (מספר 1–12)', group: 'תאריך לועזי' },
  { value: 'gregYear', label: 'שנה לועזית (לדוגמה 1995)', group: 'תאריך לועזי' },
  { value: 'afterSunset', label: 'אחרי שקיעה? (כן / לא)', group: 'תאריך לועזי' },
  { value: 'hebFullDate', label: 'תאריך עברי מלא/חלקי (כ"ד תשרי תשנ"ו)', group: 'תאריך עברי' },
  { value: 'hebDay', label: 'יום עברי (כ"ד או 24)', group: 'תאריך עברי' },
  { value: 'hebMonth', label: 'חודש עברי (תשרי, אדר א׳...)', group: 'תאריך עברי' },
  { value: 'hebYear', label: 'שנה עברית (תשנ"ו או 5756)', group: 'תאריך עברי' },
  { value: 'adarPreference', label: 'בחירת אדר בשנה מעוברת (אדר א/ב/שניהם)', group: 'תאריך עברי' },
];

interface ExcelTableMeta {
  name: string;
  ref: string;
}

function normalizeZipPath(baseDir: string, target: string): string {
  const clean = target.replace(/^\/+/, '');
  if (clean.startsWith('xl/')) return clean;
  const parts = (baseDir ? `${baseDir}/${clean}` : clean).split('/');
  const stack: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') stack.pop();
    else stack.push(p);
  }
  return stack.join('/');
}

async function extractExcelTablesFromZip(
  buffer: ArrayBuffer
): Promise<Record<string, ExcelTableMeta[]>> {
  const result: Record<string, ExcelTableMeta[]> = {};
  if (typeof DOMParser === 'undefined') return result;

  try {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('text');
    const workbookRelsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('text');
    if (!workbookXml || !workbookRelsXml) return result;

    const parser = new DOMParser();
    const wbDoc = parser.parseFromString(workbookXml, 'application/xml');
    const wbRelsDoc = parser.parseFromString(workbookRelsXml, 'application/xml');

    const relTargetById = new Map<string, string>();
    const wbRels = Array.from(wbRelsDoc.getElementsByTagName('Relationship'));
    for (const rel of wbRels) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relTargetById.set(id, normalizeZipPath('xl', target));
      }
    }

    const sheetNodes = Array.from(wbDoc.getElementsByTagName('sheet'));
    for (const sNode of sheetNodes) {
      const sheetName = sNode.getAttribute('name');
      const rId =
        sNode.getAttribute('r:id') ||
        sNode.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id'
        );
      if (!sheetName || !rId) continue;

      const sheetXmlPath = relTargetById.get(rId);
      if (!sheetXmlPath) continue;

      const lastSlash = sheetXmlPath.lastIndexOf('/');
      const sheetDir = lastSlash >= 0 ? sheetXmlPath.slice(0, lastSlash) : 'xl/worksheets';
      const sheetFile = lastSlash >= 0 ? sheetXmlPath.slice(lastSlash + 1) : sheetXmlPath;
      const sheetRelsPath = `${sheetDir}/_rels/${sheetFile}.rels`;
      const sheetRelsXml = await zip.file(sheetRelsPath)?.async('text');
      if (!sheetRelsXml) continue;

      const sRelsDoc = parser.parseFromString(sheetRelsXml, 'application/xml');
      const sRels = Array.from(sRelsDoc.getElementsByTagName('Relationship'));
      const tablesForSheet: ExcelTableMeta[] = [];

      for (const rel of sRels) {
        const type = rel.getAttribute('Type') || '';
        const target = rel.getAttribute('Target') || '';
        if (!type.endsWith('/table') && !target.includes('tables/table')) continue;

        const tableXmlPath = normalizeZipPath(sheetDir, target);
        const tableXml = await zip.file(tableXmlPath)?.async('text');
        if (!tableXml) continue;

        const tDoc = parser.parseFromString(tableXml, 'application/xml');
        const tEl = tDoc.getElementsByTagName('table')[0] || tDoc.documentElement;
        const ref = tEl?.getAttribute('ref');
        const tName =
          tEl?.getAttribute('displayName') ||
          tEl?.getAttribute('name') ||
          `טבלה ${tablesForSheet.length + 1}`;
        if (ref) {
          tablesForSheet.push({ name: tName, ref });
        }
      }

      if (tablesForSheet.length > 0) {
        result[sheetName] = tablesForSheet;
      }
    }
  } catch {
    // Non-xlsx file (CSV/XLS) or missing table XML; fall back seamlessly
  }

  return result;
}

function isCellNonEmpty(v: unknown): boolean {
  return v !== undefined && v !== null && String(v).trim() !== '';
}

function looksLikeHeaderRow(cells: unknown[]): boolean {
  const nonEmptyStrings = cells
    .map((c) => String(c ?? '').trim())
    .filter(Boolean);
  if (nonEmptyStrings.length < 2) return false;
  const detected = autoDetectColumnMappings(nonEmptyStrings);
  return Object.values(detected).some((field) => field !== 'ignore');
}

function matrixSliceToParsedSheet(
  matrix: unknown[][],
  keyName: string,
  displayName: string,
  parentSheet: string,
  tableName: string | undefined,
  tableSource: ParsedSheetData['tableSource']
): ParsedSheetData | null {
  const nonEmptyRows = matrix.filter((r) => Array.isArray(r) && r.some(isCellNonEmpty));
  if (nonEmptyRows.length === 0) return null;

  let minCol = Infinity;
  let maxCol = -1;
  for (const r of nonEmptyRows) {
    for (let c = 0; c < r.length; c++) {
      if (isCellNonEmpty(r[c])) {
        if (c < minCol) minCol = c;
        if (c > maxCol) maxCol = c;
      }
    }
  }
  if (minCol > maxCol || minCol === Infinity) return null;

  const trimmed = nonEmptyRows.map((r) => r.slice(minCol, maxCol + 1));
  const rawHeaders = (trimmed[0] || []).map((h, idx) => {
    const str = String(h ?? '').trim();
    return str || `טור ${idx + 1}`;
  });

  const seenCounts: Record<string, number> = {};
  const headers = rawHeaders.map((h) => {
    seenCounts[h] = (seenCounts[h] || 0) + 1;
    return seenCounts[h] > 1 ? `${h} (${seenCounts[h]})` : h;
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = 1; r < trimmed.length; r++) {
    const rowArr = trimmed[r];
    if (!rowArr || !rowArr.some(isCellNonEmpty)) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = rowArr[idx] ?? '';
    });
    rows.push(obj);
  }

  return {
    sheetName: keyName,
    displayName,
    parentSheet,
    tableName,
    tableSource,
    headers,
    rows,
  };
}

function splitMatrixHorizontally(band: unknown[][]): unknown[][][] {
  if (band.length === 0) return [];
  const maxCols = Math.max(...band.map((r) => r.length), 0);
  if (maxCols === 0) return [];

  const colEmpty = new Array<boolean>(maxCols).fill(true);
  for (const row of band) {
    for (let c = 0; c < row.length; c++) {
      if (isCellNonEmpty(row[c])) colEmpty[c] = false;
    }
  }

  const colSpans: Array<[number, number]> = [];
  let inSpan = false;
  let start = 0;
  for (let c = 0; c < maxCols; c++) {
    if (!colEmpty[c] && !inSpan) {
      inSpan = true;
      start = c;
    } else if (colEmpty[c] && inSpan) {
      inSpan = false;
      colSpans.push([start, c - 1]);
    }
  }
  if (inSpan) colSpans.push([start, maxCols - 1]);

  if (colSpans.length <= 1) return [band];

  const blocks: unknown[][][] = [];
  for (const [cs, ce] of colSpans) {
    const subRows = band
      .map((r) => r.slice(cs, ce + 1))
      .filter((r) => r.some(isCellNonEmpty));
    // Require at least 2 columns and 2 rows to qualify as a standalone side-by-side table
    if (ce - cs + 1 >= 2 && subRows.length >= 2) {
      blocks.push(subRows);
    }
  }
  return blocks.length >= 2 ? blocks : [band];
}

function splitSheetMatrixIntoTables(rawMatrix: unknown[][]): unknown[][][] {
  // 1. Split into contiguous vertical row bands separated by empty rows
  const rowBands: unknown[][][] = [];
  let currentBand: unknown[][] = [];
  for (const row of rawMatrix) {
    if (Array.isArray(row) && row.some(isCellNonEmpty)) {
      currentBand.push(row);
    } else if (currentBand.length > 0) {
      rowBands.push(currentBand);
      currentBand = [];
    }
  }
  if (currentBand.length > 0) {
    rowBands.push(currentBand);
  }

  if (rowBands.length === 0) return [];

  // 2. Within each row band, check horizontal side-by-side splits
  const horizontalChecked: unknown[][][] = [];
  for (const band of rowBands) {
    const subBlocks = splitMatrixHorizontally(band);
    horizontalChecked.push(...subBlocks);
  }

  if (horizontalChecked.length <= 1) return horizontalChecked;

  // 3. Merge vertically adjacent blocks that share same structure unless next block looks like its own table (has header row)
  const finalBlocks: unknown[][][] = [horizontalChecked[0]];
  for (let i = 1; i < horizontalChecked.length; i++) {
    const prev = finalBlocks[finalBlocks.length - 1];
    const curr = horizontalChecked[i];
    const prevHasHeaders = looksLikeHeaderRow(prev[0] || []);
    const currHasHeaders = looksLikeHeaderRow(curr[0] || []);

    if (prevHasHeaders && currHasHeaders && curr.length >= 2) {
      finalBlocks.push(curr);
    } else if (!prevHasHeaders && currHasHeaders && prev.length === 1) {
      // Single title row sitting right above a table header -> treat curr as the real table header start
      finalBlocks[finalBlocks.length - 1] = curr;
    } else if (curr.length >= 2 && prev.length >= 2 && currHasHeaders) {
      finalBlocks.push(curr);
    } else {
      // Append rows into previous table (was just an accidental blank line inside one table)
      finalBlocks[finalBlocks.length - 1] = [...prev, ...curr];
    }
  }

  return finalBlocks.filter((b) => b.length >= 2);
}

async function extractParsedWorkbook(
  workbook: XLSXTypes.WorkBook,
  fileName: string,
  tablesBySheet: Record<string, ExcelTableMeta[]> = {}
): Promise<ParsedWorkbook> {
  const XLSX = await import('xlsx');
  const sheets: Record<string, ParsedSheetData> = {};
  const orderedKeys: string[] = [];

  for (const wsName of workbook.SheetNames) {
    const ws = workbook.Sheets[wsName];
    if (!ws) continue;

    const formalTables = tablesBySheet[wsName] || [];

    if (formalTables.length >= 2) {
      // Worksheet has multiple explicitly defined Excel Tables
      for (const tbl of formalTables) {
        try {
          const decodedRange = XLSX.utils.decode_range(tbl.ref);
          const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
            header: 1,
            range: decodedRange,
            defval: '',
            blankrows: false,
          });
          const key = `${wsName}::${tbl.name}`;
          const parsed = matrixSliceToParsedSheet(
            matrix,
            key,
            `${wsName} · טבלה: ${tbl.name}`,
            wsName,
            tbl.name,
            'excel-table'
          );
          if (parsed && parsed.rows.length > 0) {
            sheets[key] = parsed;
            orderedKeys.push(key);
          }
        } catch {
          // ignore malformed table ref
        }
      }
      continue;
    }

    if (formalTables.length === 1) {
      const tbl = formalTables[0];
      try {
        const decodedRange = XLSX.utils.decode_range(tbl.ref);
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          range: decodedRange,
          defval: '',
          blankrows: false,
        });
        const parsed = matrixSliceToParsedSheet(
          matrix,
          wsName,
          `${wsName} (${tbl.name})`,
          wsName,
          tbl.name,
          'excel-table'
        );
        if (parsed && parsed.rows.length > 0) {
          sheets[wsName] = parsed;
          orderedKeys.push(wsName);
          continue;
        }
      } catch {
        // fall through to standard parsing
      }
    }

    // No multiple formal XML tables -> check for multiple visual tables on same sheet
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
    });
    const subTables = splitSheetMatrixIntoTables(rawMatrix);

    if (subTables.length >= 2) {
      subTables.forEach((subMatrix, idx) => {
        const key = `${wsName}::table_${idx + 1}`;
        const parsed = matrixSliceToParsedSheet(
          subMatrix,
          key,
          `${wsName} · טבלה ${idx + 1}`,
          wsName,
          `טבלה ${idx + 1}`,
          'auto-split'
        );
        if (parsed && parsed.rows.length > 0) {
          sheets[key] = parsed;
          orderedKeys.push(key);
        }
      });
    } else {
      const compactMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      const parsed = matrixSliceToParsedSheet(
        compactMatrix,
        wsName,
        wsName,
        wsName,
        undefined,
        'sheet'
      );
      if (parsed) {
        sheets[wsName] = parsed;
        orderedKeys.push(wsName);
      } else {
        sheets[wsName] = { sheetName: wsName, displayName: wsName, headers: [], rows: [] };
        orderedKeys.push(wsName);
      }
    }
  }

  return {
    fileName,
    sheetNames: orderedKeys,
    sheets,
  };
}

export async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const tablesBySheet = await extractExcelTablesFromZip(buffer);
  return extractParsedWorkbook(workbook, file.name, tablesBySheet);
}

interface ParsedGoogleSheetRef {
  kind: 'standard' | 'published';
  id: string;
  gid?: string;
}

function parseGoogleSheetReference(rawUrl: string): ParsedGoogleSheetRef | null {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (!url.hostname.includes('docs.google.com')) {
    return null;
  }

  const pubMatch = url.pathname.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/);
  if (pubMatch) {
    const gid =
      url.searchParams.get('gid') ||
      (url.hash.match(/gid=(\d+)/)?.[1] ?? undefined);
    return { kind: 'published', id: pubMatch[1], gid };
  }

  const stdMatch = url.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (stdMatch) {
    const gid =
      url.searchParams.get('gid') ||
      (url.hash.match(/gid=(\d+)/)?.[1] ?? undefined);
    return { kind: 'standard', id: stdMatch[1], gid };
  }

  return null;
}

export async function fetchGoogleSheetWorkbook(rawUrl: string): Promise<ParsedWorkbook> {
  const ref = parseGoogleSheetReference(rawUrl);
  if (!ref) {
    throw new Error(
      'הקישור אינו נראה ככתובת תקינה של Google Sheets (צריך להתחיל ב-https://docs.google.com/spreadsheets/d/...).'
    );
  }

  const xlsxUrl =
    ref.kind === 'published'
      ? `https://docs.google.com/spreadsheets/d/e/${ref.id}/pub?output=xlsx`
      : `https://docs.google.com/spreadsheets/d/${ref.id}/export?format=xlsx`;

  // 1. Try XLSX export first to retrieve all sheets and formal Excel tables
  try {
    const res = await fetch(xlsxUrl);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && !contentType.includes('text/html')) {
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 0) {
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(buf, { type: 'array', cellDates: false });
        if (workbook.SheetNames.length > 0) {
          const tablesBySheet = await extractExcelTablesFromZip(buf);
          return extractParsedWorkbook(workbook, 'Google Sheets', tablesBySheet);
        }
      }
    }
  } catch {
    // Fall back to CORS-friendly gviz/csv endpoint below
  }

  // 2. Fallback to CSV export (supports spatial multi-table detection on the sheet)
  const csvUrl =
    ref.kind === 'published'
      ? `https://docs.google.com/spreadsheets/d/e/${ref.id}/pub?output=csv${
          ref.gid ? `&gid=${ref.gid}` : ''
        }`
      : `https://docs.google.com/spreadsheets/d/${ref.id}/gviz/tq?tqx=out:csv${
          ref.gid ? `&gid=${ref.gid}` : ''
        }`;

  let csvRes: Response;
  try {
    csvRes = await fetch(csvUrl);
  } catch {
    throw new Error(
      'לא ניתן להתחבר ל-Google Sheets מהדפדפן. בדקו חיבור לאינטרנט וודאו שהגיליון פתוח לצפייה ציבורית.'
    );
  }

  if (!csvRes.ok) {
    throw new Error(
      'הגישה לגיליון נדחתה. ב-Google Sheets לחצו "שתף" ← "כל מי שקיבל את הקישור יכול לצפות".'
    );
  }

  const csvText = await csvRes.text();
  const trimmed = csvText.trim().toLowerCase();
  if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
    throw new Error(
      'הגיליון מוגדר כפרטי ולכן גוגל החזירה דף התחברות. הגדירו בהרשאות הגיליון: "כל מי שקיבל את הקישור יכול לצפות".'
    );
  }

  const XLSX = await import('xlsx');
  const wb = XLSX.read(csvText, { type: 'string' });
  if (wb.SheetNames.length > 0 && wb.SheetNames[0] === 'Sheet1') {
    const sheetObj = wb.Sheets['Sheet1'];
    delete wb.Sheets['Sheet1'];
    wb.SheetNames[0] = 'Google Sheets';
    wb.Sheets['Google Sheets'] = sheetObj;
  }

  return extractParsedWorkbook(wb, 'Google Sheets');
}

export function guessEventTypeFromSheetName(sheetName: string): EventType {
  const s = sheetName.trim().toLowerCase();
  if (
    s.includes('פטיר') ||
    s.includes('יארצ') ||
    s.includes('אזכר') ||
    s.includes('נפטר') ||
    s.includes('yahr')
  ) {
    return 'yahrzeit';
  }
  if (
    s.includes('נישוא') ||
    s.includes('חתונ') ||
    s.includes('זוג') ||
    s.includes('anniv')
  ) {
    return 'anniversary';
  }
  if (
    s.includes('לא מוגדר') ||
    s.includes('כללי') ||
    s.includes('פגיש') ||
    s.includes('אחר') ||
    s.includes('unspecified') ||
    s.includes('general') ||
    s.includes('meeting') ||
    s.includes('other')
  ) {
    return 'unspecified';
  }
  return 'birthday';
}

export function autoDetectColumnMappings(headers: string[]): Record<string, ExcelColumnField> {
  const mappings: Record<string, ExcelColumnField> = {};

  for (const h of headers) {
    const clean = h.trim().toLowerCase();
    if (clean.includes('שם פרטי') || clean === 'פרטי' || clean.includes('first')) {
      mappings[h] = 'firstName';
    } else if (clean.includes('שם משפחה') || clean === 'משפחה' || clean.includes('last')) {
      mappings[h] = 'lastName';
    } else if (clean.includes('שם מלא') || clean === 'שם' || clean === 'name' || clean.includes('נפטר')) {
      mappings[h] = 'fullName';
    } else if (clean.includes('סוג') || clean.includes('type') || clean.includes('קטגוריה')) {
      mappings[h] = 'eventType';
    } else if (clean.includes('מגדר') || clean.includes('מין') || clean.includes('gender') || clean.includes('בן/בת') || clean.includes('בן / בת')) {
      mappings[h] = 'gender';
    } else if (clean.includes('שקיעה') || clean.includes('ערב') || clean.includes('sunset')) {
      mappings[h] = 'afterSunset';
    } else if (clean.includes('אדר') && (clean.includes('העדפה') || clean.includes('מעוברת') || clean.includes('בחירה'))) {
      mappings[h] = 'adarPreference';
    } else if (clean.includes('תאריך עברי') || (clean.includes('עברי') && clean.includes('תאריך')) || clean.includes('hebrew date')) {
      mappings[h] = 'hebFullDate';
    } else if (clean.includes('יום עברי')) {
      mappings[h] = 'hebDay';
    } else if (clean.includes('חודש עברי')) {
      mappings[h] = 'hebMonth';
    } else if (clean.includes('שנה עברית') || clean.includes('שנת לידה עברית')) {
      mappings[h] = 'hebYear';
    } else if (clean.includes('תאריך') || clean.includes('לידה') || clean.includes('פטירה') || clean.includes('נישואין') || clean.includes('birthday') || clean.includes('date')) {
      mappings[h] = 'gregFullDate';
    } else if (clean.includes('שנת לידה') || clean.includes('שנה') || clean === 'year') {
      mappings[h] = 'gregYear';
    } else if (clean === 'חודש' || clean === 'month') {
      mappings[h] = 'gregMonth';
    } else if (clean === 'יום' || clean === 'day') {
      mappings[h] = 'gregDay';
    } else if (clean.includes('שעת סיום') || clean.includes('end time') || clean === 'end') {
      mappings[h] = 'endTime';
    } else if (clean === 'שעה' || clean.includes('שעת התחלה') || clean.includes('start time') || clean === 'time') {
      mappings[h] = 'startTime';
    } else if (clean.includes('תדירות') || clean.includes('recurrence') || clean.includes('frequency')) {
      mappings[h] = 'recurrenceFrequency';
    } else if (clean.includes('מייל') || clean.includes('email') || clean.includes('e-mail') || clean.includes('דוא')) {
      mappings[h] = 'email';
    } else if (clean.includes('טלפון') || clean.includes('נייד') || clean.includes('phone') || clean.includes('mobile') || clean.includes('פלאפון')) {
      mappings[h] = 'phone';
    } else if (clean.includes('הערות') || clean.includes('הערה') || clean.includes('notes')) {
      mappings[h] = 'notes';
    } else {
      mappings[h] = 'ignore';
    }
  }

  return mappings;
}

export interface PreviewImportedRow {
  sheetKey?: string;
  sheetName?: string;
  rowIndex: number;
  valid: boolean;
  error?: string;
  warning?: string;
  firstName: string;
  lastName: string;
  eventType: EventType;
  gender: Gender;
  sourceCalendar: 'gregorian' | 'hebrew';
  gregYear: number;
  gregMonth: number;
  gregDay: number;
  afterSunset: boolean;
  hebDay: number;
  hebMonth: number;
  hebYear: number;
  adarPreference: AdarPreference;
  startTime?: string;
  endTime?: string;
  recurrenceFrequency?: 'yearly' | 'monthly';
  email?: string;
  phone?: string;
  notes: string;
  hebrewPreview: string;
  isDuplicateExisting?: boolean;
}

function parseEventTypeVal(raw: unknown, defaultType: EventType): EventType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return defaultType;
  if (s.includes('פטירה') || s.includes('יארצייט') || s.includes('אזכרה') || s.includes('yahrzeit')) {
    return 'yahrzeit';
  }
  if (s.includes('נישוא') || s.includes('חתונ') || s.includes('anniversary')) {
    return 'anniversary';
  }
  if (s.includes('הולדת') || s.includes('birth')) {
    return 'birthday';
  }
  if (
    s.includes('לא מוגדר') ||
    s.includes('כללי') ||
    s.includes('פגיש') ||
    s.includes('אירוע') ||
    s.includes('אחר') ||
    s.includes('unspecified') ||
    s.includes('general') ||
    s.includes('meeting') ||
    s.includes('other') ||
    s === 'none'
  ) {
    return 'unspecified';
  }
  return defaultType;
}

function hasGenderToken(text: string, tokens: string[]): boolean {
  return tokens.some((tok) => {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundary = '[\\s/\\-_.,()"\\x27\\u05F4\\u05F3]';
    return new RegExp('(^|' + boundary + ')' + escaped + '($|' + boundary + ')', 'i').test(text);
  });
}

function parseGenderVal(raw: unknown): Gender {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'unspecified';
  if (
    s === 'נ' ||
    s === 'f' ||
    s === 'g' ||
    s.includes('נקבה') ||
    s.includes('female') ||
    s.includes('girl') ||
    s.includes('בת מצווה') ||
    hasGenderToken(s, ['בת', 'הבת', 'ילדה', 'נ', 'f'])
  ) {
    return 'female';
  }
  if (
    s === 'ז' ||
    s === 'm' ||
    s === 'b' ||
    s.includes('זכר') ||
    s.includes('boy') ||
    s.includes('בר מצווה') ||
    s.includes('חלאקה') ||
    hasGenderToken(s, ['בן', 'הבן', 'ילד', 'ז', 'm', 'male'])
  ) {
    return 'male';
  }
  return 'unspecified';
}

function parseBooleanVal(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return ['כן', 'true', '1', 'yes', 'v', '✓', 'אחרי', 'ערב'].some((kw) => s === kw || s.includes('אחרי'));
}

function parseAdarPrefVal(raw: unknown, fallback: AdarPreference): AdarPreference {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes('שניהם') || s.includes('both')) return 'both';
  if (s.includes('אדר א') || s.includes('ראשון') || s === 'א' || s.includes('adar i')) return 'adar_a';
  if (s.includes('אדר ב') || s.includes('שני') || s === 'ב' || s.includes('adar ii')) return 'adar_b';
  return fallback;
}

export function buildImportPreview(
  rows: Record<string, unknown>[],
  mappings: Record<string, ExcelColumnField>,
  defaults: {
    eventType: EventType;
    adarPreference: AdarPreference;
    afterSunset: boolean;
  },
  existingEvents: HebrewEventDoc[],
  sheetName?: string,
  sheetKey?: string
): PreviewImportedRow[] {
  const existingKeys = new Set(
    existingEvents.map(
      (e) => `${e.firstName.trim().toLowerCase()}|${e.lastName.trim().toLowerCase()}|${e.eventType}`
    )
  );

  return rows.map((row, idx) => {
    let firstName = '';
    let lastName = '';
    let fullName = '';
    let eventType: EventType = defaults.eventType;
    let gender: Gender = 'unspecified';
    let startTime = '';
    let endTime = '';
    let recurrenceFrequency: 'yearly' | 'monthly' = 'yearly';
    let email = '';
    let phone = '';
    let notes = '';
    let afterSunset = defaults.afterSunset;
    let adarPreference = defaults.adarPreference;

    let gregRawFull: unknown = null;
    let gregRawPartial: unknown = null;
    let gregDay = 0;
    let gregMonth = 0;
    let gregYear = 0;

    let hebRawFull: unknown = null;
    let hebDay = 0;
    let hebMonth = 0;
    let hebYear = 0;

    for (const [col, field] of Object.entries(mappings)) {
      const val = row[col];
      if (val === undefined || val === null || String(val).trim() === '') continue;

      switch (field) {
        case 'firstName':
          firstName = String(val).trim();
          break;
        case 'lastName':
          lastName = String(val).trim();
          break;
        case 'fullName':
          fullName = String(val).trim();
          break;
        case 'eventType':
          eventType = parseEventTypeVal(val, defaults.eventType);
          break;
        case 'gender':
          gender = parseGenderVal(val);
          break;
        case 'startTime': {
          const rawT = String(val).trim();
          const times = rawT.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g);
          if (times && times.length > 0) {
            const norm = (s: string) => {
              const [hh, mm] = s.split(':');
              return `${hh.padStart(2, '0')}:${mm}`;
            };
            const sNorm = norm(times[0]);
            if (isValidTimeHHMM(sNorm)) startTime = sNorm;
            if (!endTime && times.length > 1) {
              const eNorm = norm(times[1]);
              if (isValidTimeHHMM(eNorm) && eNorm > sNorm) endTime = eNorm;
            }
          }
          break;
        }
        case 'endTime': {
          const rawT = String(val).trim();
          const m = rawT.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
          if (m) {
            const eNorm = `${m[1].padStart(2, '0')}:${m[2]}`;
            if (isValidTimeHHMM(eNorm)) endTime = eNorm;
          }
          break;
        }
        case 'recurrenceFrequency': {
          const r = String(val).trim().toLowerCase();
          recurrenceFrequency = r.includes('חודש') || r.includes('month') ? 'monthly' : 'yearly';
          break;
        }
        case 'email':
          email = String(val).trim().slice(0, 160);
          break;
        case 'phone':
          phone = String(val).trim().slice(0, 40);
          break;
        case 'notes':
          notes = String(val).trim();
          break;
        case 'afterSunset':
          afterSunset = parseBooleanVal(val);
          break;
        case 'adarPreference':
          adarPreference = parseAdarPrefVal(val, defaults.adarPreference);
          break;
        case 'gregFullDate':
          gregRawFull = val;
          break;
        case 'gregPartialDate':
          gregRawPartial = val;
          break;
        case 'gregDay': {
          const n = Number(val);
          if (!isNaN(n) && n >= 1 && n <= 31) gregDay = Math.floor(n);
          break;
        }
        case 'gregMonth': {
          const n = Number(val);
          if (!isNaN(n) && n >= 1 && n <= 12) gregMonth = Math.floor(n);
          break;
        }
        case 'gregYear': {
          const n = Number(val);
          if (!isNaN(n) && n >= 1800 && n <= 2200) gregYear = Math.floor(n);
          break;
        }
        case 'hebFullDate':
          hebRawFull = val;
          break;
        case 'hebDay': {
          const d = parseHebrewNumberOrGematriya(val);
          if (d && d >= 1 && d <= 30) hebDay = d;
          break;
        }
        case 'hebMonth': {
          const m = parseHebrewMonthInput(val);
          if (m) hebMonth = m;
          break;
        }
        case 'hebYear':
          hebYear = parseHebrewYearFlexible(val);
          break;
      }
    }

    if (!firstName && fullName) {
      const parts = fullName.split(/\s+/).filter(Boolean);
      firstName = parts[0] || '';
      if (!lastName && parts.length > 1) {
        lastName = parts.slice(1).join(' ');
      }
    }

    if (!firstName && !lastName) {
      return {
        sheetKey,
        sheetName,
        rowIndex: idx + 2,
        valid: false,
        error: 'חסר שם פרטי או שם משפחה',
        firstName: '',
        lastName: '',
        eventType,
        gender,
        sourceCalendar: 'gregorian',
        gregYear: 0,
        gregMonth: 0,
        gregDay: 0,
        afterSunset,
        hebDay: 1,
        hebMonth: months.TISHREI,
        hebYear: 0,
        adarPreference,
        notes,
        hebrewPreview: '—',
      };
    }

    let sourceCalendar: 'gregorian' | 'hebrew' = 'gregorian';
    let warning: string | undefined;

    if (hebRawFull) {
      const parsedHeb = parseHebrewDateString(hebRawFull);
      if (parsedHeb) {
        sourceCalendar = 'hebrew';
        hebDay = parsedHeb.hebDay;
        hebMonth = parsedHeb.hebMonth;
        if (parsedHeb.hebYear > 0) hebYear = parsedHeb.hebYear;
      }
    } else if (hebDay > 0 && hebMonth > 0) {
      sourceCalendar = 'hebrew';
    }

    if (sourceCalendar === 'gregorian') {
      const parsedFull = gregRawFull ? parseGregorianFlexible(gregRawFull) : null;
      const parsedPart = gregRawPartial ? parseGregorianFlexible(gregRawPartial) : null;
      const resolved = parsedFull || parsedPart;

      if (resolved) {
        if (!gregDay) gregDay = resolved.day;
        if (!gregMonth) gregMonth = resolved.month;
        if (!gregYear && resolved.year > 0) gregYear = resolved.year;
      }

      if (gregDay > 0 && gregMonth > 0) {
        const safeDay = clampGregorianDay(gregDay, gregMonth, gregYear);
        if (safeDay !== gregDay) {
          gregDay = safeDay;
          warning = 'היום בחודש הותאם למספר הימים התקין בחודש זה';
        }
        const converted = convertGregorianToHebrew(gregYear, gregMonth, gregDay, afterSunset);
        hebDay = converted.hebDay;
        hebMonth = converted.hebMonth;
        hebYear = converted.hebYear;
        if (!gregYear) {
          warning = 'תאריך חלקי ללא שנה — גיל לא יחושב';
        }
      } else {
        return {
          sheetKey,
          sheetName,
          rowIndex: idx + 2,
          valid: false,
          error: 'לא זוהה תאריך תקין (לועזי או עברי)',
          firstName,
          lastName,
          eventType,
          gender,
          sourceCalendar: 'gregorian',
          gregYear,
          gregMonth,
          gregDay,
          afterSunset,
          hebDay: 1,
          hebMonth: months.TISHREI,
          hebYear: 0,
          adarPreference,
          notes,
          hebrewPreview: '—',
        };
      }
    } else if (hebYear === 0) {
      warning = 'תאריך עברי ללא שנה — גיל לא יחושב';
    }

    const dupKey = `${firstName.trim().toLowerCase()}|${lastName.trim().toLowerCase()}|${eventType}`;
    const isDuplicateExisting = existingKeys.has(dupKey);

    return {
      sheetKey,
      sheetName,
      rowIndex: idx + 2,
      valid: true,
      warning,
      firstName: firstName.slice(0, 80),
      lastName: lastName.slice(0, 80),
      eventType,
      gender,
      sourceCalendar,
      gregYear,
      gregMonth,
      gregDay,
      afterSunset,
      hebDay,
      hebMonth,
      hebYear,
      adarPreference,
      ...(startTime ? { startTime, ...(endTime && endTime > startTime ? { endTime } : {}) } : {}),
      recurrenceFrequency,
      email,
      phone,
      notes: notes.slice(0, 500),
      hebrewPreview: formatHebrewDate(hebDay, hebMonth, hebYear),
      isDuplicateExisting,
    };
  });
}

export async function downloadSampleExcel(): Promise<void> {
  const XLSX = await import('xlsx');
  const sampleRows = [
    {
      'שם פרטי': 'יוסי',
      'שם משפחה': 'כהן',
      'סוג אירוע': 'יום הולדת',
      'תאריך לועזי': '14/03/2014',
      'אחרי שקיעה': 'לא',
      'מגדר': 'זכר',
      'תאריך עברי': '',
      'העדפת אדר': "אדר ב'",
      'שעה': '09:00–10:00',
      'אימייל': 'yossi@example.com',
      'טלפון': '050-1234567',
      'הערות': 'בר מצווה מתקרב',
    },
    {
      'שם פרטי': 'דוד ושרה',
      'שם משפחה': 'לוי',
      'סוג אירוע': 'יום נישואין',
      'תאריך לועזי': '22/08/2010',
      'אחרי שקיעה': 'כן',
      'מגדר': '',
      'תאריך עברי': '',
      'העדפת אדר': '',
      'שעה': '',
      'אימייל': '',
      'טלפון': '',
      'הערות': 'חופה בערב',
    },
    {
      'שם פרטי': 'אברהם בן יצחק',
      'שם משפחה': 'מזרחי',
      'סוג אירוע': 'יארצייט',
      'תאריך לועזי': '',
      'אחרי שקיעה': 'לא',
      'מגדר': 'זכר',
      'תאריך עברי': 'ט״ו באדר א׳ תשנ״ט',
      'העדפת אדר': "אדר א'",
      'שעה': '',
      'אימייל': '',
      'טלפון': '',
      'הערות': 'סבא ז"ל',
    },
    {
      'שם פרטי': 'נועה',
      'שם משפחה': 'ישראלי',
      'סוג אירוע': 'יום הולדת',
      'תאריך לועזי': '05/06',
      'אחרי שקיעה': 'לא',
      'מגדר': 'נקבה',
      'תאריך עברי': '',
      'העדפת אדר': '',
      'שעה': '',
      'אימייל': '',
      'טלפון': '',
      'הערות': 'תאריך חלקי ללא שנת לידה',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'אירועים לדוגמה');
  XLSX.writeFile(wb, 'sample-hebrew-events.xlsx');
}
