import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import heroBannerBg from '../assets/images/hero_banner_bg_1797776690683.jpg';
import type {
  AppThemeId,
  DegreeLevel,
  ExecutiveSubType,
  FacultyArticle,
  FacultyArticleTargets,
  FacultyPointEntry,
  FacultyPointsState,
  PointEntryStatus,
  ResearchSubType,
  StoredFileMeta,
} from '../types';
import {
  type AutoTeachingSummary,
  classifyPromotionPeriod,
  computePointsSummary,
  DEGREE_LEVELS,
  deletePointEntry,
  EXECUTIVE_SUBTYPES,
  FACULTY_ARTICLES,
  formatShortJalali,
  getArticleMeta,
  getPromotionWindow,
  isCulturalInCurrentRank,
  PromotionPeriodBucket,
  RESEARCH_SUBTYPES,
  upsertPointEntry,
} from '../data/pointsStore';
import {
  deleteAttachmentFile,
  downloadAttachmentFile,
  formatFileSize,
  saveAttachmentFile,
} from '../utils/fileDb';
import { jalaliToMillis, normalizeDigits, persianDate, toPersianDigits } from '../utils/persian';
import { getThemeMeta } from '../utils/themes';
import { ModalDialog } from './CommonUI';
import { DateField, JalaliDatePickerDialog } from './JalaliDatePicker';
import {
  exportAttachmentsDossierPdf,
  exportPromotionFormPdf,
} from '../utils/pdfExport';

interface FacultyPointsScreenProps {
  theme?: AppThemeId;
  promotionDate?: string;
  professorName?: string;
  faculty?: string;
  department?: string;
  employmentType?: string;
  academicRank?: string;
  currentGrade?: string;
  lastPromotionDate?: string;
  requestedGrade?: string;
  universityName?: string;
  universityLogoSrc?: string;
  autoTeaching?: AutoTeachingSummary;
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

function mapResearchSuggestionToSubType(title: string): ResearchSubType {
  if (title.includes('نشریات')) return 'journal_isc';
  if (title.includes('مقالات در همایش')) return 'conf_full';
  if (title.includes('کتاب')) return 'book_author';
  if (title.includes('پایان‌نامه')) return 'thesis_supervision';
  if (title.includes('داوری')) return 'peer_review';
  if (title.includes('اختراع')) return 'patent';
  if (title.includes('طرح پژوهشی') || title.includes('قرارداد')) return 'scientific_report';
  return 'other';
}

function currentJalaliYear(): string {
  const parts = persianDate(Date.now()).split('/');
  return parts[0] ? normalizeDigits(parts[0]) : '1405';
}

export const FacultyPointsScreen: React.FC<FacultyPointsScreenProps> = ({
  theme = 'emerald',
  promotionDate,
  professorName,
  faculty,
  department,
  employmentType,
  academicRank,
  currentGrade,
  lastPromotionDate,
  requestedGrade,
  universityName,
  universityLogoSrc,
  autoTeaching,
  state,
  onChange,
  onOpenPromotionSettings,
  onNotify,
}) => {
  const heroFilter = getThemeMeta(theme).heroFilter;
  const promotionWindow = useMemo(() => getPromotionWindow(promotionDate), [promotionDate]);

  // Clean 2-tab workspace: Activities Entry | Reports
  const [activeTab, setActiveTab] = useState<'entries' | 'reports'>('entries');
  const [articleFilter, setArticleFilter] = useState<'all' | FacultyArticle>('all');
  const [periodFilter, setPeriodFilter] = useState<'all' | PromotionPeriodBucket>(
    promotionWindow ? 'current' : 'all',
  );

  useEffect(() => {
    setPeriodFilter(promotionWindow ? 'current' : 'all');
  }, [promotionWindow?.startDate]);

  // Add/Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<FacultyPointEntry | null>(null);
  const [article, setArticle] = useState<FacultyArticle>('research');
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
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [activeDateTarget, setActiveDateTarget] = useState<'entry' | 'order' | 'end' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Article-specific PDF fields (cleanly placed inside collapsible section)
  const [approver, setApprover] = useState('');
  const [collaborators, setCollaborators] = useState('');
  const [teachingLocation, setTeachingLocation] = useState('');
  const [degreeLevel, setDegreeLevel] = useState<DegreeLevel>('bachelor');
  const [creditsText, setCreditsText] = useState('');
  const [semesterHalf, setSemesterHalf] = useState<'first' | 'second'>('first');
  const [researchKind, setResearchKind] = useState<'research' | 'technology'>('research');
  const [researchSubType, setResearchSubType] = useState<ResearchSubType>('journal_isc');
  const [trackingCode, setTrackingCode] = useState('');
  const [executiveSubType, setExecutiveSubType] = useState<ExecutiveSubType>('conf_secretary');
  const [execLocation, setExecLocation] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [durationMonthsText, setDurationMonthsText] = useState('');

  // Reserved research scores & optional PDF targets modal
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [draftTargets, setDraftTargets] = useState<FacultyArticleTargets>(state.targets);
  const [draftRes2, setDraftRes2] = useState('');
  const [draftRes1, setDraftRes1] = useState('');
  const [draftRes0, setDraftRes0] = useState('');

  // Delete confirmation & PDF generation state
  const [pendingDelete, setPendingDelete] = useState<FacultyPointEntry | null>(null);
  const [pdfBusy, setPdfBusy] = useState<'form' | 'attachments' | null>(null);

  useEffect(() => {
    const onCloseModal = (ev: Event) => {
      if (activeDateTarget) {
        ev.preventDefault();
        setActiveDateTarget(null);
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
  }, [activeDateTarget, pendingDelete, showTargetsModal, showModal]);

  const effectivePeriod: 'all' | PromotionPeriodBucket = promotionWindow ? periodFilter : 'all';
  const extraEduScore = autoTeaching?.totalEffectiveCredits ?? 0;

  const summary = useMemo(
    () =>
      computePointsSummary(state, {
        promotionWindow,
        period: effectivePeriod,
        extraEducationalScore: extraEduScore,
        currentRank: academicRank,
      }),
    [state, promotionWindow, effectivePeriod, extraEduScore, academicRank],
  );

  const shortDeadline = promotionWindow ? formatShortJalali(promotionWindow.endDate) : '';
  const rankDisplayLabel = academicRank?.trim() || 'مرتبه فعلی';

  const filteredEntries = useMemo(() => {
    return state.entries.filter((e) => {
      if (articleFilter !== 'all' && e.article !== articleFilter) return false;
      if (e.article === 'cultural') {
        if (effectivePeriod === 'all') return true;
        return isCulturalInCurrentRank(e, academicRank);
      }
      if (promotionWindow && effectivePeriod !== 'all') {
        const bucket = classifyPromotionPeriod(e.dateMillis, promotionWindow);
        if (bucket !== effectivePeriod) return false;
      }
      return true;
    });
  }, [state.entries, articleFilter, promotionWindow, effectivePeriod, academicRank]);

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
          e.researchKind !== 'technology' &&
          ((e.researchSubType && e.researchSubType.startsWith('journal_')) ||
            e.category.includes('مقالات در نشریات') ||
            e.category.includes('مقاله') ||
            e.title.includes('مقاله')),
      )
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);
    // Cultural points accumulate per academic rank (10 pts/rank), NOT per year.
    const culturalSum = state.entries
      .filter((e) => e.article === 'cultural' && isCulturalInCurrentRank(e, academicRank))
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);
    const executiveSum = scopeEntries
      .filter((e) => e.article === 'executive')
      .reduce((acc, e) => acc + (Number.isFinite(e.score) ? e.score : 0), 0);

