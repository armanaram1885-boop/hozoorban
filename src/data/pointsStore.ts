import type {
  FacultyArticle,
  FacultyArticleTargets,
  FacultyPointEntry,
  FacultyPointsState,
} from '../types';
import {
  jalaliDaysInMonth,
  jalaliLabel,
  jalaliToMillis,
  pad2,
  pad4,
  parseJalali,
  persianDate,
} from '../utils/persian';

const POINTS_STORAGE_KEY = 'ostadyar_faculty_points_v1';

export const DEFAULT_ARTICLE_TARGETS: FacultyArticleTargets = {
  cultural: 40,
  educational: 70,
  research: 70,
  executive: 30,
};

export type PromotionPeriodBucket = 'current' | 'before' | 'after';

export interface PromotionWindow {
  startDate: string; // YYYY/MM/DD
  endDate: string; // inclusive YYYY/MM/DD
  endExclusiveDate: string; // YYYY/MM/DD
  startKey: number;
  endExclusiveKey: number;
  startLabel: string;
  endLabel: string;
}

function dateTupleToKey(y: number, m: number, d: number): number {
  return y * 10000 + m * 100 + d;
}

export function dateMillisToJalaliKey(millis: number): number {
  const parsed = parseJalali(persianDate(millis));
  if (!parsed) return 0;
  return dateTupleToKey(parsed[0], parsed[1], parsed[2]);
}

export function getPromotionWindow(promotionDate?: string | null): PromotionWindow | null {
  if (!promotionDate?.trim()) return null;
  const parsed = parseJalali(promotionDate);
  if (!parsed) return null;
  const [y, m, d] = parsed;
  const validDay = Math.min(d, jalaliDaysInMonth(y, m));
  const startDate = `${pad4(y)}/${pad2(m)}/${pad2(validDay)}`;
  if (jalaliToMillis(startDate) === null) return null;

  const nextYear = y + 1;
  const endExclDay = Math.min(validDay, jalaliDaysInMonth(nextYear, m));
  const endExclusiveDate = `${pad4(nextYear)}/${pad2(m)}/${pad2(endExclDay)}`;
  const endExclusiveMillis = jalaliToMillis(endExclusiveDate);
  if (endExclusiveMillis === null) return null;

  const endDate = persianDate(endExclusiveMillis - 24 * 60 * 60 * 1000);
  return {
    startDate,
    endDate,
    endExclusiveDate,
    startKey: dateTupleToKey(y, m, validDay),
    endExclusiveKey: dateTupleToKey(nextYear, m, endExclDay),
    startLabel: jalaliLabel(startDate),
    endLabel: jalaliLabel(endDate),
  };
}

export function classifyPromotionPeriod(
  dateMillis: number,
  window: PromotionWindow | null,
): PromotionPeriodBucket {
  if (!window) return 'current';
  const key = dateMillisToJalaliKey(dateMillis);
  if (key < window.startKey) return 'before';
  if (key >= window.endExclusiveKey) return 'after';
  return 'current';
}

export interface ArticleMeta {
  id: FacultyArticle;
  number: string;
  label: string;
  shortLabel: string;
  description: string;
  ruleNote: string;
  suggestions: string[];
  accentBg: string;
  accentText: string;
  barColor: string;
}

