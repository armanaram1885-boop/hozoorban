import type {
  Course,
  CourseStudentCrossRef,
  DegreeLevel,
  ExecutiveSubType,
  FacultyArticle,
  FacultyArticleTargets,
  FacultyPointEntry,
  FacultyPointsState,
  ResearchSubType,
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

export const DEGREE_LEVELS: Array<{ id: DegreeLevel; label: string; shortLabel: string }> = [
  { id: 'associate', label: 'کاردانی', shortLabel: 'کاردانی' },
  { id: 'bachelor', label: 'کارشناسی', shortLabel: 'کارشناسی' },
  { id: 'master', label: 'کارشناسی ارشد', shortLabel: 'ک. ارشد' },
  { id: 'phd', label: 'دکتری', shortLabel: 'دکتری' },
];

export const RESEARCH_SUBTYPES: Array<{
  id: ResearchSubType;
  label: string;
  group: 'book' | 'journal' | 'conf' | 'other';
  isValidArticle?: boolean;
}> = [
  { id: 'book_author', label: 'تالیف یا تصنیف', group: 'book' },
  { id: 'book_reprint', label: 'تجدید چاپ', group: 'book' },
  { id: 'book_review', label: 'بررسی، نقد و ویرایش', group: 'book' },
  { id: 'book_critical', label: 'تصحیح انتقادی', group: 'book' },
  { id: 'book_translation', label: 'ترجمه (علوم انسانی)', group: 'book' },
  { id: 'journal_isc', label: 'علمی - پژوهشی', group: 'journal', isValidArticle: true },
  { id: 'journal_promo', label: 'علمی - ترویجی', group: 'journal', isValidArticle: true },
  { id: 'journal_review', label: 'مروری', group: 'journal', isValidArticle: true },
  { id: 'journal_thesis', label: 'مستخرج از پایان‌نامه', group: 'journal', isValidArticle: true },
  { id: 'conf_full', label: 'مقاله کامل', group: 'conf' },
  { id: 'conf_abstract', label: 'خلاصه مقاله', group: 'conf' },
  { id: 'thesis_supervision', label: 'راهنمایی و مشاوره پایان‌نامه‌ها', group: 'other' },
  { id: 'scientific_report', label: 'گزارش علمی یا تحلیلی', group: 'other' },
  { id: 'peer_review', label: 'داوری و نظارت بر فعالیت‌های پژوهشی', group: 'other' },
  { id: 'artistic_work', label: 'اثر بدیع و ارزنده هنری', group: 'other' },
  { id: 'patent', label: 'اختراع و اکتشاف', group: 'other' },
  { id: 'other', label: 'سایر موارد', group: 'other' },
];

export const EXECUTIVE_SUBTYPES: Array<{ id: ExecutiveSubType; label: string }> = [
  { id: 'conf_secretary', label: 'دبیری همایش‌های علمی' },
  { id: 'scientific_pole', label: 'عضویت در هسته‌های علمی قطب‌های علمی' },
  { id: 'editorial_board', label: 'مدیر مسئولی، سردبیری، عضویت در هیات تحریریه' },
  { id: 'workshop_exhibition', label: 'برپایی کارگاه آموزشی و نمایشگاه پژوهشی' },
  { id: 'website_design', label: 'طراحی و راه‌اندازی سایت کامپیوتری' },
  { id: 'univ_ministry_exec', label: 'امور اجرایی دانشگاهها و ستاد وزارت' },
  { id: 'msrt_committee', label: 'عضویت در کمیته‌های وزارت علوم' },
  { id: 'park_council', label: 'عضویت در شورای پارک‌ها / مراکز رشد' },
  { id: 'other', label: 'سایر خدمات' },
];

export interface AutoTeachingCourseItem {
  courseId: number;
  title: string;
  term: string;
  semesterHalf: 'first' | 'second';
  degreeLevel: DegreeLevel;
  teachingLocation: string;
  studentCount: number;
  baseCredits: number;
  multiplier: 1 | 2;
  effectiveCredits: number;
}

export interface AutoTeachingSummary {
  items: AutoTeachingCourseItem[];
  totalBaseCredits: number;
  totalEffectiveCredits: number;
  firstHalfEffectiveCredits: number;
  secondHalfEffectiveCredits: number;
  doubledCount: number;
}

export function detectSemesterHalf(term?: string): 'first' | 'second' {
  const t = (term ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return 'first';
  if (
    t.includes('دوم') ||
    t.includes('بهمن') ||
    t.includes('تابستان') ||
    /[-/]2\b/.test(t) ||
    /[-/]۲\b/.test(t)
  ) {
    return 'second';
  }
  return 'first';
}

export function computeAutoTeachingCourses(
  courses: Course[],
  courseStudents: CourseStudentCrossRef[],
  defaultLocation = 'دانشگاه حضرت معصومه (س)',
): AutoTeachingSummary {
  const countMap: Record<number, number> = {};
  for (const ref of courseStudents) {
    countMap[ref.courseId] = (countMap[ref.courseId] ?? 0) + 1;
  }

  let totalBaseCredits = 0;
  let totalEffectiveCredits = 0;
  let firstHalfEffectiveCredits = 0;
  let secondHalfEffectiveCredits = 0;
  let doubledCount = 0;

  const items: AutoTeachingCourseItem[] = courses.map((c) => {
    const studentCount = countMap[c.id] ?? 0;
    const baseCredits =
      typeof c.credits === 'number' && Number.isFinite(c.credits) && c.credits > 0
        ? c.credits
        : 0;
    const multiplier: 1 | 2 = studentCount >= 40 ? 2 : 1;
    const effectiveCredits = Math.round(baseCredits * multiplier * 100) / 100;
    const semesterHalf = detectSemesterHalf(c.term);

    totalBaseCredits += baseCredits;
    totalEffectiveCredits += effectiveCredits;
    if (semesterHalf === 'second') {
      secondHalfEffectiveCredits += effectiveCredits;
    } else {
      firstHalfEffectiveCredits += effectiveCredits;
    }
    if (multiplier === 2 && baseCredits > 0) {
      doubledCount += 1;
    }

    return {
      courseId: c.id,
      title: c.title,
      term: c.term?.trim() || '',
      semesterHalf,
      degreeLevel: c.degreeLevel || 'bachelor',
      teachingLocation: c.teachingLocation?.trim() || defaultLocation,
      studentCount,
      baseCredits,
      multiplier,
      effectiveCredits,
    };
  });

  return {
    items,
    totalBaseCredits: Math.round(totalBaseCredits * 100) / 100,
    totalEffectiveCredits: Math.round(totalEffectiveCredits * 100) / 100,
    firstHalfEffectiveCredits: Math.round(firstHalfEffectiveCredits * 100) / 100,
    secondHalfEffectiveCredits: Math.round(secondHalfEffectiveCredits * 100) / 100,
    doubledCount,
  };
}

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

/** Formats YYYY/MM/DD concisely for Persian RTL display: day/month/year right-to-left (e.g. موعد ترفیع: ۳۰/۸/۱۴۰۶). */
export function formatShortJalali(jalaliStr?: string | null): string {
  if (!jalaliStr?.trim()) return '';
  const parsed = parseJalali(jalaliStr);
  if (!parsed) return '';
  const [y, m, d] = parsed;
  const raw = `${d}\u200F/\u200F${m}\u200F/\u200F${y}`;
  return raw.replace(/\d/g, (ch) => '۰۱۲۳۴۵۶۷۸۹'[Number(ch)] ?? ch);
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
      'مقالات در نشریات',
      'مقالات در همایش',
      'تالیف و ترجمه کتاب',
      'پایان‌نامه',
      'طرح پژوهشی',
      'فعالیت در مجلات',
      'جوایز بین‌المللی',
      'داوری',
      'کمیت و کیفیت تدریس',
      'فرصت مطالعاتی',
      'کارگاه‌های آموزشی',
      'قرارداد',
      'تهیه جزوه و دستور کار',
      'اختراع و ابداعات',
      'فعالیت در همایش‌ها',
      'عضویت در مجامع علمی',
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
      reservedResearch2YearsAgo:
        typeof parsed.reservedResearch2YearsAgo === 'number' &&
        Number.isFinite(parsed.reservedResearch2YearsAgo)
          ? parsed.reservedResearch2YearsAgo
          : undefined,
      reservedResearch1YearAgo:
        typeof parsed.reservedResearch1YearAgo === 'number' &&
        Number.isFinite(parsed.reservedResearch1YearAgo)
          ? parsed.reservedResearch1YearAgo
          : undefined,
      reservedResearchCurrentYear:
        typeof parsed.reservedResearchCurrentYear === 'number' &&
        Number.isFinite(parsed.reservedResearchCurrentYear)
          ? parsed.reservedResearchCurrentYear
          : undefined,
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

export function isCulturalInCurrentRank(
  entry: FacultyPointEntry,
  currentRank?: string | null,
): boolean {
  const rank = (currentRank ?? '').trim();
  if (!rank) return true;
  const entryRank = (entry.academicRank ?? '').trim();
  if (!entryRank) return true;
  return entryRank === rank;
}

export function computePointsSummary(
  state: FacultyPointsState,
  options?: {
    promotionWindow?: PromotionWindow | null;
    period?: 'all' | PromotionPeriodBucket;
    extraEducationalScore?: number;
    currentRank?: string;
  },
) {
  const window = options?.promotionWindow ?? null;
  const period = options?.period ?? (window ? 'current' : 'all');
  const currentRank = options?.currentRank;
  const extraEdu =
    typeof options?.extraEducationalScore === 'number' &&
    Number.isFinite(options.extraEducationalScore) &&
    options.extraEducationalScore > 0
      ? options.extraEducationalScore
      : 0;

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

  let culturalRankTotal = 0;
  let culturalRankCount = 0;
  let entryCount = 0;
  for (const entry of state.entries) {
    const score = Number.isFinite(entry.score) ? entry.score : 0;
    const bucket = classifyPromotionPeriod(entry.dateMillis, window);
    periodCounts[bucket] += 1;
    periodTotals[bucket] += score;

    if (entry.article === 'cultural' && isCulturalInCurrentRank(entry, currentRank)) {
      culturalRankTotal += score;
      culturalRankCount += 1;
    }

    if (entry.article === 'cultural') {
      // Cultural points (Article 1) are tracked cumulatively per academic rank (10 pts/rank), not yearly.
      if (period === 'all' || isCulturalInCurrentRank(entry, currentRank)) {
        totals.cultural += score;
        counts.cultural += 1;
        entryCount += 1;
      }
    } else if (period === 'all' || bucket === period) {
      totals[entry.article] += score;
      counts[entry.article] += 1;
      entryCount += 1;
    }
  }

  totals.cultural = round2(totals.cultural);
  culturalRankTotal = round2(culturalRankTotal);
  totals.educational = round2(
    totals.educational + (period === 'all' || period === 'current' ? extraEdu : 0),
  );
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
    culturalRankTotal,
    culturalRankCount,
    periodCounts,
    periodTotals,
    totalEarned,
    totalTarget,
    entryCount,
  };
}
