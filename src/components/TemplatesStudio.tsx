import React, { useEffect, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import {
  DEFAULT_TEMPLATES,
  EventListDoc,
  EventTemplates,
  TEMPLATE_TOKENS,
} from '../types/calendar';
import { renderTemplateText } from '../lib/hebrewEngine';

interface TemplatesStudioProps {
  list: EventListDoc;
  onSaveTemplates: (templates: EventTemplates) => Promise<void>;
}

type TemplateKey = keyof EventTemplates;

const TEMPLATE_SECTIONS: Array<{
  key: TemplateKey;
  label: string;
  subtitle: string;
  sampleVars: Record<string, string>;
}> = [
  {
    key: 'birthday',
    label: 'יום הולדת רגיל',
    subtitle: 'חל על כל ימי ההולדת למעט שנות ציון דרך מיוחדות',
    sampleVars: {
      'שם פרטי': 'יוסי',
      'שם משפחה': 'כהן',
      'שם מלא': 'יוסי כהן',
      'שנה': '28',
      'גיל': '28',
      'גיל_באותיות': 'כ״ח',
      'תאריך_עברי': 'ט״ו באדר תשפ״ז',
      'תאריך_מקור': 'ט״ו באדר תשנ״ט',
      'פרשה': 'תצווה',
      'סוג_אירוע': 'יום הולדת',
      'הערות': 'נולד בבוקר',
    },
  },
  {
    key: 'barMitzvah',
    label: 'בר מצווה (גיל 13)',
    subtitle: 'מחליף אוטומטית את תבנית יום ההולדת בגיל 13',
    sampleVars: {
      'שם פרטי': 'איתי',
      'שם משפחה': 'לוי',
      'שם מלא': 'איתי לוי',
      'שנה': '13',
      'גיל': '13',
      'גיל_באותיות': 'י״ג',
      'תאריך_עברי': 'כ״ד בתשרי תשפ״ז',
      'תאריך_מקור': 'כ״ד בתשרי תשע״ד',
      'פרשה': 'בראשית',
      'סוג_אירוע': 'יום הולדת',
      'הערות': 'שבת עלייה לתורה',
    },
  },
  {
    key: 'batMitzvah',
    label: 'בת מצווה (גיל 12)',
    subtitle: 'מחליף אוטומטית את תבנית יום ההולדת בגיל 12',
    sampleVars: {
      'שם פרטי': 'נועה',
      'שם משפחה': 'ישראלי',
      'שם מלא': 'נועה ישראלי',
      'שנה': '12',
      'גיל': '12',
      'גיל_באותיות': 'י״ב',
      'תאריך_עברי': 'י׳ בשבט תשפ״ז',
      'תאריך_מקור': 'י׳ בשבט תשע״ה',
      'פרשה': 'בשלח',
      'סוג_אירוע': 'יום הולדת',
      'הערות': '',
    },
  },
  {
    key: 'chalakah',
    label: 'חלאקה (גיל 3)',
    subtitle: 'מחליף אוטומטית את תבנית יום ההולדת בגיל 3',
    sampleVars: {
      'שם פרטי': 'דניאל',
      'שם משפחה': 'מזרחי',
      'שם מלא': 'דניאל מזרחי',
      'שנה': '3',
      'גיל': '3',
      'גיל_באותיות': 'ג׳',
      'תאריך_עברי': 'י״ח באייר תשפ״ז',
      'תאריך_מקור': 'י״ח באייר תשפ״ד',
      'פרשה': 'אמור',
      'סוג_אירוע': 'יום הולדת',
      'הערות': 'ל״ג בעומר',
    },
  },
  {
    key: 'anniversary',
    label: 'יום נישואין',
    subtitle: 'חל על כל אירועי הנישואין ברשימה',
    sampleVars: {
      'שם פרטי': 'דוד ושרה',
      'שם משפחה': 'רוזן',
      'שם מלא': 'דוד ושרה רוזן',
      'שנה': '15',
      'גיל': '15',
      'גיל_באותיות': 'ט״ו',
      'תאריך_עברי': 'כ׳ באב תשפ״ז',
      'תאריך_מקור': 'כ׳ באב תשע״ב',
      'פרשה': 'ואתחנן',
      'סוג_אירוע': 'יום נישואין',
      'הערות': '',
    },
  },
  {
    key: 'yahrzeit',
    label: 'יום פטירה (יארצייט)',
    subtitle: 'חל על כל אירועי הזיכרון והיארצייט',
    sampleVars: {
      'שם פרטי': 'אברהם בן יצחק',
      'שם משפחה': 'אברהמי',
      'שם מלא': 'אברהם בן יצחק אברהמי',
      'שנה': '10',
      'גיל': '10',
      'גיל_באותיות': 'י׳',
      'תאריך_עברי': 'ו׳ בכסלו תשפ״ז',
      'תאריך_מקור': 'ו׳ בכסלו תשע״ז',
      'פרשה': 'ויצא',
      'סוג_אירוע': 'יום פטירה (יארצייט)',
      'הערות': 'תהא נשמתו צרורה בצרור החיים',
    },
  },
  {
    key: 'unspecified',
    label: 'לא מוגדר (אירוע כללי / פגישה)',
    subtitle: 'חל על אירועים שסווגו כ"לא מוגדר"',
    sampleVars: {
      'שם פרטי': 'פגישת צוות',
      'שם משפחה': '',
      'שם מלא': 'פגישת צוות',
      'שנה': '',
      'גיל': '',
      'גיל_באותיות': '',
      'תאריך_עברי': 'כ״ב באייר תשפ״ז',
      'תאריך_מקור': 'כ״ב באייר תשפ״ז',
      'פרשה': 'בהר',
      'סוג_אירוע': 'לא מוגדר',
      'הערות': 'במשרד המרכזי',
    },
  },
];

export const TemplatesStudio: React.FC<TemplatesStudioProps> = ({
  list,
  onSaveTemplates,
}) => {
  const [templates, setTemplates] = useState<EventTemplates>({
    ...DEFAULT_TEMPLATES,
    ...list.templates,
  });
  const [activeKey, setActiveKey] = useState<TemplateKey>('birthday');
  const [focusedField, setFocusedField] = useState<'title' | 'description'>('description');
  const [isSaving, setIsSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setTemplates({ ...DEFAULT_TEMPLATES, ...list.templates });
  }, [list.id, list.templates]);

  const currentSection =
    TEMPLATE_SECTIONS.find((s) => s.key === activeKey) || TEMPLATE_SECTIONS[0];
  const currentPair =
    templates[activeKey] ||
    DEFAULT_TEMPLATES[activeKey] ||
    DEFAULT_TEMPLATES.birthday;

  const handleInsertToken = (token: string) => {
    setTemplates((prev) => {
      const base =
        prev[activeKey] ||
        DEFAULT_TEMPLATES[activeKey] ||
        DEFAULT_TEMPLATES.birthday;
      const curVal = base[focusedField] || '';
      return {
        ...prev,
        [activeKey]: {
          ...base,
          [focusedField]: `${curVal}${
            curVal && !curVal.endsWith(' ') ? ' ' : ''
          }${token}`,
        },
      };
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveTemplates(templates);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetOne = () => {
    setTemplates((prev) => ({
      ...prev,
      [activeKey]: DEFAULT_TEMPLATES[activeKey],
    }));
  };

  const renderedPreviewTitle = renderTemplateText(
    currentPair.title,
    currentSection.sampleVars
  );
  const renderedPreviewDesc = renderTemplateText(
    currentPair.description,
    currentSection.sampleVars
  );

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            תבניות ונוסחים לאירועי היומן
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            התאימו אישית את המלל שיופיע ביומן גוגל ובקבצי ICS עבור רשימת "{list.name}" תוך שילוב משתנים אוטומטיים.
          </p>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {savedToast ? <Check size={16} /> : null}
          <span>{savedToast ? 'התבניות נשמרו' : isSaving ? 'שומר...' : 'שמור תבניות'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Category Selector */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-3 space-y-1 h-fit">
          {TEMPLATE_SECTIONS.map((sec) => {
            const isActive = sec.key === activeKey;
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => setActiveKey(sec.key)}
                className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-sky-50/90 dark:bg-blue-950/55 border-sky-200/80 dark:border-blue-800/60 text-blue-800 dark:text-blue-200'
                    : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="text-sm font-semibold">{sec.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {sec.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* Editor & Live Preview */}
        <div className="lg:col-span-8 surface-card rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                עריכת נוסח: {currentSection.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {currentSection.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetOne}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>אפס לברירת מחדל</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                כותרת האירוע ביומן
              </label>
              <input
                type="text"
                maxLength={200}
                value={currentPair.title}
                onFocus={() => setFocusedField('title')}
                onChange={(e) =>
                  setTemplates((prev) => ({
                    ...prev,
                    [activeKey]: {
                      ...(prev[activeKey] || currentPair),
                      title: e.target.value,
                    },
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                תיאור מפורט באירוע
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={currentPair.description}
                onFocus={() => setFocusedField('description')}
                onChange={(e) =>
                  setTemplates((prev) => ({
                    ...prev,
                    [activeKey]: {
                      ...(prev[activeKey] || currentPair),
                      description: e.target.value,
                    },
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {/* Clickable Variable Tokens */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              לחצו להוספת משתנה ל{focusedField === 'title' ? 'כותרת' : 'תיאור'}:
            </div>
            <div className="flex flex-wrap gap-2">
              {TEMPLATE_TOKENS.map((t) => (
                <button
                  key={t.token}
                  type="button"
                  onClick={() => handleInsertToken(t.token)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  title={`דוגמה: ${t.example}`}
                >
                  <span className="font-medium">{t.label}</span>
                  <span className="text-slate-400 mr-1.5 font-mono-num" dir="ltr">
                    {t.token}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview */}
          <div className="surface-inset p-4 rounded-xl space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              תצוגה מקדימה חיה ביומן גוגל
            </div>
            <div className="text-base font-semibold text-slate-900 dark:text-white">
              {renderedPreviewTitle || '—'}
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {renderedPreviewDesc || '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
