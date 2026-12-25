import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Award,
  BarChart2,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Heart,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import heroBannerBg from '../assets/images/hero_banner_bg_1797776690683.jpg';
import { HeroBannerActions } from './HeroBannerActions';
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
import {
  type ExportActionMode,
  saveBinaryWithMode,
  utf8ToBytes,
} from '../utils/fileSave';

interface PendingExportFile {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  description: string;
  dialogTitle: string;
  successNote: string;
}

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
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenAbout?: () => void;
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
  onBack,
  onOpenSettings,
  onOpenAbout,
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

  // Delete confirmation, PDF generation & save-location prompt state
  const [pendingDelete, setPendingDelete] = useState<FacultyPointEntry | null>(null);
  const [pdfBusy, setPdfBusy] = useState<'form' | 'attachments' | null>(null);
  const [pendingExport, setPendingExport] = useState<PendingExportFile | null>(null);
  const [exportSaving, setExportSaving] = useState(false);

  useEffect(() => {
    const onCloseModal = (ev: Event) => {
      if (activeDateTarget) {
        ev.preventDefault();
        setActiveDateTarget(null);
      } else if (pendingExport) {
        ev.preventDefault();
        if (!exportSaving) setPendingExport(null);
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
  }, [activeDateTarget, pendingExport, exportSaving, pendingDelete, showTargetsModal, showModal]);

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

    const round1 = (n: number) => Math.round(n * 10) / 10;
    const rankHint = academicRank?.trim() ? `مرتبه «${academicRank.trim()}»` : 'این مرتبه';

    const remainingItems: Array<{
      key: string;
      label: string;
      remaining: number;
      current: number;
      required: number;
    }> = [];

    if (researchSum < 4) {
      remainingItems.push({
        key: 'research',
        label: 'پژوهشی سالانه',
        remaining: round1(4 - researchSum),
        current: round1(researchSum),
        required: 4,
      });
    }
    if (articleSum < 2) {
      remainingItems.push({
        key: 'article',
        label: 'مقاله علمی',
        remaining: round1(2 - articleSum),
        current: round1(articleSum),
        required: 2,
      });
    }
    if (executiveSum < 1.5) {
      remainingItems.push({
        key: 'executive',
        label: 'اجرایی سالانه',
        remaining: round1(1.5 - executiveSum),
        current: round1(executiveSum),
        required: 1.5,
      });
    }
    if (culturalSum < 10) {
      remainingItems.push({
        key: 'cultural',
        label: `فرهنگی (${rankHint})`,
        remaining: round1(10 - culturalSum),
        current: round1(culturalSum),
        required: 10,
      });
    }

    return {
      remainingItems,
      allMet: remainingItems.length === 0,
      researchSum: Math.round(researchSum * 100) / 100,
      articleSum: Math.round(articleSum * 100) / 100,
      executiveSum: Math.round(executiveSum * 100) / 100,
      culturalSum: Math.round(culturalSum * 100) / 100,
    };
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

  const executePendingExport = async (mode: ExportActionMode) => {
    if (!pendingExport || exportSaving) return;
    setExportSaving(true);
    try {
      const res = await saveBinaryWithMode({
        mode,
        filename: pendingExport.filename,
        bytes: pendingExport.bytes,
        mimeType: pendingExport.mimeType,
        extension: pendingExport.extension,
        description: pendingExport.description,
        dialogTitle: pendingExport.dialogTitle,
        pickerId: 'estadyar-rotbeban-export',
        startIn: 'documents',
        trackAsBackup: false,
      });
      if (res.status === 'saved') {
        const where = res.locationLabel ? ` در «${res.locationLabel}»` : '';
        onNotify(`${pendingExport.successNote}${where} ذخیره شد.`);
        setPendingExport(null);
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `ذخیره فایل ناموفق بود: ${err.message}`
          : 'ذخیره فایل ناموفق بود.',
      );
    } finally {
      setExportSaving(false);
    }
  };

  const handleExportPromotionFormPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy('form');
    try {
      const { filename, bytes } = await exportPromotionFormPdf(buildReportConfig(), state, {
        download: false,
      });
      setPendingExport({
        filename,
        bytes,
        mimeType: 'application/pdf',
        extension: 'pdf',
        description: 'فرم رسمی ترفیع (PDF)',
        dialogTitle: 'ذخیره فرم رسمی ترفیع',
        successNote: 'فایل PDF فرم رسمی ترفیع (۵ صفحه A4)',
      });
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
      const res = await exportAttachmentsDossierPdf(buildReportConfig(), state, {
        download: false,
      });
      if (res.attachmentCount === 0 || !res.bytes) {
        onNotify('هنوز فایل پیوستی برای این بازه آپلود نشده است.');
      } else {
        setPendingExport({
          filename: res.filename,
          bytes: res.bytes,
          mimeType: 'application/pdf',
          extension: 'pdf',
          description: 'پیوست‌های فرم ترفیع (PDF)',
          dialogTitle: 'ذخیره فایل PDF پیوست‌ها',
          successNote:
            res.skippedCount > 0
              ? `فایل PDF پیوست‌ها (${toPersianDigits(res.attachmentCount)} مدرک، ${toPersianDigits(res.skippedCount)} برگه مشخصات)`
              : `فایل PDF پیوست‌ها (${toPersianDigits(res.attachmentCount)} مدرک)`,
        });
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
    setPendingExport({
      filename: `rotbeban-points-${currentJalaliYear()}.csv`,
      bytes: utf8ToBytes(csv),
      mimeType: 'text/csv;charset=utf-8',
      extension: 'csv',
      description: 'گزارش اکسل امتیازات (CSV)',
      dialogTitle: 'ذخیره فایل اکسل امتیازات',
      successNote: 'فایل گزارش امتیازات (CSV)',
    });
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
    <div className="flex flex-col flex-1 px-3.5 pt-2.5 pb-24 gap-3.5">
      {/* Hero Banner with embedded frameless logo, title & top-left controls */}
      <div className="relative">
        <HeroBannerActions
          onBack={onBack}
          onOpenSettings={onOpenSettings}
          onOpenAbout={onOpenAbout}
        />

        <div className="relative overflow-hidden rounded-[22px] px-4 py-4 min-h-[112px] bg-[#065347] text-white shadow-[0_12px_26px_rgba(6,95,82,0.24)] flex flex-col justify-center">
          <img
            src={heroBannerBg}
            alt=""
            aria-hidden="true"
            style={heroFilter !== 'none' ? { filter: heroFilter } : undefined}
            className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none transition-[filter] duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-l from-slate-950/60 via-slate-950/30 to-slate-950/20 pointer-events-none"
          />

          <div className="relative z-10 flex items-center gap-3 pl-20">
            <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.28)]" aria-hidden="true">
              <defs>
                <linearGradient id="hero-rb-fill-l" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.14" />
                </linearGradient>
                <linearGradient id="hero-rb-fill-r" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
                </linearGradient>
                <linearGradient id="hero-rb-gd" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFF0B8" />
                  <stop offset="55%" stopColor="#E5C158" />
                  <stop offset="100%" stopColor="#C49A28" />
                </linearGradient>
              </defs>
              <path d="M24 5.5 L9.5 11.4 L10.8 25.4 C12 33.4 17.8 39.2 24 42.5 Z" fill="url(#hero-rb-fill-l)" />
              <path d="M24 5.5 L38.5 11.4 L37.2 25.4 C36 33.4 30.2 39.2 24 42.5 Z" fill="url(#hero-rb-fill-r)" />
              <path d="M24 5.5 L38.5 11.4 L37.2 25.4 C36 33.4 30.2 39.2 24 42.5 C17.8 39.2 12 33.4 10.8 25.4 L9.5 11.4 Z" fill="none" stroke="url(#hero-rb-gd)" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M24 14.5 C24.6 20.1 26.9 22.4 32.5 23 C26.9 23.6 24.6 25.9 24 31.5 C23.4 25.9 21.1 23.6 15.5 23 C21.1 22.4 23.4 20.1 24 14.5 Z" fill="url(#hero-rb-gd)" />
            </svg>

            <div className="flex flex-col gap-1 min-w-0">
              <h1 className="text-[21px] font-extrabold text-white leading-tight drop-shadow-xs truncate">
                رتبه‌بان
              </h1>

              <button
                type="button"
                onClick={onOpenPromotionSettings}
                className="text-[12px] font-semibold text-white/95 hover:text-white flex items-center gap-1 cursor-pointer tabular-nums whitespace-nowrap"
              >
                <CalendarDays className="w-3.5 h-3.5 text-white/85 shrink-0" strokeWidth={1.9} />
                <span>
                  {shortDeadline ? `موعد ترفیع: ${shortDeadline}` : 'تنظیم موعد ترفیع'}
                </span>
              </button>
            </div>
          </div>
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
          {/* Clean 5-column article filter row displaying earned points (including Hozorban teaching units) */}
          <div className="grid grid-cols-5 gap-1">
            <button
              type="button"
              onClick={() => setArticleFilter('all')}
              className={`h-[44px] px-1 rounded-[12px] text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 leading-tight cursor-pointer transition-colors tabular-nums ${
                articleFilter === 'all'
                  ? 'bg-[var(--hb-primary)] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              <span className="truncate max-w-full">همه</span>
              <span className="text-[11px] font-extrabold opacity-95">
                {toPersianDigits(summary.totalEarned)}
              </span>
            </button>
            {FACULTY_ARTICLES.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => setArticleFilter(art.id)}
                className={`h-[44px] px-1 rounded-[12px] text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 leading-tight cursor-pointer transition-colors tabular-nums ${
                  articleFilter === art.id
                    ? 'bg-[var(--hb-primary)] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                <span className="truncate max-w-full">{art.shortLabel}</span>
                <span
                  className={`text-[11px] font-extrabold ${
                    articleFilter === art.id
                      ? 'text-white'
                      : summary.totals[art.id] > 0
                      ? 'text-[var(--hb-primary-text)]'
                      : 'opacity-70'
                  }`}
                >
                  {toPersianDigits(summary.totals[art.id])}
                </span>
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

          {/* Enhanced sculpted overall summary card */}
          <section className="relative overflow-hidden rounded-[24px] bg-gradient-to-b from-white via-white to-[var(--hb-soft-4)]/60 dark:from-slate-800 dark:to-slate-900 border border-white dark:border-slate-700/80 ring-1 ring-[var(--hb-soft-border)] p-4 flex flex-col gap-3.5 shadow-[0_14px_30px_-16px_rgba(6,78,67,0.22),0_4px_12px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-none">
            {/* Subtle emerald-gold accent line along top edge */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-10 h-[2.5px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/50 to-amber-400/55"
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#0F6E56] to-[#0C4A3A] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <BarChart2 className="w-4 h-4" />
                </span>
                <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  گزارش کلی چهار ماده
                </h3>
              </div>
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
                className="h-[30px] px-2.5 rounded-full bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] border border-[var(--hb-soft-border)] text-[11.5px] font-bold text-[var(--hb-primary-text)] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ذخیره پژوهشی</span>
              </button>
            </div>

            {/* 4 rich color-coded article tiles */}
            <div className="grid grid-cols-2 gap-2.5">
              {FACULTY_ARTICLES.map((art) => {
                const earned = summary.totals[art.id];
                const isCultural = art.id === 'cultural';
                const isEducational = art.id === 'educational';
                const isResearch = art.id === 'research';
                const isExecutive = art.id === 'executive';

                const style = isCultural
                  ? {
                      card: 'from-sky-50/90 to-white border-sky-200/80 dark:from-sky-500/15 dark:to-slate-800/80 dark:border-sky-400/30',
                      iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-200',
                      bar: 'bg-sky-500',
                      score: 'text-sky-800 dark:text-sky-200',
                      Icon: Heart,
                      pct: Math.min(100, Math.round((earned / 10) * 100)),
                      denom: '/۱۰',
                    }
                  : isEducational
                  ? {
                      card: 'from-emerald-50/95 to-white border-emerald-200/85 dark:from-emerald-500/15 dark:to-slate-800/80 dark:border-emerald-400/35',
                      iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200',
                      bar: 'bg-emerald-600',
                      score: 'text-emerald-800 dark:text-emerald-200',
                      Icon: GraduationCap,
                      pct: Math.min(100, earned > 0 ? Math.max(25, Math.round((earned / 12) * 100)) : 0),
                      denom: '',
                    }
                  : isResearch
                  ? {
                      card: 'from-violet-50/90 to-white border-violet-200/80 dark:from-violet-500/15 dark:to-slate-800/80 dark:border-violet-400/30',
                      iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-500/25 dark:text-violet-200',
                      bar: 'bg-violet-500',
                      score: 'text-violet-800 dark:text-violet-200',
                      Icon: FlaskConical,
                      pct: Math.min(100, Math.round((earned / 4) * 100)),
                      denom: '/۴',
                    }
                  : {
                      card: 'from-amber-50/90 to-white border-amber-200/85 dark:from-amber-500/15 dark:to-slate-800/80 dark:border-amber-400/35',
                      iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200',
                      bar: 'bg-amber-500',
                      score: 'text-amber-800 dark:text-amber-200',
                      Icon: Briefcase,
                      pct: Math.min(100, Math.round((earned / 1.5) * 100)),
                      denom: '/۱/۵',
                    };

                const ArticleIcon = style.Icon;
                const doubledBadge =
                  isEducational && autoTeaching && autoTeaching.doubledCount > 0;

                return (
                  <div
                    key={art.id}
                    className={`rounded-[17px] bg-gradient-to-br ${style.card} border p-3 flex flex-col gap-2 shadow-[0_6px_14px_-10px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${style.iconBg}`}>
                          <ArticleIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none">
                            {art.number}
                          </span>
                          <span className="text-[13px] font-extrabold text-[#0F172A] dark:text-white leading-tight mt-0.5 truncate">
                            {art.shortLabel}
                          </span>
                        </div>
                      </div>
                      <span className={`text-[18px] font-extrabold tabular-nums leading-none shrink-0 ${style.score}`}>
                        {toPersianDigits(earned)}
                        {style.denom && (
                          <span className="text-[10.5px] font-bold text-slate-400 mr-0.5">
                            {style.denom}
                          </span>
                        )}
                      </span>
                    </div>

                    {/* Subtle progress track */}
                    <div className="w-full h-[5px] rounded-full bg-slate-200/75 dark:bg-slate-700/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${style.bar} transition-all duration-300`}
                        style={{ width: `${style.pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10.5px] text-slate-500 dark:text-slate-300 font-semibold tabular-nums">
                      <span className="truncate">
                        {isCultural
                          ? `کل ${rankDisplayLabel}`
                          : isEducational && extraEduScore > 0
                          ? `${toPersianDigits(extraEduScore)} واحد حضوربان`
                          : `${toPersianDigits(summary.counts[art.id])} مورد`}
                      </span>
                      {doubledBadge ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9.5px] font-bold shrink-0">
                          ضریب ۲
                        </span>
                      ) : isCultural ? (
                        <span className="shrink-0">{toPersianDigits(summary.counts[art.id])} مورد</span>
                      ) : isExecutive || isResearch ? (
                        <span className="shrink-0 text-slate-400">سالانه</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Total Earned Row */}
            <div className="rounded-[16px] bg-gradient-to-l from-[#0C4A3A] via-[#0F6E56] to-[#138065] text-white px-4 py-3 flex items-center justify-between shadow-[0_10px_22px_-12px_rgba(12,74,58,0.65)] tabular-nums">
              <div className="flex flex-col min-w-0">
                <span className="text-[13.5px] font-extrabold">جمع امتیاز ثبت‌شده</span>
                {extraEduScore > 0 && (
                  <span className="text-[11px] text-emerald-100/90 mt-0.5">
                    شامل {toPersianDigits(extraEduScore)} واحد تدریس از حضوربان
                  </span>
                )}
              </div>
              <span className="text-[22px] font-black text-[#F6E29C] shrink-0">
                {toPersianDigits(summary.totalEarned)}
              </span>
            </div>

            {/* Remaining Required Points directly below total */}
            <div className="rounded-[15px] bg-white/90 dark:bg-slate-800/80 border border-slate-200/85 dark:border-slate-700/80 px-3.5 py-2.5 flex flex-col gap-2">
              {regulationChecks.allMet ? (
                <div className="flex items-center gap-2 text-[12.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>تمامی حداقل‌های آیین‌نامه در این دوره تکمیل است.</span>
                </div>
              ) : (
                <>
                  <span className="text-[11.5px] font-extrabold text-amber-800 dark:text-amber-300">
                    امتیازات باقی‌مانده تا حداقل آیین‌نامه:
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {regulationChecks.remainingItems.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-[12px] py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-700/60 tabular-nums"
                      >
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {item.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/20 border border-amber-200/80 dark:border-amber-400/35 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold shrink-0">
                          {toPersianDigits(item.remaining)} امتیاز
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Primary export actions */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => void handleExportPromotionFormPdf()}
              className="w-full h-[50px] rounded-[16px] bg-gradient-to-l from-[#0C4A3A] to-[#0F6E56] hover:brightness-105 text-white text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_22px_-10px_rgba(12,74,58,0.55)] transition disabled:opacity-70"
            >
              {pdfBusy === 'form' ? (
                <Loader2 className="w-4.5 h-4.5 animate-spin" />
              ) : (
                <Printer className="w-4.5 h-4.5" />
              )}
              <span>
                {pdfBusy === 'form'
                  ? 'در حال ساخت PDF فرم ترفیع...'
                  : 'خروجی PDF فرم رسمی ترفیع'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => void handleExportAttachmentsPdf()}
                className="h-[44px] rounded-[14px] bg-white border border-slate-200 text-[12px] font-bold text-[#0F172A] hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 px-2 whitespace-nowrap shadow-xs"
              >
                {pdfBusy === 'attachments' ? (
                  <Loader2 className="w-4 h-4 text-[var(--hb-primary)] animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
                )}
                <span>{pdfBusy === 'attachments' ? 'در حال ادغام...' : 'پیوست‌ها (PDF)'}</span>
              </button>

              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={handleExportCsv}
                className="h-[44px] rounded-[14px] bg-white border border-slate-200 text-[12px] font-bold text-[#0F172A] hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 px-2 whitespace-nowrap shadow-xs"
              >
                <FileSpreadsheet className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
                <span>خروجی اکسل (CSV)</span>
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
      {/* Save location picker modal for Rotbeban exports */}
      <ModalDialog
        open={pendingExport !== null}
        onClose={() => {
          if (!exportSaving) setPendingExport(null);
        }}
        title="انتخاب محل ذخیره فایل"
        actions={
          <button
            type="button"
            disabled={exportSaving}
            onClick={() => setPendingExport(null)}
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
          >
            انصراف
          </button>
        }
      >
        {pendingExport && (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
              <span dir="ltr" className="font-bold text-[#0F172A] truncate">
                {pendingExport.filename}
              </span>
              <span className="text-slate-500 shrink-0 tabular-nums">
                {formatFileSize(pendingExport.bytes.byteLength)}
              </span>
            </div>

            <button
              type="button"
              disabled={exportSaving}
              onClick={() => void executePendingExport('picker')}
              className="w-full h-[46px] rounded-xl bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
            >
              {exportSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderOpen className="w-4 h-4 shrink-0" />
              )}
              <span>انتخاب پوشه / محل ذخیره</span>
            </button>

            {Capacitor.isNativePlatform() && (
              <button
                type="button"
                disabled={exportSaving}
                onClick={() => void executePendingExport('documents')}
                className="w-full h-[44px] rounded-xl bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>ذخیره در پوشه Documents / Hozorban</span>
              </button>
            )}

            <button
              type="button"
              disabled={exportSaving}
              onClick={() => void executePendingExport('share')}
              className="w-full h-[44px] rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[#0F172A] text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
            >
              <Share2 className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
              <span>اشتراک‌گذاری / ارسال فایل</span>
            </button>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