export const FACULTY_ARTICLES: ArticleMeta[] = [
  {
    id: 'cultural',
    number: 'ماده ۱',
    label: 'فرهنگی، تربیتی و اجتماعی',
    shortLabel: 'فرهنگی',
    description: 'فعالیت‌های فرهنگی، کرسی‌های آزاداندیشی، مشاوره و رویدادهای اجتماعی',
    ruleNote: 'برای ارتقا به دانشیاری و استادی، معمولاً کسب حداقل ۱۰ امتیاز از ماده فرهنگی الزامی است.',
    suggestions: [
      'تدوین کتاب، مقاله و آثار هنری با رویکرد اسلامی',
      'تدوین پیوست فرهنگی و همکاری در اجرای امور فرهنگی',
      'مشاوره فرهنگی و همکاری با تشکل‌های دانشجویی',
      'استاد مشاور فرهنگی',
      'مشارکت در فعالیت‌های فرهنگی، تربیتی و اجتماعی',
      'پایبندی به ارزش‌های دینی، فرهنگی، ملی و انقلابی',
      'کسب جوایز و افتخارات فرهنگی',
      'مشارکت در کرسی‌های آزاداندیشی، نقد و نظریه‌پردازی',
      'شرکت در کارگاه‌های توانمندسازی فرهنگی-تربیتی',
      'برگزاری نمایشگاه آثار و کارگاه‌های هنری',
      'سایر فعالیت‌های فرهنگی',
    ],
    accentBg: 'bg-sky-50 dark:bg-sky-500/15',
    accentText: 'text-sky-700 dark:text-sky-300',
    barColor: '#0284c7',
  },
  {
    id: 'educational',
    number: 'ماده ۲',
    label: 'آموزشی',
    shortLabel: 'آموزشی',
    description: 'تدریس، راهنمایی پایان‌نامه، تدوین جزوه و طرح درس، کیفیت آموزشی',
    ruleNote: 'بر اساس کیفیت تدریس، راهنمایی و داوری پایان‌نامه و تولید محتوای آموزشی محاسبه می‌شود.',
    suggestions: [
      'تدریس موظف و مازاد دانشگاهی',
      'راهنمایی و مشاوره پایان‌نامه / رساله',
      'داوری پایان‌نامه و رساله',
      'تدوین طرح درس، جزوه و محتوای آموزشی',
      'ارزیابی کیفیت تدریس دانشجویان',
      'برگزاری کارگاه یا دوره تخصصی آموزشی',
      'بازنگری و تدوین سرفصل دروس',
      'مشاوره تحصیلی و هدایت دانشجویان',
      'تدریس با روش‌های نوین و آموزش مجازی',
      'سایر فعالیت‌های آموزشی',
    ],
    accentBg: 'bg-[var(--hb-soft)]',
    accentText: 'text-[var(--hb-primary-text)]',
    barColor: 'var(--hb-primary)',
  },
  {
    id: 'research',
    number: 'ماده ۳',
    label: 'پژوهشی و فناوری',
    shortLabel: 'پژوهشی',
    description: 'مقالات علمی، کتب، طرح‌های پژوهشی، همایش‌ها و دستاوردهای فناوری',
    ruleNote: 'حداقل ۴ امتیاز سالانه ضروری است که دست‌کم ۲ امتیاز آن باید از مقاله علمی-پژوهشی باشد.',
    suggestions: [
      'مقاله علمی-پژوهشی (داخلی / JCR / Scopus / WOS)',
      'مقاله علمی-مروری',
      'مقاله علمی-ترویجی',
      'مقاله در نشریات تخصصی دانشگاه',
      'مقاله کامل یا خلاصه در همایش علمی',
      'مقاله مستخرج از رساله',
      'مدخل دانشنامه، دائرةالمعارف و فرهنگ',
      'کتاب (تألیف، تصنیف، تصحیح یا ترجمه)',
      'طرح پژوهشی برون‌دانشگاهی',
      'ثبت اختراع داخلی یا بین‌المللی',
      'تولید دانش فنی و اکتشاف محصول‌محور',
      'اثر بدیع هنری، ادبی یا فلسفی',
      'کسب رتبه در جشنواره‌های معتبر',
      'فعالیت‌های جایگزین پژوهشی (جذب اعتبار، کارآفرینی، بین‌الملل)',
      'همکاری علمی و سایر فعالیت‌های پژوهشی',
    ],
    accentBg: 'bg-violet-50 dark:bg-violet-500/15',
    accentText: 'text-violet-700 dark:text-violet-300',
    barColor: '#7c3aed',
  },
  {
    id: 'executive',
    number: 'ماده ۴',
    label: 'اجرایی و مدیریتی',
    shortLabel: 'اجرایی',
    description: 'مسئولیت‌های اجرایی، عضویت در شوراها و کمیته‌ها، مدیریت طرح و گزارش تخصصی',
    ruleNote: 'حداقل ۱/۵ امتیاز در هر دوره ترفیع؛ حداکثر نصف سقف جدول برای مسئولیت‌های اجرایی لحاظ می‌شود.',
    suggestions: [
      'مسئولیت‌های اجرایی دانشگاهی (ریاست، مدیریت گروه، معاونت)',
      'عضویت در کمیته‌ها و شوراهای دانشگاهی',
      'مسئولیت‌های اجرایی فرادانشگاهی',
      'مدیریت طرح‌های پژوهشی و فناوری',
      'ارائه گزارش‌های موردی تخصصی-شغلی',
      'کسب عنوان عضو نمونه (کشوری، استانی، دانشگاهی)',
      'تکریم ارباب رجوع و رضایت‌مندی خدمت‌گیرندگان',
      'تعظیم شعائر اسلامی و مذهبی',
      'سایر فعالیت‌های اجرایی',
    ],
    accentBg: 'bg-amber-50 dark:bg-amber-500/15',
    accentText: 'text-amber-700 dark:text-amber-300',
    barColor: '#d97706',
  },
];

