import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, RotateCcw } from 'lucide-react';
import {
  DEFAULT_TEMPLATES,
  EventListDoc,
  EventTemplates,
  GENDER_LABELS,
  Gender,
  TEMPLATE_TOKENS,
} from '../types/calendar';
import { renderTemplateText } from '../lib/hebrewEngine';

interface TemplatesStudioProps {
  list: EventListDoc;
  onSaveTemplates: (templates: EventTemplates) => Promise<void>;
  onOpenGoogleSync?: () => void;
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
    key: 'roundBirthday',
    label: 'יום הולדת עגול (10, 20, 30...)',
    subtitle: 'מחליף אוטומטית את תבנית יום ההולדת בכפולות של 10',
    sampleVars: {
      'שם פרטי': 'יוסי',
      'שם משפחה': 'כהן',
      'שם מלא': 'יוסי כהן',
      'שנה': '30',
      'גיל': '30',
      'גיל_באותיות': 'ל׳',
      'תאריך_עברי': 'ט״ו באדר תשפ״ז',
      'תאריך_מקור': 'ט״ו באדר תשנ״ז',
      'פרשה': 'תצווה',
      'סוג_אירוע': 'יום הולדת',
      'הערות': 'עשור שלישי',
    },
  },
  {
    key: 'anniversary',
    label: 'יום נישואין',
    subtitle: 'חל על אירועי הנישואין ברשימה בשנים רגילות',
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
    key: 'roundAnniversary',
    label: 'יום נישואין עגול (10, 20, 25, 30...)',
    subtitle: 'מחליף אוטומטית בימי נישואין עגולים ובחתונת הכסף (25)',
    sampleVars: {
      'שם פרטי': 'דוד ושרה',
      'שם משפחה': 'רוזן',
      'שם מלא': 'דוד ושרה רוזן',
      'שנה': '20',
      'גיל': '20',
      'גיל_באותיות': 'כ׳',
      'תאריך_עברי': 'כ׳ באב תשפ״ז',
      'תאריך_מקור': 'כ׳ באב תשס״ז',
      'פרשה': 'ואתחנן',
      'סוג_אירוע': 'יום נישואין',
      'הערות': 'בשעה טובה',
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
      'שעה': '',
      'הערות': 'תהא נשמתו צרורה בצרור החיים',
    },
  },
  {
    key: 'yahrzeit11Months',
    label: 'סיום י״א חודש (שנה ראשונה)',
    subtitle: 'מתווסף אוטומטית לפטירות שטרם חלפו מהן 11 חודשים עבריים',
    sampleVars: {
      'שם פרטי': 'אברהם בן יצחק',
      'שם משפחה': 'אברהמי',
      'שם מלא': 'אברהם בן יצחק אברהמי',
      'שנה': '',
      'גיל': '',
      'גיל_באותיות': '',
      'תאריך_עברי': 'ה׳ בחשוון תשפ״ח',
      'תאריך_מקור': 'ו׳ בכסלו תשפ״ז',
      'פרשה': 'נח',
      'סוג_אירוע': 'יום פטירה (יארצייט)',
      'שעה': '',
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
  onOpenGoogleSync,
}) => {
  const [templates, setTemplates] = useState<EventTemplates>({
    ...DEFAULT_TEMPLATES,
    ...list.templates,
  });
  const [activeKey, setActiveKey] = useState<TemplateKey>('birthday');
  const [focusedField, setFocusedField] = useState<'title' | 'description'>('description');
  const [isSaving, setIsSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [showSyncCta, setShowSyncCta] = useState(false);
  const [previewGender, setPreviewGender] = useState<Gender>('male');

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
      if (onOpenGoogleSync) {
        setShowSyncCta(true);
      }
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

  const genderSampleVars: Record<string, string> =
    previewGender === 'female'
      ? {
          'לרגל_גיל': 'לרגל הגיעה לגיל',
          'הגיעו': 'הגיעה',
          'בן_בת': 'בת',
          'שלו_שלה': 'שלה',
        }
      : previewGender === 'male'
      ? {
          'לרגל_גיל': 'לרגל הגיעו לגיל',
          'הגיעו': 'הגיעו',
          'בן_בת': 'בן',
          'שלו_שלה': 'שלו',
        }
      : {
          'לרגל_גיל': 'לרגל גיל',
          'הגיעו': 'הגעה',
          'בן_בת': 'בן/בת',
          'שלו_שלה': 'שלו/ה',
        };
  const contactSampleVars: Record<string, string> =
    activeKey === 'yahrzeit' || activeKey === 'yahrzeit11Months'
      ? {
          'כתובת מייל': '',
          'כתובת_מייל': '',
          'מייל': '',
          'אימייל': '',
          email: '',
          'טלפון': '',
          'נייד': '',
          'מספר טלפון': '',
          'מספר_טלפון': '',
          phone: '',
        }
      : {
          'כתובת מייל': 'yossi@example.com',
          'כתובת_מייל': 'yossi@example.com',
          'מייל': 'yossi@example.com',
          'אימייל': 'yossi@example.com',
          email: 'yossi@example.com',
          'טלפון': '050-1234567',
          'נייד': '050-1234567',
          'מספר טלפון': '050-1234567',
          'מספר_טלפון': '050-1234567',
          phone: '050-1234567',
        };
  const mergedSampleVars = {
    ...currentSection.sampleVars,
    ...genderSampleVars,
    ...contactSampleVars,
  };
  const renderedPreviewTitle = renderTemplateText(
    currentPair.title,
    mergedSampleVars,
    previewGender
  );
  const renderedPreviewDesc = renderTemplateText(
    currentPair.description,
    mergedSampleVars,
    previewGender
  );

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-purple-950 dark:text-[#fef9eb]">
            תבניות ונוסחים לאירועי היומן
          </h1>
          <p className="text-sm text-stone-600 dark:text-purple-200/75 mt-1">
            התאימו אישית את המלל שיופיע ביומן גוגל ובקבצי ICS עבור רשימת &quot;{list.name}&quot; תוך שילוב משתנים אוטומטיים.
          </p>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={() => void handleSave()}
          className="royal-cta-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {savedToast ? <Check size={16} /> : null}
          <span>{savedToast ? 'התבניות נשמרו' : isSaving ? 'שומר...' : 'שמור תבניות'}</span>
        </button>
      </div>

      {showSyncCta && onOpenGoogleSync && (
        <div className="surface-card rounded-xl px-4 py-3 border border-amber-600/35 dark:border-amber-400/35 bg-[#fcf4df]/90 dark:bg-[#23123d]/90 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-purple-950 dark:text-amber-100">
            התבניות נשמרו! כדי להחיל את הנוסחים החדשים גם על אירועים ביומן Google, בצעו סנכרון מחדש.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenGoogleSync}
              className="royal-cta-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RefreshCw size={13} />
              <span>סנכרן ליומן Google עכשיו</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSyncCta(false)}
              className="px-2.5 py-1.5 text-xs text-stone-600 dark:text-purple-200/75 hover:text-purple-950 dark:hover:text-amber-200 cursor-pointer"
            >
              סגור
            </button>
          </div>
        </div>
      )}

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
                    ? 'bg-purple-950 text-amber-100 border-amber-500/45 dark:bg-[#2d1452] dark:border-amber-400/45 dark:text-amber-200 shadow-xs'
                    : 'border-transparent text-stone-700 dark:text-purple-100/85 hover:bg-amber-50/70 dark:hover:bg-purple-900/30'
                }`}
              >
                <div className="text-sm font-semibold">{sec.label}</div>
                <div
                  className={`text-xs mt-0.5 ${
                    isActive
                      ? 'text-amber-200/85 dark:text-amber-100/75'
                      : 'text-stone-500 dark:text-purple-200/65'
                  }`}
                >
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
              <h2 className="text-base font-bold text-purple-950 dark:text-[#fef9eb]">
                עריכת נוסח: {currentSection.label}
              </h2>
              <p className="text-xs text-stone-500 dark:text-purple-200/70 mt-0.5">
                {currentSection.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetOne}
              className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-purple-200/75 hover:text-purple-900 dark:hover:text-amber-300 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>אפס לברירת מחדל</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-purple-200 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#110820] text-stone-900 dark:text-amber-50"
              />
            </div>
          </div>

          {/* Clickable Variable Tokens */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-stone-700 dark:text-purple-200">
              לחצו להוספת משתנה ל{focusedField === 'title' ? 'כותרת' : 'תיאור'}:
            </div>
            <p className="text-[11px] text-stone-500 dark:text-purple-200/70">
              משתני <code className="font-mono-num" dir="ltr">{'{{כתובת מייל}}'}</code> ו־<code className="font-mono-num" dir="ltr">{'{{טלפון}}'}</code> משולבים מקומית על ידי האתר מתוך פרטי האירוע או איש הקשר המקושר — כך שביומן גוגל או בברכה מופיע הערך האמיתי עצמו.
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATE_TOKENS.map((t) => (
                <button
                  key={t.token}
                  type="button"
                  onClick={() => handleInsertToken(t.token)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-800/25 dark:border-amber-400/25 bg-[#fcf8ef] dark:bg-[#140a24] hover:border-purple-800 dark:hover:border-amber-400 text-purple-950 dark:text-amber-100 transition-colors cursor-pointer"
                  title={`דוגמה: ${t.example}`}
                >
                  <span className="font-medium">{t.label}</span>
                  <span className="text-stone-400 dark:text-purple-300/60 mr-1.5 font-mono-num" dir="ltr">
                    {t.token}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview */}
          <div className="surface-inset p-4 rounded-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
                תצוגה מקדימה חיה ביומן גוגל
              </div>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#efe7d6]/85 dark:bg-[#130922] border border-amber-800/20 dark:border-amber-400/20">
                {(['male', 'female', 'unspecified'] as Gender[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setPreviewGender(g)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      previewGender === g
                        ? 'bg-purple-950 text-amber-100 dark:bg-amber-400 dark:text-purple-950 font-semibold'
                        : 'text-stone-700 dark:text-purple-200/80'
                    }`}
                  >
                    {GENDER_LABELS[g]}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-base font-semibold text-purple-950 dark:text-amber-50">
              {renderedPreviewTitle || '—'}
            </div>
            <div className="text-sm text-stone-700 dark:text-purple-100/80 leading-relaxed">
              {renderedPreviewDesc || '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
