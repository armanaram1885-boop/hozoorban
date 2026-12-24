import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Info,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FacultyArticle,
  FacultyArticleTargets,
  FacultyPointEntry,
  FacultyPointsState,
  PointEntryStatus,
  StoredFileMeta,
} from '../types';
import {
  classifyPromotionPeriod,
  computePointsSummary,
  deletePointEntry,
  FACULTY_ARTICLES,
  getArticleMeta,
  getPromotionWindow,
  PromotionPeriodBucket,
  upsertPointEntry,
} from '../data/pointsStore';
import {
  deleteAttachmentFile,
  downloadAttachmentFile,
  formatFileSize,
  saveAttachmentFile,
} from '../utils/fileDb';
import { jalaliToMillis, normalizeDigits, persianDate, toPersianDigits } from '../utils/persian';
import { ModalDialog } from './CommonUI';
import { DateField, JalaliDatePickerDialog } from './JalaliDatePicker';
import {
  buildPromotionReportHtml,
  downloadHtmlDocument,
  triggerHtmlPrint,
} from '../utils/printTemplates';

interface FacultyPointsScreenProps {
  promotionDate?: string;
  professorName?: string;
  universityName?: string;
  universityLogoSrc?: string;
  state: FacultyPointsState;
  onChange: (updater: (prev: FacultyPointsState) => FacultyPointsState) => void;
  onOpenPromotionSettings: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_LABEL: Record<PointEntryStatus, string> = {
  recorded: 'ثبت‌شده',
  pending: 'در حال بررسی',
  approved: 'تأییدشده',
};

const PERIOD_LABEL: Record<PromotionPeriodBucket, string> = {
  current: 'دوره جاری',
  before: 'قبل از دوره',
  after: 'بعد از دوره',
};

function currentJalaliYear(): string {
  const parts = persianDate(Date.now()).split('/');
  return parts[0] ? normalizeDigits(parts[0]) : '1405';
}

export const FacultyPointsScreen: React.FC<FacultyPointsScreenProps> = ({
  promotionDate,
  professorName,
  universityName,
  universityLogoSrc,
  state,
  onChange,
  onOpenPromotionSettings,
  onNotify,
}) => {
  const promotionWindow = useMemo(() => getPromotionWindow(promotionDate), [promotionDate]);

  const [articleFilter, setArticleFilter] = useState<'all' | FacultyArticle>('all');
  const [periodFilter, setPeriodFilter] = useState<'all' | PromotionPeriodBucket>(
    promotionWindow ? 'current' : 'all',
  );
  const [search, setSearch] = useState('');

  useEffect(() => {
    setPeriodFilter(promotionWindow ? 'current' : 'all');
  }, [promotionWindow?.startDate]);

  // Add/Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<FacultyPointEntry | null>(null);
  const [article, setArticle] = useState<FacultyArticle>('educational');
  const [selectedTitle, setSelectedTitle] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [scoreText, setScoreText] = useState('');
  const [dateStr, setDateStr] = useState(() => persianDate(Date.now()));
  const [academicYear, setAcademicYear] = useState(() => currentJalaliYear());
  const [status, setStatus] = useState<PointEntryStatus>('recorded');
  const [referenceCode, setReferenceCode] = useState('');
  const [note, setNote] = useState('');
  const [attachment, setAttachment] = useState<StoredFileMeta | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Target caps modal
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [draftTargets, setDraftTargets] = useState<FacultyArticleTargets>(state.targets);

  // Delete confirmation
  const [pendingDelete, setPendingDelete] = useState<FacultyPointEntry | null>(null);

  useEffect(() => {
    const onCloseModal = (ev: Event) => {
      if (showDatePicker) {
        ev.preventDefault();
        setShowDatePicker(false);
      } else if (pendingDelete) {
        ev.preventDefault();
        setPendingDelete(null);
      } else if (showTargetsModal) {
        ev.preventDefault();
        setShowTargetsModal(false);
      } else if (showModal) {
        ev.preventDefault();
        setShowModal(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [showDatePicker, pendingDelete, showTargetsModal, showModal]);

  const effectivePeriod: 'all' | PromotionPeriodBucket = promotionWindow ? periodFilter : 'all';

  const summary = useMemo(
    () =>
      computePointsSummary(state, {
        promotionWindow,
        period: effectivePeriod,
      }),
    [state, promotionWindow, effectivePeriod],
  );

  const totalPct =
    summary.totalTarget > 0
      ? Math.min(100, Math.round((summary.totalEarned / summary.totalTarget) * 100))
      : 0;

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.entries.filter((e) => {
      if (articleFilter !== 'all' && e.article !== articleFilter) return false;
      if (promotionWindow && effectivePeriod !== 'all') {
        const bucket = classifyPromotionPeriod(e.dateMillis, promotionWindow);
        if (bucket !== effectivePeriod) return false;
      }
      if (!q) return true;
      const meta = getArticleMeta(e.article);
      return [e.title, e.category, e.referenceCode, e.note, meta.shortLabel, meta.number]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [state.entries, articleFilter, promotionWindow, effectivePeriod, search]);

  const regulationChecks = useMemo(() => {
    const scopeEntries = promotionWindow
      ? state.entries.filter((e) => classifyPromotionPeriod(e.dateMillis, promotionWindow) === 'current')
      : state.entries;
    const researchSum = scopeEntries
      .filter((e) => e.article === 'research')
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);
    const articleSum = scopeEntries
      .filter(
        (e) =>
          e.article === 'research' &&
          (e.category.includes('مقاله') || e.title.includes('مقاله')),
      )
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);
    const culturalSum = scopeEntries
      .filter((e) => e.article === 'cultural')
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);
    const executiveSum = scopeEntries
      .filter((e) => e.article === 'executive')
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);

    const warnings: string[] = [];
    if (researchSum < 4) {
      warnings.push(`حداقل ۴ امتیاز پژوهشی (${toPersianDigits(Math.round(researchSum * 10) / 10)} ثبت شده)`);
    }
    if (articleSum < 2) {
      warnings.push(`حداقل ۲ امتیاز مقاله علمی-پژوهشی (${toPersianDigits(Math.round(articleSum * 10) / 10)} ثبت شده)`);
    }
    if (executiveSum < 1.5) {
      warnings.push(`حداقل ۱/۵ امتیاز اجرایی (${toPersianDigits(Math.round(executiveSum * 10) / 10)} ثبت شده)`);
    }
    if (culturalSum < 10) {
      warnings.push(`پیشنهاد حداقل ۱۰ امتیاز فرهنگی (${toPersianDigits(Math.round(culturalSum * 10) / 10)} ثبت شده)`);
    }
    return { warnings, allMet: warnings.length === 0 };
  }, [state.entries, promotionWindow]);

  const handlePrintPromotionReport = () => {
    const html = buildPromotionReportHtml(
      {
        universityName: universityName || 'دانشگاه حضرت معصومه (س)',
        universityLogoSrc: universityLogoSrc || '/university-logo.png',
        professorName: professorName || 'عضو محترم هیئت علمی',
        promotionWindow,
        period: effectivePeriod,
      },
      state,
    );
    const ok = triggerHtmlPrint(html);
    if (!ok) {
      downloadHtmlDocument(html, `rotbeban-report-${persianDate(Date.now()).replace(/\//g, '-')}.html`);
      onNotify('فایل گزارش رسمی دانلود شد.');
    } else {
      onNotify('پنجره چاپ / ذخیره PDF گزارش باز شد.');
    }
  };

  const handleDownloadPromotionHtml = () => {
    const html = buildPromotionReportHtml(
      {
        universityName: universityName || 'دانشگاه حضرت معصومه (س)',
        universityLogoSrc: universityLogoSrc || '/university-logo.png',
        professorName: professorName || 'عضو محترم هیئت علمی',
        promotionWindow,
        period: effectivePeriod,
      },
      state,
    );
    downloadHtmlDocument(html, `rotbeban-report-${persianDate(Date.now()).replace(/\//g, '-')}.html`);
    onNotify('فایل گزارش رسمی قابل چاپ دانلود شد.');
  };

  const activeArticleMeta = getArticleMeta(article);

  const switchArticle = (next: FacultyArticle) => {
    setArticle(next);
    const meta = getArticleMeta(next);
    setSelectedTitle(meta.suggestions[0] ?? '');
    if (formError) setFormError('');
  };

  const openNewEntry = (defaultArticle?: FacultyArticle) => {
    const art = defaultArticle ?? (articleFilter === 'all' ? 'educational' : articleFilter);
    const meta = getArticleMeta(art);
    setEditing(null);
    setArticle(art);
    setSelectedTitle(meta.suggestions[0] ?? '');
    setCustomTitle('');
    setScoreText('');
    setDateStr(persianDate(Date.now()));
    setAcademicYear(currentJalaliYear());
    setStatus('recorded');
    setReferenceCode('');
    setNote('');
    setAttachment(undefined);
    setFormError('');
    setShowModal(true);
  };

  const openEditEntry = (entry: FacultyPointEntry) => {
    const meta = getArticleMeta(entry.article);
    const matchedPreset = meta.suggestions.includes(entry.category)
      ? entry.category
      : meta.suggestions.includes(entry.title)
        ? entry.title
        : '';

    setEditing(entry);
    setArticle(entry.article);
    if (matchedPreset) {
      setSelectedTitle(matchedPreset);
      setCustomTitle(entry.title !== matchedPreset ? entry.title : '');
    } else {
      setSelectedTitle(meta.suggestions[meta.suggestions.length - 1] ?? '');
      setCustomTitle(entry.title);
    }
    setScoreText(String(entry.score));
    setDateStr(persianDate(entry.dateMillis));
    setAcademicYear(normalizeDigits(entry.academicYear));
    setStatus(entry.status);
    setReferenceCode(entry.referenceCode ?? '');
    setNote(entry.note ?? '');
    setAttachment(entry.attachment);
    setFormError('');
    setShowModal(true);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const saved = await saveAttachmentFile(file, 'pts');
      setAttachment(saved);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ذخیره فایل مدرک ناموفق بود.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    const chosenCategory = selectedTitle.trim() || activeArticleMeta.shortLabel;
    const detail = customTitle.trim();
    const finalTitle = detail || chosenCategory;
    if (!finalTitle) {
      setFormError('عنوان فعالیت را انتخاب یا وارد کنید.');
      return;
    }
    const parsedScore = Number.parseFloat(normalizeDigits(scoreText).replace(',', '.'));
    if (!Number.isFinite(parsedScore) || parsedScore <= 0) {
      setFormError('مقدار امتیاز معتبر (بزرگ‌تر از صفر) وارد کنید.');
      return;
    }
    const millis = jalaliToMillis(dateStr) ?? Date.now();
    const yearFromDate = persianDate(millis).split('/')[0];
    const cleanYear = normalizeDigits(yearFromDate || academicYear.trim()) || currentJalaliYear();
    const prevAttachmentId = editing?.attachment?.id;
    if (prevAttachmentId && prevAttachmentId !== attachment?.id) {
      void deleteAttachmentFile(prevAttachmentId);
    }
    onChange((prev) =>
      upsertPointEntry(prev, {
        id: editing?.id,
        article,
        category: chosenCategory,
        title: finalTitle,
        score: Math.round(parsedScore * 100) / 100,
        dateMillis: millis,
        academicYear: cleanYear,
        status,
        referenceCode: referenceCode.trim() || undefined,
        note: note.trim() || undefined,
        attachment,
      }),
    );
    setShowModal(false);
    onNotify(editing ? 'فعالیت و امتیاز ویرایش شد.' : 'امتیاز جدید در رتبه‌بان ثبت شد.');
  };

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) {
      onNotify('موردی برای خروجی وجود ندارد.');
      return;
    }
    const header = [
      'ماده',
      'بخش',
      'دسته فعالیت',
      'عنوان',
      'امتیاز',
      'تاریخ',
      'دوره ترفیع',
      'وضعیت',
      'شماره نامه/گواهی',
      'توضیحات',
    ];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = filteredEntries.map((e) => {
      const meta = getArticleMeta(e.article);
      const bucket = promotionWindow
        ? PERIOD_LABEL[classifyPromotionPeriod(e.dateMillis, promotionWindow)]
        : 'همه دوره‌ها';
      return [
        meta.number,
        meta.shortLabel,
        e.category,
        e.title,
        String(e.score),
        persianDate(e.dateMillis),
        bucket,
        STATUS_LABEL[e.status],
        e.referenceCode ?? '',
        e.note ?? '',
      ]
        .map(escape)
        .join(',');
    });
    const csv = '\uFEFF' + [header.map(escape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rotbeban-points-${currentJalaliYear()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    onNotify('فایل گزارش امتیازات (CSV / اکسل) آماده شد.');
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-36 gap-3.5">
      {/* Total Summary Card */}
      <section className="rounded-[22px] bg-[var(--hb-hero-bg)] text-white p-4.5 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[12.5px] text-white/80">
              {promotionWindow
                ? effectivePeriod === 'current'
                  ? 'امتیاز سال ترفیع جاری'
                  : effectivePeriod === 'before'
                    ? 'امتیاز فعالیت‌های قبل از سال ترفیع'
                    : effectivePeriod === 'after'
                      ? 'امتیاز فعالیت‌های بعد از سال ترفیع'
                      : 'مجموع امتیاز کل دوره‌ها'
                : 'مجموع امتیاز چهار ماده'}
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
              <span className="text-[28px] font-extrabold leading-none">
                {toPersianDigits(summary.totalEarned)}
              </span>
              <span className="text-[13.5px] text-white/75">
                از {toPersianDigits(summary.totalTarget)} امتیاز هدف
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraftTargets({ ...state.targets });
              setShowTargetsModal(true);
            }}
            className="h-[36px] px-3 rounded-[11px] bg-white/15 hover:bg-white/25 text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>سقف امتیاز</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${totalPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11.5px] text-white/80 tabular-nums">
            <span>{toPersianDigits(summary.entryCount)} فعالیت</span>
            <span>{toPersianDigits(totalPct)}٪ تحقق هدف</span>
          </div>
        </div>
      </section>

      {/* Promotion Year Window Banner */}
      <button
        type="button"
        onClick={onOpenPromotionSettings}
        className="w-full text-right rounded-[16px] bg-[var(--hb-soft)] border border-[var(--hb-soft-border)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer hover:border-[var(--hb-soft-ring)] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarRange className="w-4.5 h-4.5 text-[var(--hb-primary)] shrink-0" />
          <div className="min-w-0">
            {promotionWindow ? (
              <>
                <p className="text-[12.5px] font-bold text-[#0F172A] tabular-nums truncate">
                  سال ترفیع: {promotionWindow.startLabel} تا {promotionWindow.endLabel}
                </p>
                <p className="text-[11px] text-[var(--hb-primary-text)] truncate mt-0.5">
                  فعالیت‌های خارج از این بازه به قبل یا بعد از دوره منتقل می‌شوند
                </p>
              </>
            ) : (
              <>
                <p className="text-[12.5px] font-bold text-[#0F172A]">
                  تاریخ سال ترفیع تنظیم نشده است
                </p>
                <p className="text-[11px] text-[var(--hb-primary-text)] mt-0.5">
                  برای محاسبه دقیق امتیازات سالانه، روز، ماه و سال ترفیع را انتخاب کنید
                </p>
              </>
            )}
          </div>
        </div>
        <span className="text-[12px] font-bold text-[var(--hb-primary-text)] shrink-0">
          {promotionWindow ? 'تغییر' : 'تنظیم'}
        </span>
      </button>

      {/* Period Filter Tabs (shown when promotionDate is configured) */}
      {promotionWindow && (
        <div className="grid grid-cols-4 gap-1 p-1 rounded-[14px] bg-slate-200/70">
          {(
            [
              ['current', 'جاری', summary.periodCounts.current],
              ['before', 'قبل', summary.periodCounts.before],
              ['after', 'بعد', summary.periodCounts.after],
              ['all', 'همه', state.entries.length],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriodFilter(key)}
              className={`min-h-[38px] rounded-[10px] text-[12px] font-bold cursor-pointer transition-all tabular-nums ${
                periodFilter === key
                  ? 'bg-white text-[var(--hb-primary-text)] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {label} ({toPersianDigits(count)})
            </button>
          ))}
        </div>
      )}

      {/* 4 Articles 2x2 Grid */}
      <section className="grid grid-cols-2 gap-2.5">
        {FACULTY_ARTICLES.map((art) => {
          const earned = summary.totals[art.id];
          const target = state.targets[art.id];
          const pct = target > 0 ? Math.min(100, Math.round((earned / target) * 100)) : 0;
          const isSelected = articleFilter === art.id;
          return (
            <button
              key={art.id}
              type="button"
              onClick={() => setArticleFilter((prev) => (prev === art.id ? 'all' : art.id))}
              className={`text-right rounded-[18px] p-3.5 flex flex-col gap-2 cursor-pointer transition-all border ${
                isSelected
                  ? 'bg-[var(--hb-soft-4)] border-[var(--hb-primary)] shadow-sm'
                  : 'bg-white border-slate-200/80 hover:border-[var(--hb-soft-ring)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-slate-500">{art.number}</span>
                <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                  {toPersianDigits(pct)}٪
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[14.5px] font-extrabold text-[#0F172A] leading-tight">
                  {art.shortLabel}
                </span>
                <span className="text-[12px] font-semibold text-slate-600 tabular-nums mt-0.5">
                  {toPersianDigits(earned)} از {toPersianDigits(target)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: art.barColor }}
                />
              </div>
            </button>
          );
        })}
      </section>

      {/* Smart Regulation Alerts */}
      <div
        className={`rounded-[16px] border px-3.5 py-2.5 flex items-start gap-2.5 ${
          regulationChecks.allMet
            ? 'bg-emerald-50/80 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
            : 'bg-amber-50/85 dark:bg-amber-500/12 border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-200'
        }`}
      >
        {regulationChecks.allMet ? (
          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4.5 h-4.5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1 text-[11.5px] leading-relaxed">
          {regulationChecks.allMet ? (
            <p className="font-bold">تمامی حداقل‌های آیین‌نامه در این دوره تکمیل شده است.</p>
          ) : (
            <>
              <p className="font-bold">یادآور حداقل‌های آیین‌نامه ترفیع{promotionWindow ? ' (سال جاری)' : ''}:</p>
              <p className="mt-0.5">{regulationChecks.warnings.join(' · ')}</p>
            </>
          )}
        </div>
      </div>

      {/* Search & Export */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4.5 h-4.5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجو..."
            className="w-full h-[42px] pr-10 pl-8 rounded-[13px] bg-white border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[var(--hb-primary)]"
          />
          {search && (
            <button
              type="button"
              aria-label="پاک کردن"
              onClick={() => setSearch('')}
              className="w-8 h-8 flex items-center justify-center absolute left-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handlePrintPromotionReport}
          className="h-[42px] px-2.5 rounded-[13px] bg-[var(--hb-primary)] text-white text-[12px] font-bold hover:bg-[var(--hb-primary-dark)] flex items-center gap-1 shrink-0 cursor-pointer"
          title="چاپ / خروجی PDF گزارش رسمی"
        >
          <Printer className="w-4 h-4" />
          <span>گزارش PDF</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPromotionHtml}
          aria-label="دانلود فایل گزارش"
          className="h-[42px] w-[42px] rounded-[13px] bg-white border border-slate-200 text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft-4)] flex items-center justify-center shrink-0 cursor-pointer"
          title="دانلود فایل HTML قابل چاپ"
        >
          <Download className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="h-[42px] px-2.5 rounded-[13px] bg-white border border-slate-200 text-[12px] font-semibold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft-4)] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>اکسل</span>
        </button>
      </div>

      {/* Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-[22px] bg-white border border-slate-200/80 py-9 px-6 flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-[15px] bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
            <Award className="w-6 h-6" />
          </div>
          <p className="text-[14.5px] font-bold text-[#0F172A] mt-1">
            {promotionWindow && effectivePeriod === 'current'
              ? 'در سال ترفیع جاری فعالیتی ثبت نشده است'
              : promotionWindow && effectivePeriod === 'before'
                ? 'فعالیتی قبل از سال ترفیع جاری وجود ندارد'
                : promotionWindow && effectivePeriod === 'after'
                  ? 'فعالیتی بعد از سال ترفیع جاری وجود ندارد'
                  : 'هنوز فعالیتی ثبت نشده است'}
          </p>
          <p className="text-[12.5px] text-slate-500 leading-relaxed max-w-[270px]">
            مقالات، تدریس، فعالیت‌های فرهنگی و سوابق اجرایی را همراه با امتیاز و مستندات ثبت کنید.
          </p>
          <button
            type="button"
            onClick={() => openNewEntry()}
            className="h-[42px] px-5 mt-2 rounded-[12px] bg-[var(--hb-primary)] text-white text-[13px] font-bold cursor-pointer"
          >
            ثبت اولین امتیاز
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredEntries.map((entry) => {
            const meta = getArticleMeta(entry.article);
            const bucket = promotionWindow
              ? classifyPromotionPeriod(entry.dateMillis, promotionWindow)
              : null;
            return (
              <div
                key={entry.id}
                className="rounded-[18px] bg-white border border-slate-200/80 p-3.5 flex flex-col gap-2 shadow-[0_1px_8px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500 tabular-nums">
                      <span className={`font-bold ${meta.accentText}`}>
                        {meta.number} · {meta.shortLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{persianDate(entry.dateMillis)}</span>
                      {bucket && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              bucket === 'current'
                                ? 'font-bold text-[var(--hb-primary-text)]'
                                : 'text-slate-500'
                            }
                          >
                            {PERIOD_LABEL[bucket]}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{STATUS_LABEL[entry.status]}</span>
                    </div>
                    <h4 className="text-[14.5px] font-bold text-[#0F172A] leading-snug mt-0.5 break-words">
                      {entry.title}
                    </h4>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    <span className="text-[17px] font-extrabold text-[var(--hb-primary-text)] tabular-nums leading-tight">
                      +{toPersianDigits(entry.score)}
                    </span>
                    <span className="text-[10.5px] text-slate-500">امتیاز</span>
                  </div>
                </div>

                {((entry.category && entry.category !== entry.title) ||
                  entry.referenceCode ||
                  entry.note) && (
                  <div className="flex flex-col gap-1 text-[12px] text-slate-600">
                    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 tabular-nums">
                      {entry.category && entry.category !== entry.title && (
                        <span>{entry.category}</span>
                      )}
                      {entry.referenceCode && (
                        <>
                          {entry.category && entry.category !== entry.title && (
                            <span aria-hidden="true">·</span>
                          )}
                          <span>شماره مستند: {toPersianDigits(entry.referenceCode)}</span>
                        </>
                      )}
                    </div>
                    {entry.note && <p className="leading-relaxed">{entry.note}</p>}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <div className="min-w-0">
                    {entry.attachment && (
                      <button
                        type="button"
                        onClick={() => void downloadAttachmentFile(entry.attachment!)}
                        className="h-[34px] px-2.5 rounded-[10px] bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer max-w-full"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{entry.attachment.name}</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      aria-label="ویرایش"
                      onClick={() => openEditEntry(entry)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="حذف"
                      onClick={() => setPendingDelete(entry)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Add Button */}
      <button
        type="button"
        onClick={() => openNewEntry()}
        className="fixed bottom-[84px] left-1/2 -translate-x-1/2 z-20 h-[46px] px-5 rounded-[16px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13.5px] font-bold shadow-[0_6px_20px_rgba(15,23,42,0.22)] flex items-center gap-2 cursor-pointer whitespace-nowrap active:scale-[0.98] transition-transform"
      >
        <Plus className="w-4.5 h-4.5" strokeWidth={2.5} />
        <span>ثبت فعالیت و امتیاز</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,*/*"
        className="hidden"
        onChange={handleFilePick}
      />

      {/* Modal: Add/Edit Entry */}
      <ModalDialog
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'ویرایش امتیاز' : 'ثبت فعالیت در رتبه‌بان'}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handleSave}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] cursor-pointer disabled:opacity-50"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5 pb-0.5">
          {formError && (
            <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] font-semibold text-rose-700 shrink-0">
              {formError}
            </p>
          )}

          {/* Article selector */}
          <div className="grid grid-cols-2 gap-1.5 shrink-0">
            {FACULTY_ARTICLES.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => switchArticle(art.id)}
                className={`h-[38px] rounded-[11px] text-[12.5px] font-bold cursor-pointer transition-colors ${
                  article === art.id
                    ? 'bg-[var(--hb-primary)] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {art.number}: {art.shortLabel}
              </button>
            ))}
          </div>

          {/* Subtle regulation note */}
          <div className="rounded-xl bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] px-3 py-2 flex items-start gap-2 text-[11.5px] text-[var(--hb-primary-text)] leading-relaxed shrink-0">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{activeArticleMeta.ruleNote}</span>
          </div>

          {/* Activity title dropdown */}
          <div className="flex flex-col gap-1 shrink-0">
            <label className="text-[12px] font-semibold text-slate-600">عنوان فعالیت</label>
            <div className="relative">
              <select
                value={selectedTitle}
                onChange={(e) => {
                  setSelectedTitle(e.target.value);
                  if (formError) setFormError('');
                }}
                className="w-full h-[44px] appearance-none pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold text-[#0F172A] truncate focus:outline-none focus:border-[var(--hb-primary)]"
              >
                {activeArticleMeta.suggestions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="عنوان دقیق یا نام اثر/مقاله (اختیاری)"
            className="w-full h-[44px] shrink-0 px-3 rounded-xl border border-slate-300 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <div className="grid grid-cols-2 gap-2 items-stretch shrink-0">
            <input
              type="text"
              inputMode="decimal"
              value={scoreText}
              onChange={(e) => {
                setScoreText(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="امتیاز (مثلاً ۴.۵)"
              className="w-full h-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-[13.5px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <DateField label="تاریخ" value={dateStr} onClick={() => setShowDatePicker(true)} />
          </div>

          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            {(['recorded', 'pending', 'approved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatus(st)}
                className={`h-[38px] rounded-[11px] text-[12px] font-bold cursor-pointer transition-colors ${
                  status === st ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {STATUS_LABEL[st]}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
            placeholder="شماره نامه یا گواهی (اختیاری)"
            className="w-full h-[42px] shrink-0 px-3 rounded-xl border border-slate-300 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] shrink-0 px-3 py-2 rounded-xl bg-[var(--hb-soft-4)] border border-dashed border-[var(--hb-soft-ring)] text-[12.5px] font-semibold text-[var(--hb-primary-text)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Paperclip className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {uploading
                ? 'در حال ذخیره...'
                : attachment
                  ? 'تغییر فایل مدرک / گواهی'
                  : 'پیوست تصویر یا PDF گواهی (اختیاری)'}
            </span>
          </button>

          {attachment && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 text-[12px] text-slate-700 shrink-0">
              <span className="truncate">
                {attachment.name} ({formatFileSize(attachment.size)})
              </span>
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="text-rose-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات تکمیلی (اختیاری)"
            className="w-full shrink-0 px-3 py-2.5 rounded-xl border border-slate-300 text-[13px] resize-none focus:outline-none focus:border-[var(--hb-primary)]"
          />
        </div>
      </ModalDialog>

      <JalaliDatePickerDialog
        open={showModal && showDatePicker}
        initial={dateStr}
        onDismiss={() => setShowDatePicker(false)}
        onConfirm={(d) => {
          setDateStr(d);
          setShowDatePicker(false);
        }}
      />

      {/* Modal: Edit Targets */}
      <ModalDialog
        open={showTargetsModal}
        onClose={() => setShowTargetsModal(false)}
        title="تنظیم سقف امتیاز هدف"
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowTargetsModal(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                onChange((prev) => ({
                  ...prev,
                  targets: {
                    cultural: Math.max(1, Number(draftTargets.cultural) || 40),
                    educational: Math.max(1, Number(draftTargets.educational) || 70),
                    research: Math.max(1, Number(draftTargets.research) || 70),
                    executive: Math.max(1, Number(draftTargets.executive) || 30),
                  },
                }));
                setShowTargetsModal(false);
                onNotify('سقف امتیاز چهار ماده ذخیره شد.');
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5">
          <p className="text-[12.5px] text-slate-500 leading-relaxed">
            سقف امتیاز مورد انتظار برای هر ماده را مطابق آیین‌نامه دانشگاه خود تنظیم کنید:
          </p>
          {FACULTY_ARTICLES.map((art) => (
            <label key={art.id} className="flex items-center justify-between gap-3">
              <span className="text-[13.5px] font-semibold text-[#0F172A]">
                {art.number}: {art.shortLabel}
              </span>
              <input
                type="number"
                min={1}
                max={500}
                value={draftTargets[art.id]}
                onChange={(e) =>
                  setDraftTargets((prev) => ({
                    ...prev,
                    [art.id]: Number(e.target.value) || 0,
                  }))
                }
                className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-center text-[14px] font-bold tabular-nums focus:outline-none focus:border-[var(--hb-primary)]"
              />
            </label>
          ))}
        </div>
      </ModalDialog>

      {/* Confirm delete */}
      <ModalDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="تأیید حذف"
        actions={
          <>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (!pendingDelete) return;
                if (pendingDelete.attachment?.id) {
                  void deleteAttachmentFile(pendingDelete.attachment.id);
                }
                onChange((prev) => deletePointEntry(prev, pendingDelete.id));
                setPendingDelete(null);
                onNotify('فعالیت حذف شد.');
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-[13.5px] text-slate-600 leading-relaxed">
          آیا از حذف «{pendingDelete?.title}» مطمئن هستید؟
        </p>
      </ModalDialog>
    </div>
  );
};