export function getArticleMeta(article: FacultyArticle): ArticleMeta {
  return FACULTY_ARTICLES.find((a) => a.id === article) ?? FACULTY_ARTICLES[0];
}

export function loadFacultyPointsState(): FacultyPointsState {
  if (typeof localStorage === 'undefined') {
    return { entries: [], targets: { ...DEFAULT_ARTICLE_TARGETS } };
  }
  try {
    const raw = localStorage.getItem(POINTS_STORAGE_KEY);
    if (!raw) return { entries: [], targets: { ...DEFAULT_ARTICLE_TARGETS } };
    const parsed = JSON.parse(raw) as Partial<FacultyPointsState>;
    const rawTargets: Partial<FacultyArticleTargets> = parsed.targets ?? {};
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      targets: {
        cultural:
          typeof rawTargets.cultural === 'number' && rawTargets.cultural > 0
            ? rawTargets.cultural
            : DEFAULT_ARTICLE_TARGETS.cultural,
        educational:
          typeof rawTargets.educational === 'number' && rawTargets.educational > 0
            ? rawTargets.educational
            : DEFAULT_ARTICLE_TARGETS.educational,
        research:
          typeof rawTargets.research === 'number' && rawTargets.research > 0
            ? rawTargets.research
            : DEFAULT_ARTICLE_TARGETS.research,
        executive:
          typeof rawTargets.executive === 'number' && rawTargets.executive > 0
            ? rawTargets.executive
            : DEFAULT_ARTICLE_TARGETS.executive,
      },
    };
  } catch {
    return { entries: [], targets: { ...DEFAULT_ARTICLE_TARGETS } };
  }
}

export function saveFacultyPointsState(state: FacultyPointsState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(POINTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertPointEntry(
  state: FacultyPointsState,
  entry: Omit<FacultyPointEntry, 'id' | 'createdAt'> & { id?: number; createdAt?: number },
): FacultyPointsState {
  if (entry.id && state.entries.some((e) => e.id === entry.id)) {
    return {
      ...state,
      entries: state.entries.map((e) =>
        e.id === entry.id ? { ...e, ...entry, id: e.id, createdAt: e.createdAt } : e,
      ),
    };
  }
  let maxId = 0;
  for (const item of state.entries) {
    if (item.id > maxId) maxId = item.id;
  }
  const created: FacultyPointEntry = {
    ...entry,
    id: maxId + 1,
    createdAt: Date.now(),
  };
  return {
    ...state,
    entries: [created, ...state.entries],
  };
}

export function deletePointEntry(state: FacultyPointsState, id: number): FacultyPointsState {
  return {
    ...state,
    entries: state.entries.filter((e) => e.id !== id),
  };
}

export function computePointsSummary(
  state: FacultyPointsState,
  options?: {
    promotionWindow?: PromotionWindow | null;
    period?: 'all' | PromotionPeriodBucket;
  },
) {
  const window = options?.promotionWindow ?? null;
  const period = options?.period ?? (window ? 'current' : 'all');

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const periodCounts: Record<PromotionPeriodBucket, number> = {
    current: 0,
    before: 0,
    after: 0,
  };
  const periodTotals: Record<PromotionPeriodBucket, number> = {
    current: 0,
    before: 0,
    after: 0,
  };

  const totals: Record<FacultyArticle, number> = {
    cultural: 0,
    educational: 0,
    research: 0,
    executive: 0,
  };
  const counts: Record<FacultyArticle, number> = {
    cultural: 0,
    educational: 0,
    research: 0,
    executive: 0,
  };

  let entryCount = 0;
  for (const entry of state.entries) {
    const score = Number.isFinite(entry.score) ? entry.score : 0;
    const bucket = classifyPromotionPeriod(entry.dateMillis, window);
    periodCounts[bucket] += 1;
    periodTotals[bucket] += score;

    if (period === 'all' || bucket === period) {
      totals[entry.article] += score;
      counts[entry.article] += 1;
      entryCount += 1;
    }
  }

  totals.cultural = round2(totals.cultural);
  totals.educational = round2(totals.educational);
  totals.research = round2(totals.research);
  totals.executive = round2(totals.executive);

  periodTotals.current = round2(periodTotals.current);
  periodTotals.before = round2(periodTotals.before);
  periodTotals.after = round2(periodTotals.after);

  const totalEarned = round2(
    totals.cultural + totals.educational + totals.research + totals.executive,
  );
  const totalTarget = round2(
    state.targets.cultural +
      state.targets.educational +
      state.targets.research +
      state.targets.executive,
  );

  return {
    totals,
    counts,
    periodCounts,
    periodTotals,
    totalEarned,
    totalTarget,
    entryCount,
  };
}
