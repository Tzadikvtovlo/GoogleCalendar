import {
  ComputedOccurrence,
  DEFAULT_REMINDER_SETTINGS,
  EVENT_TYPE_LABELS,
  ReminderSettings,
} from '../types/calendar';
import { computeReminderForDate } from './hebrewEngine';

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

export function generateIcsContent(
  calendarName: string,
  occurrences: ComputedOccurrence[],
  reminderConfig: boolean | ReminderSettings = true
): string {
  const now = new Date();
  const nowStamp = formatIcsTimestamp(now);
  const sequence = Math.floor(now.getTime() / 1000);
  const settings: ReminderSettings | null =
    typeof reminderConfig === 'boolean'
      ? reminderConfig
        ? DEFAULT_REMINDER_SETTINGS
        : null
      : reminderConfig.enabled && reminderConfig.preset !== 'none'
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
  ];

  for (const occ of occurrences) {
    const startDate = occ.gregorianDate;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 1);

    const dtStart = formatIcsDateOnly(startDate);
    const dtEnd = formatIcsDateOnly(endDate);
    const uid = `${occ.eventId}_${occ.targetHebYear}${occ.isAdarDuplicate ? '_2' : ''}@luach-ivri.app`;
    const category = EVENT_TYPE_LABELS[occ.event.eventType] || 'אירוע עברי';

    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${uid}`));
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`SEQUENCE:${sequence}`);
    lines.push('STATUS:CONFIRMED');
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(occ.renderedTitle)}`));
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(occ.renderedDescription)}`));
    lines.push(foldIcsLine(`CATEGORIES:${escapeIcsText(category)}`));
    lines.push('TRANSP:TRANSPARENT');

    if (settings) {
      const remInfo = occ.reminderInfo || computeReminderForDate(startDate, settings);
      const mins = remInfo ? remInfo.minutesBeforeMidnight : 0;
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(occ.renderedTitle)}`));
      lines.push(`TRIGGER:${mins === 0 ? 'PT0M' : `-PT${mins}M`}`);
      lines.push('END:VALARM');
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