    const warnings: string[] = [];
    if (researchSum < 4) {
      warnings.push(`حداقل ۴ امتیاز پژوهشی سالانه (${toPersianDigits(Math.round(researchSum * 10) / 10)})`);
    }
    if (articleSum < 2) {
      warnings.push(`حداقل ۲ امتیاز مقاله علمی (${toPersianDigits(Math.round(articleSum * 10) / 10)})`);
    }
    if (executiveSum < 1.5) {
      warnings.push(`حداقل ۱/۵ امتیاز اجرایی سالانه (${toPersianDigits(Math.round(executiveSum * 10) / 10)})`);
    }
    if (culturalSum < 10) {
      const rankHint = academicRank?.trim() ? `مرتبه «${academicRank.trim()}»` : 'این مرتبه';
      warnings.push(
        `حداقل ۱۰ امتیاز فرهنگی ${rankHint} (${toPersianDigits(Math.round(culturalSum * 10) / 10)} از ۱۰)`,
      );
    }
    return { warnings, allMet: warnings.length === 0, culturalSum: Math.round(culturalSum * 100) / 100 };
  }, [state.entries, promotionWindow, academicRank]);

  const buildReportConfig = () => ({
    universityName: universityName || 'دانشگاه حضرت معصومه (س)',
    universityLogoSrc: universityLogoSrc || '/university-logo.png',
    professorName: professorName?.trim() || '',
    faculty,
    department,
    employmentType,
    academicRank,
    currentGrade,
    lastPromotionDate,
    requestedGrade,
    promotionWindow,
    period: effectivePeriod,
    autoTeaching,
  });

  const handleExportPromotionFormPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy('form');
    try {
      await exportPromotionFormPdf(buildReportConfig(), state);
      onNotify('فایل PDF فرم رسمی ترفیع (۵ صفحه A4) دانلود شد.');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `ایجاد PDF فرم ترفیع ناموفق بود: ${err.message}`
          : 'ایجاد PDF فرم ترفیع ناموفق بود.',
      );
    } finally {
      setPdfBusy(null);
    }
  };

  const handleExportAttachmentsPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy('attachments');
    try {
      const res = await exportAttachmentsDossierPdf(buildReportConfig(), state);
      if (res.attachmentCount === 0) {
        onNotify('هنوز فایل پیوستی برای این بازه آپلود نشده است.');
      } else if (res.skippedCount > 0) {
        onNotify(
          `فایل PDF پیوست‌ها (A4) با ${toPersianDigits(res.attachmentCount)} مدرک دانلود شد؛ ${toPersianDigits(res.skippedCount)} مورد به‌صورت برگه مشخصات درج شد.`,
        );
      } else {
        onNotify(
          `فایل PDF پیوست‌ها (A4) شامل ${toPersianDigits(res.attachmentCount)} مدرک مرتب‌شده بر اساس مواد چهارگانه دانلود شد.`,
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `ایجاد PDF پیوست‌ها ناموفق بود: ${err.message}`
          : 'ایجاد PDF پیوست‌ها ناموفق بود.',
      );
    } finally {
      setPdfBusy(null);
    }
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

  const activeArticleMeta = getArticleMeta(article);

  const switchArticle = (next: FacultyArticle) => {
    setArticle(next);
    const meta = getArticleMeta(next);
    setSelectedTitle(meta.suggestions[0] ?? '');
    if (formError) setFormError('');
  };

  const resetExtraFields = () => {
    setApprover('');
    setCollaborators(professorName ?? '');
    setTeachingLocation(universityName || 'دانشگاه حضرت معصومه (س)');
    setDegreeLevel('bachelor');
    setCreditsText('');
    setSemesterHalf('first');
    setResearchKind('research');
    setResearchSubType('journal_isc');
    setTrackingCode('');
    setExecutiveSubType('conf_secretary');
    setExecLocation(universityName || 'دانشگاه حضرت معصومه (س)');
    setOrderNumber('');
    setOrderDate('');
    setEndDate('');
    setDurationMonthsText('');
  };

  const openNewEntry = (defaultArticle?: FacultyArticle) => {
    const art = defaultArticle ?? (articleFilter === 'all' ? 'research' : articleFilter);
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
    resetExtraFields();
    setShowMoreFields(false);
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

    setApprover(entry.approver ?? '');
    setCollaborators(entry.collaborators ?? '');
    setTeachingLocation(entry.teachingLocation ?? '');
    setDegreeLevel(entry.degreeLevel ?? 'bachelor');
    setCreditsText(entry.credits !== undefined ? String(entry.credits) : '');
    setSemesterHalf(entry.semesterHalf ?? 'first');
    setResearchKind(entry.researchKind ?? 'research');
    setResearchSubType(entry.researchSubType ?? 'journal_isc');
    setTrackingCode(entry.trackingCode ?? '');
    setExecutiveSubType(entry.executiveSubType ?? 'conf_secretary');
    setExecLocation(entry.location ?? '');
    setOrderNumber(entry.orderNumber ?? '');
    setOrderDate(entry.orderDate ?? '');
    setEndDate(entry.endDate ?? '');
    setDurationMonthsText(
      entry.durationMonths !== undefined ? String(entry.durationMonths) : '',
    );

    const hasExtra = Boolean(
      entry.referenceCode ||
        entry.note ||
        entry.attachment ||
        entry.approver ||
        entry.collaborators ||
        entry.trackingCode ||
        entry.orderNumber ||
        entry.orderDate ||
        entry.endDate ||
        entry.credits !== undefined ||
        entry.durationMonths !== undefined,
    );
    setShowMoreFields(hasExtra);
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
    const parsedCredits = Number.parseFloat(normalizeDigits(creditsText).replace(',', '.'));
    const parsedDuration = Number.parseFloat(normalizeDigits(durationMonthsText).replace(',', '.'));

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
        academicRank: editing
          ? editing.academicRank
          : article === 'cultural'
            ? academicRank?.trim() || undefined
            : undefined,
        approver:
          article === 'cultural' || (article === 'research' && researchKind === 'technology')
            ? approver.trim() || undefined
            : undefined,
        collaborators:
          article === 'cultural' || article === 'executive'
            ? collaborators.trim() || undefined
            : undefined,
        teachingLocation:
          article === 'educational' ? teachingLocation.trim() || undefined : undefined,
        degreeLevel: article === 'educational' ? degreeLevel : undefined,
        credits:
          article === 'educational' && Number.isFinite(parsedCredits) && parsedCredits > 0
            ? Math.round(parsedCredits * 10) / 10
            : undefined,
        semesterHalf: article === 'educational' ? semesterHalf : undefined,
        researchKind: article === 'research' ? researchKind : undefined,
        researchSubType:
          article === 'research' && researchKind === 'research' ? researchSubType : undefined,
        trackingCode:
          article === 'research' && researchKind === 'research'
            ? trackingCode.trim() || undefined
            : undefined,
        executiveSubType: article === 'executive' ? executiveSubType : undefined,
        location: article === 'executive' ? execLocation.trim() || undefined : undefined,
        orderNumber: article === 'executive' ? orderNumber.trim() || undefined : undefined,
        orderDate: article === 'executive' ? orderDate.trim() || undefined : undefined,
        endDate: article === 'executive' ? endDate.trim() || undefined : undefined,
        durationMonths:
          article === 'executive' && Number.isFinite(parsedDuration) && parsedDuration > 0
            ? Math.round(parsedDuration * 10) / 10
            : undefined,
      }),
    );
    setShowModal(false);
    onNotify(editing ? 'فعالیت و امتیاز ویرایش شد.' : 'فعالیت جدید ثبت شد.');
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-3.5 pb-24 gap-3.5">
      {/* Hero Banner — clean & minimal mirroring Hozorban */}
      <div className="relative overflow-hidden rounded-[24px] px-4 py-5 min-h-[112px] bg-[#065347] text-white shadow-[0_12px_28px_rgba(6,95,82,0.24)] flex flex-col justify-center">
        <img
          src={heroBannerBg}
          alt=""
          aria-hidden="true"
          style={heroFilter !== 'none' ? { filter: heroFilter } : undefined}
          className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none transition-[filter] duration-300"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#043D34]/70 via-[#065347]/25 to-transparent pointer-events-none"
        />

        <div className="relative z-10 flex flex-col items-end gap-2 w-full">
          <div dir="rtl" className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-200 shrink-0" strokeWidth={2} />
            <h2 className="text-[20px] font-extrabold text-white leading-snug drop-shadow-xs">
              رتبه‌بان هیئت علمی
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenPromotionSettings}
            dir="rtl"
            className="text-[12.5px] font-semibold text-white/95 hover:text-white flex items-center gap-1.5 cursor-pointer tabular-nums"
          >
            <CalendarDays className="w-4 h-4 text-emerald-100 shrink-0" strokeWidth={1.9} />
            <span>
              {shortDeadline ? `موعد ترفیع: ${shortDeadline}` : 'تنظیم موعد ترفیع'}
            </span>
          </button>
        </div>
      </div>

      {/* Simple 2-tab switcher: Activities Entry | Reports */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[16px] bg-slate-200/75 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setActiveTab('entries')}
          className={`h-[42px] rounded-[12px] text-[13.5px] flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            activeTab === 'entries'
              ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] font-extrabold shadow-sm'
              : 'text-slate-600 dark:text-slate-400 font-semibold hover:text-[#0F172A]'
          }`}
        >
          <ClipboardList className="w-4 h-4" strokeWidth={activeTab === 'entries' ? 2.4 : 2} />
          <span>ورود فعالیت‌ها</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`h-[42px] rounded-[12px] text-[13.5px] flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            activeTab === 'reports'
              ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] font-extrabold shadow-sm'
              : 'text-slate-600 dark:text-slate-400 font-semibold hover:text-[#0F172A]'
          }`}
        >
          <BarChart2 className="w-4 h-4" strokeWidth={activeTab === 'reports' ? 2.4 : 2} />
          <span>گزارش‌گیری</span>
        </button>
      </div>

      {/* TAB 1: ACTIVITIES ENTRY */}
      {activeTab === 'entries' && (
        <div className="flex flex-col gap-3">
          {/* Clean 5-column article filter row (shows all articles including اجرایی without clipping) */}
          <div className="grid grid-cols-5 gap-1">
            <button
              type="button"
              onClick={() => setArticleFilter('all')}
              className={`h-[38px] px-1 rounded-[12px] text-[10.5px] font-bold flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors tabular-nums ${
                articleFilter === 'all'
                  ? 'bg-[var(--hb-primary)] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              <span className="truncate max-w-full">همه</span>
              <span className="text-[9.5px] opacity-85">{toPersianDigits(summary.entryCount)}</span>
            </button>
            {FACULTY_ARTICLES.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => setArticleFilter(art.id)}
                className={`h-[38px] px-1 rounded-[12px] text-[10.5px] font-bold flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors tabular-nums ${
                  articleFilter === art.id
                    ? 'bg-[var(--hb-primary)] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                <span className="truncate max-w-full">{art.shortLabel}</span>
                <span className="text-[9.5px] opacity-85">{toPersianDigits(summary.counts[art.id])}</span>
              </button>
            ))}
          </div>

          {/* Activities list */}
          {filteredEntries.length === 0 ? (
            <div className="rounded-[22px] bg-white border border-slate-200/80 py-10 px-6 flex flex-col items-center text-center gap-2">
              <div className="w-12 h-12 rounded-[15px] bg-[var(--hb-soft)] text-[var(--hb-primary-text)] flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <p className="text-[14.5px] font-bold text-[#0F172A] mt-1">
                هنوز فعالیتی ثبت نشده است
              </p>
              <p className="text-[12.5px] text-slate-500 leading-relaxed max-w-[260px]">
                برای ثبت فعالیت‌های فرهنگی، آموزشی، پژوهشی یا اجرایی دکمه زیر را لمس کنید.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredEntries.map((entry) => {
                const meta = getArticleMeta(entry.article);
                return (
                  <div
                    key={entry.id}
                    className="rounded-[18px] bg-white border border-slate-200/80 px-3.5 py-3 flex flex-col gap-2 shadow-[0_1px_8px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-x-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span className={`font-bold ${meta.accentText}`}>{meta.shortLabel}</span>
                          {entry.article === 'cultural' && (entry.academicRank || academicRank?.trim()) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-sky-300 font-semibold">
                                مرتبه {entry.academicRank || academicRank?.trim()}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatShortJalali(persianDate(entry.dateMillis))}</span>
                        </div>
                        <h4 className="text-[14px] font-bold text-[#0F172A] leading-snug mt-0.5 break-words">
                          {entry.title}
                        </h4>
                      </div>

                      <div className="flex flex-col items-end shrink-0 tabular-nums">
                        <span className="text-[16.5px] font-extrabold text-[var(--hb-primary-text)] leading-tight">
                          +{toPersianDigits(entry.score)}
                        </span>
                        <span className="text-[10px] text-slate-400">امتیاز</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5">
                      <div className="min-w-0 flex items-center gap-1.5">
                        {entry.attachment ? (
                          <button
                            type="button"
                            onClick={() => void downloadAttachmentFile(entry.attachment!)}
                            className="h-[30px] px-2.5 rounded-lg bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer max-w-[190px]"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{entry.attachment.name}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {STATUS_LABEL[entry.status]}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          aria-label="ویرایش"
                          onClick={() => openEditEntry(entry)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="حذف"
                          onClick={() => setPendingDelete(entry)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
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
        </div>
      )}

      {/* TAB 2: REPORTS */}
      {activeTab === 'reports' && (
        <div className="flex flex-col gap-3">
          {/* Period filter (only when promotion date is set) */}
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
                  className={`min-h-[36px] rounded-[10px] text-[11.5px] font-bold cursor-pointer transition-all tabular-nums ${
                    periodFilter === key
                      ? 'bg-white text-[var(--hb-primary-text)] shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {label} ({toPersianDigits(count)})
                </button>
              ))}
            </div>
          )}

          {/* Clean overall summary cards (no progress bars / no target clutter) */}
          <section className="rounded-[20px] bg-white border border-slate-200/80 p-3.5 flex flex-col gap-3 shadow-[0_1px_10px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[14.5px] font-extrabold text-[#0F172A]">گزارش کلی چهار ماده</h3>
              <button
                type="button"
                onClick={() => {
                  setDraftTargets({ ...state.targets });
                  setDraftRes2(
                    state.reservedResearch2YearsAgo !== undefined
                      ? String(state.reservedResearch2YearsAgo)
                      : '',
                  );
                  setDraftRes1(
                    state.reservedResearch1YearAgo !== undefined
                      ? String(state.reservedResearch1YearAgo)
                      : '',
                  );
                  setDraftRes0(
                    state.reservedResearchCurrentYear !== undefined
                      ? String(state.reservedResearchCurrentYear)
                      : '',
                  );
                  setShowTargetsModal(true);
                }}
                className="text-[12px] font-bold text-[var(--hb-primary-text)] flex items-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ذخیره پژوهشی</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {FACULTY_ARTICLES.map((art) => (
                <div
                  key={art.id}
                  className="rounded-[15px] bg-[#F8FAFC] border border-slate-200/70 px-3 py-2.5 flex items-center justify-between"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] text-slate-500">{art.number}</span>
                    <span className="text-[13.5px] font-extrabold text-[#0F172A]">
                      {art.shortLabel}
                    </span>
                    {art.id === 'cultural' && (
                      <span className="text-[10px] text-sky-700 dark:text-sky-300 font-semibold truncate">
                        کل {rankDisplayLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col items-end tabular-nums shrink-0">
                    <span className="text-[17px] font-extrabold text-[var(--hb-primary-text)] leading-tight">
                      {toPersianDigits(summary.totals[art.id])}
                      {art.id === 'cultural' && (
                        <span className="text-[11px] font-bold text-slate-400 mr-0.5">/۱۰</span>
                      )}
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {toPersianDigits(summary.counts[art.id])} مورد
                      {art.id === 'educational' && extraEduScore > 0 ? ' + تدریس' : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-[14px] bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] px-3.5 py-2.5 flex items-center justify-between tabular-nums">
              <div className="flex flex-col">
                <span className="text-[13px] font-bold text-[#0F172A]">جمع امتیاز ثبت‌شده</span>
                {extraEduScore > 0 && (
                  <span className="text-[11px] text-slate-500">
                    شامل {toPersianDigits(extraEduScore)} واحد تدریس استخراج‌شده از حضوربان
                  </span>
                )}
              </div>
              <span className="text-[19px] font-extrabold text-[var(--hb-primary-text)]">
                {toPersianDigits(summary.totalEarned)}
              </span>
            </div>
          </section>

          {/* Subtle regulation status line */}
          <div
            className={`rounded-[14px] border px-3 py-2.5 flex items-start gap-2 text-[11.5px] leading-relaxed ${
              regulationChecks.allMet
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-amber-50/80 border-amber-200 text-amber-950'
            }`}
          >
            {regulationChecks.allMet ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <p className="min-w-0 flex-1">
              {regulationChecks.allMet
                ? 'حداقل‌های آیین‌نامه در این دوره تکمیل است.'
                : `موارد باقیمانده: ${regulationChecks.warnings.join(' · ')}`}
            </p>
          </div>

          {/* Primary export actions */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => void handleExportPromotionFormPdf()}
              className="w-full h-[50px] rounded-[16px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors disabled:opacity-70"
            >
              {pdfBusy === 'form' ? (
                <Loader2 className="w-4.5 h-4.5 animate-spin" />
              ) : (
                <Printer className="w-4.5 h-4.5" />
              )}
              <span>
                {pdfBusy === 'form'
                  ? 'در حال ساخت PDF فرم ترفیع...'
                  : 'چاپ / خروجی PDF فرم رسمی ترفیع'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => void handleExportAttachmentsPdf()}
                className="h-[44px] rounded-[14px] bg-white border border-slate-200 text-[12px] font-bold text-[#0F172A] hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 px-2"
              >
                {pdfBusy === 'attachments' ? (
                  <Loader2 className="w-4 h-4 text-[var(--hb-primary)] animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
                )}
                <span className="truncate">
                  {pdfBusy === 'attachments' ? 'در حال ادغام...' : 'دانلود نسخه چاپی (PDF)'}
                </span>
              </button>

              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={handleExportCsv}
                className="h-[44px] rounded-[14px] bg-white border border-slate-200 text-[12px] font-bold text-[#0F172A] hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 px-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
                <span className="truncate">خروجی اکسل (CSV)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Add Button (shown only on Entries tab) */}
      {activeTab === 'entries' && (
        <button
          type="button"
          onClick={() => openNewEntry()}
          className="fixed bottom-[24px] left-1/2 -translate-x-1/2 z-20 h-[48px] px-6 rounded-[18px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[14px] font-extrabold shadow-[0_8px_24px_rgba(15,23,42,0.22)] flex items-center gap-2 cursor-pointer whitespace-nowrap active:scale-[0.98] transition-transform"
        >
          <Plus className="w-5 h-5" strokeWidth={2.5} />
          <span>ثبت فعالیت</span>
        </button>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,*/*"
        className="hidden"
        onChange={handleFilePick}
      />

      {/* CLEAN, SPACIOUS ADD/EDIT MODAL */}
      <ModalDialog
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'ویرایش فعالیت' : 'ثبت فعالیت جدید'}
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
              className="px-5 py-2 rounded-xl bg-[var(--hb-primary)] text-white text-[14px] font-bold hover:bg-[var(--hb-primary-dark)] cursor-pointer disabled:opacity-50"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {formError && (
            <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] font-semibold text-rose-700">
              {formError}
            </p>
          )}

          {/* Clean single-row 4-article segmented control */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-[13px] bg-slate-100">
            {FACULTY_ARTICLES.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => switchArticle(art.id)}
                className={`h-[36px] rounded-[9px] text-[12px] font-bold cursor-pointer transition-all ${
                  article === art.id
                    ? 'bg-[var(--hb-primary)] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {art.shortLabel}
              </button>
            ))}
          </div>

          {/* Dropdown: Activity Type */}
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-bold text-slate-600 px-0.5">نوع فعالیت</label>
            <div className="relative">
              <select
                value={selectedTitle}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedTitle(next);
                  if (article === 'research') {
                    setResearchSubType(mapResearchSuggestionToSubType(next));
                  }
                  if (formError) setFormError('');
                }}
                className="w-full h-[46px] appearance-none pl-9 pr-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[13px] font-semibold text-[#0F172A] truncate focus:outline-none focus:border-[var(--hb-primary)] focus:bg-white"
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

          {/* Optional exact title */}
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="عنوان دقیق یا نام اثر / مقاله (اختیاری)"
            className="w-full h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[13px] focus:outline-none focus:border-[var(--hb-primary)] focus:bg-white"
          />

          {/* Score + Date side by side */}
          <div className="grid grid-cols-2 gap-2.5 items-stretch">
            <input
              type="text"
              inputMode="decimal"
              value={scoreText}
              onChange={(e) => {
                setScoreText(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="امتیاز (مثلاً ۴)"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[13.5px] font-bold tabular-nums focus:outline-none focus:border-[var(--hb-primary)] focus:bg-white"
            />
            <DateField label="تاریخ" value={dateStr} onClick={() => setActiveDateTarget('entry')} />
          </div>

          {/* Collapsible Optional Extra Fields (PDF details, attachment, status, note) */}
          <button
            type="button"
            onClick={() => setShowMoreFields((v) => !v)}
            className="w-full h-[42px] px-3.5 rounded-xl border border-dashed border-slate-300 text-[12.5px] font-bold text-slate-600 hover:text-[var(--hb-primary-text)] hover:border-[var(--hb-primary)] flex items-center justify-between cursor-pointer transition-colors"
          >
            <span>جزئیات تکمیلی فرم ترفیع و پیوست مدرک</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showMoreFields ? 'rotate-180' : ''}`}
            />
          </button>

          {showMoreFields && (
            <div className="flex flex-col gap-2.5 pt-1">
              {article === 'cultural' && (
                <>
                  <input
                    type="text"
                    value={approver}
                    onChange={(e) => setApprover(e.target.value)}
                    placeholder="مرجع تأیید کننده"
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                  />
                  <input
                    type="text"
                    value={collaborators}
                    onChange={(e) => setCollaborators(e.target.value)}
                    placeholder="نام متقاضی و همکاران به ترتیب اولویت"
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                  />
                </>
              )}

              {article === 'educational' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['first', 'second'] as const).map((half) => (
                      <button
                        key={half}
                        type="button"
                        onClick={() => setSemesterHalf(half)}
                        className={`h-[36px] rounded-xl text-[12px] font-bold cursor-pointer ${
                          semesterHalf === half
                            ? 'bg-[var(--hb-primary)] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {half === 'first' ? 'نیمسال اول' : 'نیمسال دوم'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {DEGREE_LEVELS.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setDegreeLevel(lvl.id)}
                        className={`h-[34px] rounded-lg text-[11px] font-bold cursor-pointer ${
                          degreeLevel === lvl.id
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {lvl.shortLabel}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={creditsText}
                      onChange={(e) => setCreditsText(e.target.value)}
                      placeholder="تعداد واحد"
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                    <input
                      type="text"
                      value={teachingLocation}
                      onChange={(e) => setTeachingLocation(e.target.value)}
                      placeholder="محل تدریس"
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                </>
              )}

              {article === 'research' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['research', 'پژوهشی'],
                        ['technology', 'فناوری'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setResearchKind(k)}
                        className={`h-[36px] rounded-xl text-[12px] font-bold cursor-pointer ${
                          researchKind === k
                            ? 'bg-[var(--hb-primary)] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  {researchKind === 'research' ? (
                    <>
                      <div className="relative">
                        <select
                          value={researchSubType}
                          onChange={(e) => setResearchSubType(e.target.value as ResearchSubType)}
                          className="w-full h-[42px] appearance-none pl-9 pr-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[var(--hb-primary)]"
                        >
                          <optgroup label="کتاب">
                            {RESEARCH_SUBTYPES.filter((s) => s.group === 'book').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="مجله">
                            {RESEARCH_SUBTYPES.filter((s) => s.group === 'journal').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="کنفرانس">
                            {RESEARCH_SUBTYPES.filter((s) => s.group === 'conf').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="سایر موارد">
                            {RESEARCH_SUBTYPES.filter((s) => s.group === 'other').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                      <input
                        type="text"
                        value={trackingCode}
                        onChange={(e) => setTrackingCode(e.target.value)}
                        placeholder="کدرهگیری سامانه پژوهش"
                        className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                      />
                    </>
                  ) : (
                    <input
                      type="text"
                      value={approver}
                      onChange={(e) => setApprover(e.target.value)}
                      placeholder="مرجع تایید کننده"
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  )}
                </>
              )}

              {article === 'executive' && (
                <>
                  <div className="relative">
                    <select
                      value={executiveSubType}
                      onChange={(e) => setExecutiveSubType(e.target.value as ExecutiveSubType)}
                      className="w-full h-[42px] appearance-none pl-9 pr-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[var(--hb-primary)]"
                    >
                      {EXECUTIVE_SUBTYPES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <input
                    type="text"
                    value={collaborators}
                    onChange={(e) => setCollaborators(e.target.value)}
                    placeholder="نام متقاضی و همکاران"
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                  />
                  <input
                    type="text"
                    value={execLocation}
                    onChange={(e) => setExecLocation(e.target.value)}
                    placeholder="محل انجام فعالیت"
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="شماره حکم"
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={durationMonthsText}
                      onChange={(e) => setDurationMonthsText(e.target.value)}
                      placeholder="مدت (ماه)"
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <DateField
                      label="تاریخ حکم"
                      value={orderDate || 'انتخاب'}
                      onClick={() => setActiveDateTarget('order')}
                    />
                    <DateField
                      label="تاریخ اتمام"
                      value={endDate || 'انتخاب'}
                      onClick={() => setActiveDateTarget('end')}
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {(['recorded', 'pending', 'approved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`h-[34px] rounded-lg text-[11.5px] font-bold cursor-pointer ${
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
                placeholder="شماره نامه یا گواهی"
                className="w-full h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--hb-soft-4)] border border-dashed border-[var(--hb-soft-ring)] text-[12px] font-semibold text-[var(--hb-primary-text)] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Paperclip className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {uploading
                    ? 'در حال ذخیره...'
                    : attachment
                      ? 'تغییر فایل مدرک'
                      : 'پیوست فایل گواهی'}
                </span>
              </button>

              {attachment && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 text-[12px] text-slate-700">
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
                placeholder="شرح یا توضیحات"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[12.5px] resize-none focus:outline-none focus:border-[var(--hb-primary)]"
              />
            </div>
          )}
        </div>
      </ModalDialog>

      <JalaliDatePickerDialog
        open={showModal && activeDateTarget !== null}
        initial={
          activeDateTarget === 'order'
            ? orderDate || dateStr
            : activeDateTarget === 'end'
              ? endDate || dateStr
              : dateStr
        }
        onDismiss={() => setActiveDateTarget(null)}
        onConfirm={(d) => {
          if (activeDateTarget === 'order') setOrderDate(d);
          else if (activeDateTarget === 'end') setEndDate(d);
          else setDateStr(d);
          setActiveDateTarget(null);
        }}
      />

      {/* Modal: Reserved Research Scores (Page 5 of Promotion PDF) */}
      <ModalDialog
        open={showTargetsModal}
        onClose={() => setShowTargetsModal(false)}
        title="ذخیره امتیاز پژوهشی"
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
                const parseOpt = (raw: string): number | undefined => {
                  const n = Number.parseFloat(normalizeDigits(raw).replace(',', '.'));
                  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
                };
                onChange((prev) => ({
                  ...prev,
                  targets: {
                    cultural: Math.max(1, Number(draftTargets.cultural) || 40),
                    educational: Math.max(1, Number(draftTargets.educational) || 70),
                    research: Math.max(1, Number(draftTargets.research) || 70),
                    executive: Math.max(1, Number(draftTargets.executive) || 30),
                  },
                  reservedResearch2YearsAgo: parseOpt(draftRes2),
                  reservedResearch1YearAgo: parseOpt(draftRes1),
                  reservedResearchCurrentYear: parseOpt(draftRes0),
                }));
                setShowTargetsModal(false);
                onNotify('ذخیره امتیاز پژوهشی ثبت شد.');
              }}
              className="px-4 py-2 rounded-xl bg-[var(--hb-primary)] text-white text-[14px] font-bold cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-[12.5px] text-slate-500 leading-relaxed">
            این مقادیر در جدول جمع‌بندی صفحه ۵ فرم رسمی ترفیع درج می‌شوند:
          </p>
          {(
            [
              ['ذخیره ۲ سال قبل', draftRes2, setDraftRes2],
              ['ذخیره ۱ سال قبل', draftRes1, setDraftRes1],
              ['ذخیره سال جاری', draftRes0, setDraftRes0],
            ] as const
          ).map(([label, val, setter]) => (
            <label key={label} className="flex items-center justify-between gap-3">
              <span className="text-[13.5px] font-semibold text-[#0F172A]">{label}</span>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) => setter(e.target.value)}
                placeholder="۰"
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
