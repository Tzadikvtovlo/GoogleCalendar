import {
  ADAR_PREFERENCE_LABELS,
  EVENT_TYPE_LABELS,
  EventListDoc,
  GENDER_LABELS,
  HebrewEventDoc,
} from '../types/calendar';
import {
  decodeEventNotes,
  formatHebrewDate,
  formatRoundMilestoneLabel,
  formatTimeRange,
  getHebrewMonthName,
  getNextOccurrenceForEvent,
  resolveEventContact,
} from './hebrewEngine';

export async function exportEventsToExcel(
  list: EventListDoc,
  events: HebrewEventDoc[],
  contacts?: import('../types/calendar').ContactDoc[]
): Promise<void> {
  const XLSX = await import('xlsx');
  const rows = events.map((ev) => {
    const nextOcc = getNextOccurrenceForEvent(ev, list, contacts);
    const decoded = decodeEventNotes(ev.notes);
    const rc = resolveEventContact(ev, contacts);
    const gregDateStr =
      ev.gregDay > 0 && ev.gregMonth > 0
        ? `${String(ev.gregDay).padStart(2, '0')}/${String(ev.gregMonth).padStart(2, '0')}${ev.gregYear > 0 ? `/${ev.gregYear}` : ''}`
        : '';

    return {
      'שם פרטי': ev.firstName || '',
      'שם משפחה': ev.lastName || '',
      'סוג אירוע': EVENT_TYPE_LABELS[ev.eventType] || '',
      'מגדר': GENDER_LABELS[ev.gender] || 'לא צוין',
      'תאריך לועזי': gregDateStr,
      'אחרי שקיעה': ev.afterSunset ? 'כן' : 'לא',
      'תאריך עברי מלא': formatHebrewDate(ev.hebDay, ev.hebMonth, ev.hebYear),
      'יום עברי': ev.hebDay,
      'חודש עברי': getHebrewMonthName(ev.hebMonth, ev.hebYear),
      'שנה עברית': ev.hebYear > 0 ? ev.hebYear : '',
      'שעה': formatTimeRange(ev.startTime, ev.endTime) || 'כל היום',
      'תדירות חזרה': ev.recurrenceFrequency === 'monthly' ? `חודשי (${ev.monthlyCount || 12} חודשים)` : 'שנתי',
      'העדפת אדר': ADAR_PREFERENCE_LABELS[ev.adarPreference] || '',
      'מועד קרוב (לועזי)': nextOcc ? nextOcc.gregorianFormatted : '',
      'מועד קרוב (עברי)': nextOcc ? nextOcc.hebrewDateFormatted : '',
      'גיל / שנה קרובה': nextOcc && nextOcc.age !== null ? nextOcc.age : '',
      'ציון דרך קרוב':
        nextOcc?.milestone === 'roundYear'
          ? formatRoundMilestoneLabel(ev.eventType, nextOcc.age)
          : nextOcc?.milestone === 'chalakah'
          ? 'חלאקה (3)'
          : nextOcc?.milestone === 'batMitzvah'
          ? 'בת מצווה (12)'
          : nextOcc?.milestone === 'barMitzvah'
          ? 'בר מצווה (13)'
          : nextOcc?.milestone === 'yahrzeit11Months'
          ? 'סיום י״א חודש'
          : '',
      'אימייל': rc.email || '',
      'טלפון': rc.phone || '',
      'הערות': decoded.cleanNotes || '',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 10 },
    { wch: 13 }, { wch: 11 }, { wch: 20 }, { wch: 9 },
    { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 20 }, { wch: 18 }, { wch: 16 },
    { wch: 20 }, { wch: 14 }, { wch: 18 }, { wch: 24 }, { wch: 16 }, { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const safeSheetName = (list.name || 'אירועים').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'אירועים';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  const safeFile = (list.name || 'luach-ivri').replace(/[\\/?*:"<>|]/g, '_').trim();
  XLSX.writeFile(wb, `${safeFile}.xlsx`);
}
