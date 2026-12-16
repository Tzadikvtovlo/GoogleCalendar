import {
  ComputedOccurrence,
  DEFAULT_REMINDER_SETTINGS,
  EVENT_TYPE_LABELS,
  ReminderSettings,
} from '../types/calendar';
import { computeReminderForDate, isValidTimeHHMM } from './hebrewEngine';

function escapeIcsText(str: string): string {
  return (str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  if (line.length <= 70) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    const chunk = line.slice(i, i === 0 ? 70 : i + 69);
    parts.push(i === 0 ? chunk : ' ' + chunk);
    i += i === 0 ? 70 : 69;
  }
  return parts.join('\r\n');
}

function formatIcsDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function formatIcsTimestamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function resolveTimedEnd(
  startDate: Date,
  startHHMM: string,
  endHHMM?: string
): { endDate: Date; endHHMM: string } {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const startTotal = sh * 60 + sm;
  if (isValidTimeHHMM(endHHMM)) {
    const [eh, em] = endHHMM.trim().split(':').map(Number);
    const endTotal = eh * 60 + em;
    const endDate = new Date(startDate);
    if (endTotal <= startTotal) {
      endDate.setDate(endDate.getDate() + 1);
    }
    return { endDate, endHHMM: endHHMM.trim() };
  }
  const endTotal = startTotal + 60;
  const endDate = new Date(startDate);
  if (endTotal >= 24 * 60) {
    endDate.setDate(endDate.getDate() + 1);
  }
  const normTotal = endTotal % (24 * 60);
  const eh = String(Math.floor(normTotal / 60)).padStart(2, '0');
  const em = String(normTotal % 60).padStart(2, '0');
  return { endDate, endHHMM: `${eh}:${em}` };
}

export function generateIcsContent(
  calendarName: string,
  occurrences: ComputedOccurrence[],
  reminderConfig: boolean | ReminderSettings = true
): string {
  const now = new Date();
  const nowStamp = formatIcsTimestamp(now);
  const sequence = Math.floor(now.getTime() / 1000);
  const hasAnyPerTypeReminder = (cfg: ReminderSettings) =>
    Object.values(cfg.perTypePresets || {}).some((p) => Boolean(p) && p !== 'none');
  const settings: ReminderSettings | null =
    typeof reminderConfig === 'boolean'
      ? reminderConfig
        ? DEFAULT_REMINDER_SETTINGS
        : null
      : reminderConfig.enabled && (reminderConfig.preset !== 'none' || hasAnyPerTypeReminder(reminderConfig))
      ? reminderConfig
      : null;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LuachIvri//Hebrew Calendar Sync//HE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    foldIcsLine(`X-WR-CALNAME:${escapeIcsText(calendarName)}`),
    'X-WR-TIMEZONE:Asia/Jerusalem',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Jerusalem',
    'BEGIN:STANDARD',
    'DTSTART:19701025T020000',
    'TZOFFSETFROM:+0300',
    'TZOFFSETTO:+0200',
    'TZNAME:IST',
    'END:STANDARD',
    'BEGIN:DAYLIGHT',
    'DTSTART:19700327T020000',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0300',
    'TZNAME:IDT',
    'END:DAYLIGHT',
    'END:VTIMEZONE',
  ];

  for (const occ of occurrences) {
    const startDate = occ.gregorianDate;
    const isTimed = Boolean(occ.isTimed && isValidTimeHHMM(occ.startTime));
    const uid = `${occ.occurrenceKey}@luach-ivri.app`;
    const baseCategory = EVENT_TYPE_LABELS[occ.event.eventType] || 'אירוע עברי';
    const category = occ.milestone === 'roundYear' ? `${baseCategory},שנה עגולה` : baseCategory;

    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${uid}`));
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`SEQUENCE:${sequence}`);
    lines.push('STATUS:CONFIRMED');

    if (isTimed && occ.startTime) {
      const startTimeClean = occ.startTime.trim();
      const { endDate, endHHMM } = resolveTimedEnd(startDate, startTimeClean, occ.endTime);
      const dtStart = `${formatIcsDateOnly(startDate)}T${startTimeClean.replace(':', '')}00`;
      const dtEnd = `${formatIcsDateOnly(endDate)}T${endHHMM.replace(':', '')}00`;
      lines.push(`DTSTART;TZID=Asia/Jerusalem:${dtStart}`);
      lines.push(`DTEND;TZID=Asia/Jerusalem:${dtEnd}`);
    } else {
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(startDate)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(endDate)}`);
    }

    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(occ.renderedTitle)}`));
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(occ.renderedDescription)}`));
    lines.push(foldIcsLine(`CATEGORIES:${escapeIcsText(category)}`));
    lines.push(isTimed ? 'TRANSP:OPAQUE' : 'TRANSP:TRANSPARENT');

    if (settings) {
      const remInfo =
        occ.reminderInfo !== undefined
          ? occ.reminderInfo
          : computeReminderForDate(startDate, settings, isTimed ? occ.startTime : undefined, occ.event.eventType);
      if (remInfo) {
        const mins = remInfo.minutesBeforeStart;
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(occ.renderedTitle)}`));
        lines.push(`TRIGGER:${mins === 0 ? 'PT0M' : `-PT${mins}M`}`);
        lines.push('END:VALARM');
      }
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function downloadIcsFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 1000);
}
