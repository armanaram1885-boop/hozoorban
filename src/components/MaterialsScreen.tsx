import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderDown,
  HelpCircle,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Presentation,
  Printer,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import heroBannerBg from '../assets/images/hero_banner_bg_1797776690683.jpg';
import type {
  AppThemeId,
  Course,
  CourseMaterialItem,
  MaterialKind,
  MaterialsState,
  QuestionBankItem,
  QuestionDifficulty,
  QuestionExamTag,
  QuestionKind,
  StoredFileMeta,
} from '../types';
import {
  deleteMaterial,
  deleteQuestion,
  upsertMaterial,
  upsertQuestion,
} from '../data/materialsStore';
import {
  deleteAttachmentFile,
  downloadAttachmentFile,
  formatFileSize,
  saveAttachmentFile,
} from '../utils/fileDb';
import { utf8ToBytes } from '../utils/fileSave';
import { exportExamPaperDocx } from '../utils/examDocxExport';
import { exportExamPaperPdf } from '../utils/pdfExport';
import { jalaliToMillis, normalizeDigits, persianDate, toPersianDigits } from '../utils/persian';
import { getThemeMeta } from '../utils/themes';
import { ModalDialog } from './CommonUI';
import { ExamDesignerTab } from './ExamDesignerTab';
import { HeroBannerActions } from './HeroBannerActions';
import { DateField, JalaliDatePickerDialog } from './JalaliDatePicker';
import { type PendingExportFile, SaveLocationModal } from './SaveLocationModal';
import {
  buildExamPaperHtml,
  DEFAULT_EXAM_INSTRUCTIONS_LINES,
  DEFAULT_EXAM_INSTRUCTIONS_TITLE,
  triggerHtmlPrint,
} from '../utils/printTemplates';

interface MaterialsScreenProps {
  theme?: AppThemeId;
  courses: Course[];
  activeTerm?: string;
  initialCourseId?: number | null;
  professorName?: string;
  department?: string;
  universityName?: string;
  universityLogoSrc?: string;
  state: MaterialsState;
  onChange: (updater: (prev: MaterialsState) => MaterialsState) => void;
  onNotify: (msg: string) => void;
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenAbout?: () => void;
}

const MATERIAL_KIND_META: Record<
  MaterialKind,
  { label: string; icon: React.ReactNode; toneClass: string }
> = {
  handout: {
    label: 'جزوه',
    icon: <FileText className="w-5 h-5" />,
    toneClass: 'bg-[var(--hb-soft)] text-[var(--hb-primary)]',
  },
  slides: {
    label: 'پاورپوینت',
    icon: <Presentation className="w-5 h-5" />,
    toneClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300',
  },
  reference: {
    label: 'منبع کمکی',
    icon: <BookOpen className="w-5 h-5" />,
    toneClass: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300',
  },
};

const QUESTION_KIND_LABEL: Record<QuestionKind, string> = {
  descriptive: 'تشریحی',
  mcq: 'چندگزینه‌ای',
  short: 'کوتاه‌پاسخ',
  truefalse: 'صحیح / غلط',
};

const DIFFICULTY_LABEL: Record<QuestionDifficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'سخت',
};

const EXAM_TAG_LABEL: Record<QuestionExamTag, string> = {
  midterm: 'میان‌ترم',
  final: 'پایان‌ترم',
  quiz: 'کوییز',
  assignment: 'تمرین',
};

export const MaterialsScreen: React.FC<MaterialsScreenProps> = ({
  theme = 'emerald',
  courses,
  activeTerm,
  initialCourseId,
  professorName,
  department,
  universityName,
  universityLogoSrc,
  state,
  onChange,
  onNotify,
  onBack,
  onOpenSettings,
  onOpenAbout,
}) => {
  const heroFilter = getThemeMeta(theme).heroFilter;
  const handoutCount = state.materials.filter((m) => m.kind === 'handout').length;
  const slidesCount = state.materials.filter((m) => m.kind === 'slides').length;
  const [tab, setTab] = useState<'materials' | 'questions' | 'designer'>('materials');
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>(
    initialCourseId ? String(initialCourseId) : 'all',
  );
  const [kindFilter, setKindFilter] = useState<'all' | MaterialKind>('all');
  const [qKindFilter, setQKindFilter] = useState<'all' | QuestionKind>('all');
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
  const [showExamModal, setShowExamModal] = useState(false);
  const [examTitle, setExamTitle] = useState(
    `امتحان پایان ${activeTerm ? activeTerm : 'نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵'}`,
  );
  const [examCourseName, setExamCourseName] = useState('');
  const [examMajor, setExamMajor] = useState('عمومی معارف اسلامی');
  const [examProfessor, setExamProfessor] = useState(professorName || '');
  const [examDate, setExamDate] = useState(() => persianDate(Date.now()));
  const [examDuration, setExamDuration] = useState('۹۰ دقیقه');
  const [examAllowedItems, setExamAllowedItems] = useState('-------');
  const [examAttendanceBonusText, setExamAttendanceBonusText] = useState('0');
  const [examInstructionsTitle, setExamInstructionsTitle] = useState(
    DEFAULT_EXAM_INSTRUCTIONS_TITLE,
  );
  const [examInstructionsText, setExamInstructionsText] = useState(
    DEFAULT_EXAM_INSTRUCTIONS_LINES.join('\n'),
  );
  const [examAutoScoringNote, setExamAutoScoringNote] = useState(true);
  const [examShowLines, setExamShowLines] = useState(false);
  const [examShowPoints, setExamShowPoints] = useState(false);
  const [examPdfBusy, setExamPdfBusy] = useState(false);
  const [examDocxBusy, setExamDocxBusy] = useState(false);
  const [pendingExamExport, setPendingExamExport] = useState<PendingExportFile | null>(null);

  useEffect(() => {
    if (initialCourseId) {
      setCourseFilter(String(initialCourseId));
    }
  }, [initialCourseId]);

  useEffect(() => {
    if (professorName && !examProfessor) {
      setExamProfessor(professorName);
    }
  }, [professorName, examProfessor]);

  // Material modal state
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<CourseMaterialItem | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mKind, setMKind] = useState<MaterialKind>('handout');
  const [mCourseId, setMCourseId] = useState<string>('');
  const [mTopic, setMTopic] = useState('');
  const [mTerm, setMTerm] = useState('');
  const [mDate, setMDate] = useState(() => persianDate(Date.now()));
  const [mLinkUrl, setMLinkUrl] = useState('');
  const [mNote, setMNote] = useState('');
  const [mAttachment, setMAttachment] = useState<StoredFileMeta | undefined>(undefined);
  const [mUploading, setMUploading] = useState(false);
  const [mError, setMError] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Question modal state
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionBankItem | null>(null);
  const [qPrompt, setQPrompt] = useState('');
  const [qCourseId, setQCourseId] = useState<string>('');
  const [qKind, setQKind] = useState<QuestionKind>('descriptive');
  const [qDifficulty, setQDifficulty] = useState<QuestionDifficulty>('medium');
  const [qExamTag, setQExamTag] = useState<QuestionExamTag | ''>('final');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qAnswer, setQAnswer] = useState('');
  const [qPoints, setQPoints] = useState('');
  const [qTopic, setQTopic] = useState('');
  const [qTerm, setQTerm] = useState('');
  const [qError, setQError] = useState('');

  // Delete confirmation
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'material'; item: CourseMaterialItem }
    | { type: 'question'; item: QuestionBankItem }
    | null
  >(null);

  // Handle Android / web back button closing inner modals first
  useEffect(() => {
    const onCloseModal = (ev: Event) => {
      if (pendingExamExport) {
        ev.preventDefault();
        setPendingExamExport(null);
      } else if (showDatePicker) {
        ev.preventDefault();
        setShowDatePicker(false);
      } else if (pendingDelete) {
        ev.preventDefault();
        setPendingDelete(null);
      } else if (showMaterialModal) {
        ev.preventDefault();
        setShowMaterialModal(false);
      } else if (showExamModal) {
        ev.preventDefault();
        setShowExamModal(false);
      } else if (showQuestionModal) {
        ev.preventDefault();
        setShowQuestionModal(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [pendingExamExport, showDatePicker, pendingDelete, showMaterialModal, showExamModal, showQuestionModal]);

  const courseNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of courses) {
      map.set(c.id, c.title);
    }
    return map;
  }, [courses]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.materials.filter((m) => {
      if (kindFilter !== 'all' && m.kind !== kindFilter) return false;
      if (courseFilter === 'general' && m.courseId) return false;
      if (courseFilter !== 'all' && courseFilter !== 'general' && String(m.courseId ?? '') !== courseFilter) {
        return false;
      }
      if (!q) return true;
      const courseName = m.courseId ? courseNameMap.get(m.courseId) ?? '' : '';
      return [m.title, m.topic, m.note, m.term, courseName, m.attachment?.name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [state.materials, kindFilter, courseFilter, search, courseNameMap]);

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.questions.filter((item) => {
      if (qKindFilter !== 'all' && item.kind !== qKindFilter) return false;
      if (courseFilter === 'general' && item.courseId) return false;
      if (
        courseFilter !== 'all' &&
        courseFilter !== 'general' &&
        String(item.courseId ?? '') !== courseFilter
      ) {
        return false;
      }
      if (!q) return true;
      const courseName = item.courseId ? courseNameMap.get(item.courseId) ?? '' : '';
      return [item.prompt, item.answer, item.topic, item.term, courseName, ...(item.options ?? [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [state.questions, qKindFilter, courseFilter, search, courseNameMap]);

  const openNewMaterial = (defaultKind: MaterialKind = 'handout') => {
    setEditingMaterial(null);
    setMTitle('');
    setMKind(defaultKind);
    setMCourseId(courseFilter !== 'all' && courseFilter !== 'general' ? courseFilter : '');
    setMTopic('');
    setMTerm(activeTerm ?? '');
    setMDate(persianDate(Date.now()));
    setMLinkUrl('');
    setMNote('');
    setMAttachment(undefined);
    setMError('');
    setShowMaterialModal(true);
  };

  const openEditMaterial = (item: CourseMaterialItem) => {
    setEditingMaterial(item);
    setMTitle(item.title);
    setMKind(item.kind);
    setMCourseId(item.courseId ? String(item.courseId) : '');
    setMTopic(item.topic ?? '');
    setMTerm(item.term ?? '');
    setMDate(persianDate(item.dateMillis));
    setMLinkUrl(item.linkUrl ?? '');
    setMNote(item.note ?? '');
    setMAttachment(item.attachment);
    setMError('');
    setShowMaterialModal(true);
  };

  const handleMaterialFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMUploading(true);
    setMError('');
    try {
      const saved = await saveAttachmentFile(file, 'mat');
      setMAttachment(saved);
      if (!mTitle.trim()) {
        setMTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch (err) {
      setMError(err instanceof Error ? err.message : 'ذخیره فایل ناموفق بود.');
    } finally {
      setMUploading(false);
    }
  };

  const handleSaveMaterial = () => {
    const title = mTitle.trim();
    if (!title) {
      setMError('عنوان منبع را وارد کنید.');
      return;
    }
    const cleanUrl = mLinkUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setMError('لینک باید با http:// یا https:// شروع شود.');
      return;
    }
    const millis = jalaliToMillis(mDate) ?? Date.now();
    const courseId = mCourseId ? Number(mCourseId) : undefined;
    const prevAttachmentId = editingMaterial?.attachment?.id;
    if (prevAttachmentId && prevAttachmentId !== mAttachment?.id) {
      void deleteAttachmentFile(prevAttachmentId);
    }
    onChange((prev) =>
      upsertMaterial(prev, {
        id: editingMaterial?.id,
        courseId,
        kind: mKind,
        title,
        topic: mTopic.trim() || undefined,
        term: mTerm.trim() || undefined,
        dateMillis: millis,
        linkUrl: cleanUrl || undefined,
        note: mNote.trim() || undefined,
        attachment: mAttachment,
      }),
    );
    setShowMaterialModal(false);
    onNotify(editingMaterial ? 'منبع آموزشی ویرایش شد.' : 'منبع آموزشی ذخیره شد.');
  };

  const openNewQuestion = () => {
    setEditingQuestion(null);
    setQPrompt('');
    setQCourseId('');
    setQKind('descriptive');
    setQDifficulty('medium');
    setQExamTag('final');
    setQOptions(['', '', '', '']);
    setQAnswer('');
    setQPoints('');
    setQTopic('');
    setQTerm(activeTerm ?? '');
    setQError('');
    setShowQuestionModal(true);
  };

  const openEditQuestion = (item: QuestionBankItem) => {
    setEditingQuestion(item);
    setQPrompt(item.prompt);
    setQCourseId(item.courseId ? String(item.courseId) : '');
    setQKind(item.kind);
    setQDifficulty(item.difficulty);
    setQExamTag(item.examTag ?? '');
    const opts = item.options ? [...item.options] : [];
    while (opts.length < 4) opts.push('');
    setQOptions(opts.slice(0, 4));
    setQAnswer(item.answer ?? '');
    setQPoints(item.points !== undefined ? String(item.points) : '');
    setQTopic(item.topic ?? '');
    setQTerm(item.term ?? '');
    setQError('');
    setShowQuestionModal(true);
  };

  const handleSaveQuestion = () => {
    const prompt = qPrompt.trim();
    if (!prompt) {
      setQError('متن سوال را وارد کنید.');
      return;
    }
    const cleanOpts =
      qKind === 'mcq' ? qOptions.map((o) => o.trim()).filter(Boolean) : undefined;
    if (qKind === 'mcq' && (!cleanOpts || cleanOpts.length < 2)) {
      setQError('برای سوال چندگزینه‌ای حداقل ۲ گزینه وارد کنید.');
      return;
    }
    const parsedPoints = qPoints.trim()
      ? Number.parseFloat(normalizeDigits(qPoints).replace(',', '.'))
      : undefined;
    const validPoints =
      parsedPoints !== undefined && Number.isFinite(parsedPoints) && parsedPoints >= 0
        ? parsedPoints
        : undefined;

    onChange((prev) =>
      upsertQuestion(prev, {
        id: editingQuestion?.id,
        courseId: qCourseId ? Number(qCourseId) : undefined,
        kind: qKind,
        difficulty: qDifficulty,
        examTag: qExamTag || undefined,
        prompt,
        options: cleanOpts,
        answer: qAnswer.trim() || undefined,
        points: validPoints,
        topic: qTopic.trim() || undefined,
        term: qTerm.trim() || undefined,
      }),
    );
    setShowQuestionModal(false);
    onNotify(editingQuestion ? 'سوال ویرایش شد.' : 'سوال به بانک سوالات اضافه شد.');
  };

  const handleCopyQuestionBank = async () => {
    if (filteredQuestions.length === 0) {
      onNotify('سوالی برای کپی وجود ندارد.');
      return;
    }
    const lines = filteredQuestions.map((q, idx) => {
      const header = `${toPersianDigits(idx + 1)}. ${q.prompt}${q.points ? ` (${toPersianDigits(q.points)} نمره)` : ''}`;
      if (q.kind === 'mcq' && q.options?.length) {
        const opts = q.options.map((o, i) => `   ${['الف', 'ب', 'ج', 'د'][i] ?? String(i + 1)}) ${o}`).join('\n');
        return `${header}\n${opts}`;
      }
      return header;
    });
    const text = lines.join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${toPersianDigits(filteredQuestions.length)} سوال در حافظه کپی شد.`);
    } catch {
      onNotify('کپی خودکار در این مرورگر انجام نشد.');
    }
  };

  const handleDownloadAttachment = async (meta: StoredFileMeta) => {
    try {
      const ok = await downloadAttachmentFile(meta);
      if (!ok) {
        onNotify('فایل پیوست در حافظه دستگاه پیدا نشد.');
      }
    } catch {
      onNotify('باز کردن فایل پیوست ناموفق بود.');
    }
  };

  return (
    <div className="flex-1 flex flex-col px-3.5 pt-2.5 pb-36 gap-3.5">
      {/* Hero Banner with embedded frameless logo, title & top-left controls */}
      <div className="relative">
        <HeroBannerActions
          onBack={onBack}
          onOpenSettings={onOpenSettings}
          onOpenAbout={onOpenAbout}
        />

        <div className="relative overflow-hidden rounded-[22px] px-4 py-3.5 min-h-[120px] bg-[var(--hb-hero-bg)] text-white shadow-[0_12px_26px_rgba(15,23,42,0.24)] flex flex-col justify-between gap-3">
          <img
            src={heroBannerBg}
            alt=""
            aria-hidden="true"
            style={heroFilter !== 'none' ? { filter: heroFilter } : undefined}
            className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none transition-[filter] duration-300"
          />
          <div aria-hidden="true" className="hero-theme-wash absolute inset-0 pointer-events-none" />
          <div aria-hidden="true" className="hero-theme-tint absolute inset-0 pointer-events-none" />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-l from-slate-950/60 via-slate-950/30 to-slate-950/20 pointer-events-none"
          />

          {/* Right side: frameless modern open-book logo + title */}
          <div className="relative z-10 flex items-center gap-2.5 pl-20">
            <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.26)]" aria-hidden="true">
              <defs>
                <linearGradient id="hero-db-gd" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFF0B8" />
                  <stop offset="55%" stopColor="#E5C158" />
                  <stop offset="100%" stopColor="#C49A28" />
                </linearGradient>
              </defs>
              <path d="M4 33 C11 29.2 18 30 24 34.8 C30 30 37 29.2 44 33 L44 36.2 C36.5 32.5 29.5 33.4 24 38 C18.5 33.4 11.5 32.5 4 36.2 Z" fill="url(#hero-db-gd)" />
              <path d="M6 15.5 C12.5 12.6 18.8 13.8 23.2 18 L23.2 33.5 C18.4 29.5 12.2 28.8 6 31.6 Z" fill="#FFFFFF" fillOpacity="0.95" />
              <path d="M42 15.5 C35.5 12.6 29.2 13.8 24.8 18 L24.8 33.5 C29.6 29.5 35.8 28.8 42 31.6 Z" fill="#FFFFFF" fillOpacity="0.78" />
              <path d="M10.5 19.8 L19.5 21.4 M10.5 24 L19.5 25.5" style={{ stroke: 'var(--hb-primary)' }} strokeWidth="1.9" strokeLinecap="round" opacity="0.65" />
              <path d="M28.5 21.4 L37.5 19.8 M28.5 25.5 L37.5 24" style={{ stroke: 'var(--hb-primary)' }} strokeWidth="1.9" strokeLinecap="round" opacity="0.55" />
              <path d="M31.5 10 L37.2 10 L37.2 22.8 L34.35 19.9 L31.5 22.8 Z" fill="url(#hero-db-gd)" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
            </svg>
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="text-[21px] font-extrabold text-white leading-tight drop-shadow-xs truncate">
                درس‌بان
              </h1>
              <span className="text-[11.5px] font-medium text-white/90 whitespace-nowrap">
                جزوه‌ها، پاورپوینت‌ها و بانک سوال
              </span>
            </div>
          </div>

          {/* Bottom balanced 3-column summary strip */}
          <div className="relative z-10 grid grid-cols-3 divide-x divide-x-reverse divide-white/20 pt-2.5 border-t border-white/15 tabular-nums">
            <div className="flex items-center justify-center gap-1.5 text-white">
              <span className="text-[16px] font-extrabold leading-none">{toPersianDigits(handoutCount)}</span>
              <span className="text-[11.5px] font-medium text-white/85">جزوه</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-white">
              <span className="text-[16px] font-extrabold leading-none">{toPersianDigits(slidesCount)}</span>
              <span className="text-[11.5px] font-medium text-white/85">پاورپوینت</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-white">
              <span className="text-[16px] font-extrabold leading-none">{toPersianDigits(state.questions.length)}</span>
              <span className="text-[11.5px] font-medium text-white/85">سوال</span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Segmented Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-[16px] bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setTab('materials')}
          className={`min-h-[42px] px-1 rounded-[12px] text-[12.5px] font-bold transition-all cursor-pointer tabular-nums whitespace-nowrap ${
            tab === 'materials'
              ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          جزوه‌ها ({toPersianDigits(state.materials.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('questions')}
          className={`min-h-[42px] px-1 rounded-[12px] text-[12.5px] font-bold transition-all cursor-pointer tabular-nums whitespace-nowrap ${
            tab === 'questions'
              ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          مخزن سوال ({toPersianDigits(state.questions.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('designer')}
          className={`min-h-[42px] px-1 rounded-[12px] text-[12.5px] font-bold transition-all cursor-pointer whitespace-nowrap ${
            tab === 'designer'
              ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          طراحی سوال
        </button>
      </div>

      {/* Compact Search + Course Filter row & calm sub-type tabs (hidden in Designer tab) */}
      {tab !== 'designer' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === 'materials' ? 'جست‌وجوی جزوه...' : 'جست‌وجوی سوال...'}
                className="w-full h-[42px] pr-9 pl-8 rounded-[13px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13px] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => setSearch('')}
                  className="w-7 h-7 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="فیلتر بر اساس درس"
              className="h-[42px] max-w-[142px] px-2.5 rounded-[13px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)] shrink-0"
            >
              <option value="all">همه درس‌ها</option>
              <option value="general">عمومی</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            {/* Calm inline sub-type filter bar */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 flex-1">
              {tab === 'materials' ? (
                <>
                  {(
                    [
                      ['all', 'همه'],
                      ['handout', 'جزوه'],
                      ['slides', 'پاورپوینت'],
                      ['reference', 'منبع کمکی'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setKindFilter(key)}
                      className={`px-3 h-[34px] rounded-[10px] text-[12px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        kindFilter === key
                          ? 'bg-[var(--hb-soft)] text-[var(--hb-primary-text)] font-extrabold'
                          : 'text-slate-500 dark:text-slate-400 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {(
                    [
                      ['all', 'همه'],
                      ['descriptive', 'تشریحی'],
                      ['mcq', 'تستی'],
                      ['short', 'کوتاه‌پاسخ'],
                      ['truefalse', 'صحیح/غلط'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setQKindFilter(key)}
                      className={`px-2.5 h-[34px] rounded-[10px] text-[12px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        qKindFilter === key
                          ? 'bg-[var(--hb-soft)] text-[var(--hb-primary-text)] font-extrabold'
                          : 'text-slate-500 dark:text-slate-400 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </>
              )}
            </div>

            {tab === 'questions' && filteredQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyQuestionBank()}
                className="h-[34px] px-2.5 rounded-[10px] text-[12px] font-bold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کپی</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content List */}
      {tab === 'designer' ? (
        <ExamDesignerTab
          courses={courses}
          activeTerm={activeTerm}
          professorName={professorName}
          department={department}
          universityName={universityName}
          universityLogoSrc={universityLogoSrc}
          state={state}
          initialCourseFilter={courseFilter}
          onChange={onChange}
          onNotify={onNotify}
          onGoToQuestionBank={() => setTab('questions')}
          onOpenNewQuestion={openNewQuestion}
        />
      ) : tab === 'materials' ? (
        filteredMaterials.length === 0 ? (
          <div className="rounded-[22px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-10 px-6 flex flex-col items-center text-center gap-2.5 mt-1">
            <div className="w-12 h-12 rounded-[15px] bg-[var(--hb-soft)] text-[var(--hb-primary)] flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-[15px] font-bold text-[#0F172A] dark:text-slate-100 mt-1">
              هنوز جزوه یا پاورپوینتی ثبت نشده است
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[270px]">
              فایل PDF، پاورپوینت یا لینک منابع درسی را ثبت کنید تا همیشه آفلاین در دسترس باشد.
            </p>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => openNewMaterial('handout')}
                className="h-[44px] px-5 rounded-[13px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13px] font-bold cursor-pointer transition"
              >
                افزودن جزوه
              </button>
              <button
                type="button"
                onClick={() => openNewMaterial('slides')}
                className="h-[44px] px-5 rounded-[13px] bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] text-[var(--hb-primary-text)] text-[13px] font-bold cursor-pointer transition"
              >
                افزودن پاورپوینت
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredMaterials.map((item) => {
              const meta = MATERIAL_KIND_META[item.kind];
              const courseTitle = item.courseId ? courseNameMap.get(item.courseId) : undefined;
              return (
                <div
                  key={item.id}
                  className="rounded-[18px] bg-white border border-slate-200/80 p-3.5 flex flex-col gap-2.5 shadow-[0_1px_8px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0 ${meta.toneClass}`}
                    >
                      {meta.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[14.5px] font-bold text-[#0F172A] leading-snug break-words">
                        {item.title}
                      </h4>
                      <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500 mt-0.5 tabular-nums">
                        <span>{meta.label}</span>
                        {courseTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{courseTitle}</span>
                          </>
                        )}
                        {item.topic && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.topic}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{persianDate(item.dateMillis)}</span>
                      </div>
                    </div>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        aria-label="ویرایش"
                        onClick={() => openEditMaterial(item)}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="حذف"
                        onClick={() => setPendingDelete({ type: 'material', item })}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {item.note && (
                    <p className="text-[12.5px] text-slate-600 leading-relaxed">{item.note}</p>
                  )}

                  {(item.attachment || item.linkUrl) && (
                    <div className="flex items-center gap-2 flex-wrap border-t border-slate-100 pt-2.5">
                      {item.attachment && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadAttachment(item.attachment!)}
                          className="h-[38px] px-3 rounded-[11px] bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer max-w-full"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{item.attachment.name}</span>
                          <span className="text-[11px] opacity-80 shrink-0 tabular-nums">
                            ({formatFileSize(item.attachment.size)})
                          </span>
                        </button>
                      )}
                      {item.linkUrl && (
                        <a
                          href={item.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-[38px] px-3 rounded-[11px] bg-slate-100 text-[#0F172A] text-[12px] font-semibold inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>باز کردن لینک</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-[22px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-10 px-6 flex flex-col items-center text-center gap-2.5 mt-1">
          <div className="w-12 h-12 rounded-[15px] bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
            <HelpCircle className="w-6 h-6" />
          </div>
          <p className="text-[15px] font-bold text-[#0F172A] dark:text-slate-100 mt-1">
            بانک سوالات هنوز خالی است
          </p>
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[270px]">
            سوالات تشریحی، چهارگزینه‌ای و کوییزهای طراحی‌شده خود را همراه با پاسخنامه کلیدی ذخیره کنید.
          </p>
          <button
            type="button"
            onClick={openNewQuestion}
            className="h-[44px] px-6 mt-2 rounded-[13px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13px] font-bold cursor-pointer transition"
          >
            افزودن اولین سوال
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {/* Official Exam Paper Generator Toolbar */}
          <div className="rounded-[15px] bg-[var(--hb-soft-3)] border border-[var(--hb-soft-border)] px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const allIds = filteredQuestions.map((q) => q.id);
                const allSelected = allIds.every((id) => selectedQuestionIds.includes(id));
                setSelectedQuestionIds(allSelected ? [] : allIds);
              }}
              className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#0F172A] cursor-pointer"
            >
              {filteredQuestions.every((q) => selectedQuestionIds.includes(q.id)) ? (
                <CheckSquare className="w-4 h-4 text-[var(--hb-primary)]" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>
                {selectedQuestionIds.length > 0
                  ? `${toPersianDigits(selectedQuestionIds.length)} سوال انتخاب شده`
                  : 'انتخاب همه سوالات'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const chosenCourse =
                  courseFilter !== 'all'
                    ? courses.find((c) => String(c.id) === courseFilter)
                    : undefined;
                if (chosenCourse) {
                  setExamCourseName(chosenCourse.title);
                } else if (!examCourseName) {
                  setExamCourseName(
                    courseNameMap.get(
                      (selectedQuestionIds.length > 0
                        ? state.questions.find((q) => q.id === selectedQuestionIds[0])
                        : filteredQuestions[0]
                      )?.courseId ?? 0,
                    ) ?? '',
                  );
                }
                if (selectedQuestionIds.length === 0) {
                  setSelectedQuestionIds(filteredQuestions.map((q) => q.id));
                }
                setExamProfessor(professorName || examProfessor);
                setShowExamModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--hb-primary)] text-white text-[12px] font-bold hover:bg-[var(--hb-primary-dark)] cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>ساخت برگه امتحان</span>
            </button>
          </div>

          {filteredQuestions.map((item, idx) => {
            const courseTitle = item.courseId ? courseNameMap.get(item.courseId) : undefined;
            const showAns = Boolean(revealedAnswers[item.id]);
            const isSelected = selectedQuestionIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-[18px] bg-white border p-3.5 flex flex-col gap-2.5 shadow-[0_1px_8px_rgba(15,23,42,0.03)] transition-colors ${
                  isSelected ? 'border-[var(--hb-primary)] ring-1 ring-[var(--hb-primary)]/20' : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500 tabular-nums">
                    <button
                      type="button"
                      aria-label="انتخاب سوال برای برگه امتحان"
                      onClick={() =>
                        setSelectedQuestionIds((prev) =>
                          prev.includes(item.id)
                            ? prev.filter((id) => id !== item.id)
                            : [...prev, item.id],
                        )
                      }
                      className="inline-flex items-center gap-1 font-bold text-[var(--hb-primary-text)] cursor-pointer ml-1"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[var(--hb-primary)]" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                      <span>سوال {toPersianDigits(idx + 1)}</span>
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{QUESTION_KIND_LABEL[item.kind]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{DIFFICULTY_LABEL[item.difficulty]}</span>
                    {item.examTag && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{EXAM_TAG_LABEL[item.examTag]}</span>
                      </>
                    )}
                    {courseTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{courseTitle}</span>
                      </>
                    )}
                    {item.points !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#0F172A]">
                          {toPersianDigits(item.points)} نمره
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center shrink-0 -mt-1 -ml-1">
                    <button
                      type="button"
                      aria-label="ویرایش سوال"
                      onClick={() => openEditQuestion(item)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="حذف سوال"
                      onClick={() => setPendingDelete({ type: 'question', item })}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[14px] font-semibold text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {item.prompt}
                </p>

                {item.kind === 'mcq' && item.options && item.options.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 pr-1">
                    {item.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className="text-[13px] text-slate-600 flex items-start gap-2"
                      >
                        <span className="font-bold text-slate-400 shrink-0">
                          {['الف', 'ب', 'ج', 'د'][optIdx] ?? String(optIdx + 1)})
                        </span>
                        <span>{opt}</span>
                      </div>
                    ))}
                  </div>
                )}

                {item.answer && (
                  <div className="border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedAnswers((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--hb-primary-text)] cursor-pointer py-0.5"
                    >
                      {showAns ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showAns ? 'مخفی کردن پاسخنامه' : 'نمایش پاسخنامه'}</span>
                    </button>
                    {showAns && (
                      <p className="mt-1.5 rounded-[12px] bg-[var(--hb-soft-4)] px-3 py-2 text-[12.5px] text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                        {item.answer}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Add Button (hidden on empty states and Designer tab so it never overlaps CTAs) */}
      {((tab === 'materials' && filteredMaterials.length > 0) ||
        (tab === 'questions' && filteredQuestions.length > 0)) && (
        <div className="fixed bottom-[24px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
          <button
            type="button"
            onClick={() => (tab === 'materials' ? openNewMaterial('handout') : openNewQuestion())}
            className="pointer-events-auto h-[48px] px-5 rounded-full bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13.5px] font-bold shadow-[0_8px_22px_rgba(15,23,42,0.22)] flex items-center gap-2 cursor-pointer whitespace-nowrap active:scale-[0.98] transition"
          >
            <Plus className="w-4.5 h-4.5" strokeWidth={2.5} />
            <span>{tab === 'materials' ? 'افزودن فایل' : 'سوال جدید'}</span>
          </button>
        </div>
      )}

      {/* Hidden attachment input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,.png,.jpg,.jpeg,.zip,*/*"
        className="hidden"
        onChange={handleMaterialFileChange}
      />

      {/* Modal: Add/Edit Material */}
      <ModalDialog
        open={showMaterialModal}
        onClose={() => setShowMaterialModal(false)}
        title={editingMaterial ? 'ویرایش منبع آموزشی' : 'افزودن منبع آموزشی'}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowMaterialModal(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={mUploading}
              onClick={handleSaveMaterial}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] cursor-pointer disabled:opacity-50"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5 pb-0.5">
          {mError && (
            <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] font-semibold text-rose-700">
              {mError}
            </p>
          )}
          <div className="grid grid-cols-3 gap-1.5">
            {(['handout', 'slides', 'reference'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setMKind(k)}
                className={`h-[38px] rounded-[11px] text-[12.5px] font-bold cursor-pointer ${
                  mKind === k
                    ? 'bg-[var(--hb-primary)] text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {MATERIAL_KIND_META[k].label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={mTitle}
            onChange={(e) => {
              setMTitle(e.target.value);
              if (mError) setMError('');
            }}
            placeholder="عنوان جزوه، پاورپوینت یا منبع"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13.5px] focus:outline-none focus:border-[var(--hb-primary)]"
          />
          <select
            value={mCourseId}
            onChange={(e) => setMCourseId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-[13.5px] focus:outline-none focus:border-[var(--hb-primary)]"
          >
            <option value="">عمومی / بدون درس مشخص</option>
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={mTopic}
            onChange={(e) => setMTopic(e.target.value)}
            placeholder="فصل یا مبحث (اختیاری — مثلاً جلسه ۴)"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13.5px] focus:outline-none focus:border-[var(--hb-primary)]"
          />
          <DateField label="تاریخ" value={mDate} onClick={() => setShowDatePicker(true)} />
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-[42px] px-3 rounded-xl bg-[var(--hb-soft-4)] border border-dashed border-[var(--hb-soft-ring)] text-[13px] font-semibold text-[var(--hb-primary-text)] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
              <span>
                {mUploading
                  ? 'در حال ذخیره فایل...'
                  : mAttachment
                    ? 'تغییر فایل پیوست'
                    : 'پیوست فایل (PDF، PPTX، DOCX، تصویر)'}
              </span>
            </button>
            {mAttachment && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 text-[12px] text-slate-700">
                <span className="truncate">
                  {mAttachment.name} ({formatFileSize(mAttachment.size)})
                </span>
                <button
                  type="button"
                  aria-label="حذف پیوست"
                  onClick={() => setMAttachment(undefined)}
                  className="text-rose-500 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          <input
            type="url"
            dir="ltr"
            value={mLinkUrl}
            onChange={(e) => {
              setMLinkUrl(e.target.value);
              if (mError) setMError('');
            }}
            placeholder="https://... (لینک اختیاری)"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13px] text-left focus:outline-none focus:border-[var(--hb-primary)]"
          />
          <textarea
            rows={2}
            value={mNote}
            onChange={(e) => setMNote(e.target.value)}
            placeholder="توضیحات یا یادداشت استاد (اختیاری)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[13px] resize-none focus:outline-none focus:border-[var(--hb-primary)]"
          />
        </div>
      </ModalDialog>

      <JalaliDatePickerDialog
        open={showMaterialModal && showDatePicker}
        initial={mDate}
        onDismiss={() => setShowDatePicker(false)}
        onConfirm={(d) => {
          setMDate(d);
          setShowDatePicker(false);
        }}
      />

      {/* Modal: Add/Edit Question */}
      <ModalDialog
        open={showQuestionModal}
        onClose={() => setShowQuestionModal(false)}
        title={editingQuestion ? 'ویرایش سوال' : 'افزودن سوال به بانک سوالات'}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowQuestionModal(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleSaveQuestion}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5 pb-0.5">
          {qError && (
            <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[12.5px] font-semibold text-rose-700">
              {qError}
            </p>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-bold text-slate-600">نام درس</label>
            <select
              value={qCourseId}
              onChange={(e) => {
                setQCourseId(e.target.value);
                if (qError) setQError('');
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-[13.5px] focus:outline-none focus:border-[var(--hb-primary)]"
            >
              <option value="">انتخاب درس مورد نظر</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['descriptive', 'mcq', 'short', 'truefalse'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setQKind(k)}
                className={`h-[36px] rounded-[11px] text-[12.5px] font-bold cursor-pointer ${
                  qKind === k
                    ? 'bg-[var(--hb-primary)] text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {QUESTION_KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={qPrompt}
            onChange={(e) => {
              setQPrompt(e.target.value);
              if (qError) setQError('');
            }}
            placeholder="متن سوال..."
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13.5px] resize-none focus:outline-none focus:border-[var(--hb-primary)]"
          />
          {qKind === 'mcq' && (
            <div className="flex flex-col gap-1.5">
              {qOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...qOptions];
                    next[idx] = e.target.value;
                    setQOptions(next);
                    if (qError) setQError('');
                  }}
                  placeholder={`گزینه ${['الف', 'ب', 'ج', 'د'][idx]}`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
                />
              ))}
            </div>
          )}
          <textarea
            rows={2}
            value={qAnswer}
            onChange={(e) => setQAnswer(e.target.value)}
            placeholder="پاسخنامه کلیدی یا راهنمای تصحیح (اختیاری)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[13px] resize-none focus:outline-none focus:border-[var(--hb-primary)]"
          />
          <div className="grid grid-cols-3 gap-1.5">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setQDifficulty(d)}
                className={`h-[36px] rounded-[11px] text-[12px] font-bold cursor-pointer ${
                  qDifficulty === d
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {DIFFICULTY_LABEL[d]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={qExamTag}
              onChange={(e) => setQExamTag(e.target.value as QuestionExamTag | '')}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            >
              <option value="">نوع آزمون (اختیاری)</option>
              <option value="midterm">میان‌ترم</option>
              <option value="final">پایان‌ترم</option>
              <option value="quiz">کوییز</option>
              <option value="assignment">تمرین</option>
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={qPoints}
              onChange={(e) => setQPoints(e.target.value)}
              placeholder="نمره (مثلاً ۲.۵)"
              className="px-3 py-2 rounded-xl border border-slate-300 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
          </div>
          <input
            type="text"
            value={qTopic}
            onChange={(e) => setQTopic(e.target.value)}
            placeholder="مبحث / فصل (اختیاری)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
          />
        </div>
      </ModalDialog>

      {/* Delete confirmation */}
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
                if (pendingDelete.type === 'material') {
                  if (pendingDelete.item.attachment?.id) {
                    void deleteAttachmentFile(pendingDelete.item.attachment.id);
                  }
                  onChange((prev) => deleteMaterial(prev, pendingDelete.item.id));
                  onNotify('منبع آموزشی حذف شد.');
                } else {
                  onChange((prev) => deleteQuestion(prev, pendingDelete.item.id));
                  onNotify('سوال حذف شد.');
                }
                setPendingDelete(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-[13.5px] text-slate-600 leading-relaxed">
          {pendingDelete?.type === 'material'
            ? `آیا از حذف «${pendingDelete.item.title}» مطمئن هستید؟`
            : 'آیا از حذف این سوال از بانک سوالات مطمئن هستید؟'}
        </p>
      </ModalDialog>

      {/* Official University Exam Paper Generator Modal */}
      <ModalDialog
        open={showExamModal}
        onClose={() => setShowExamModal(false)}
        title="ساخت برگه امتحان رسمی دانشگاه"
        actions={
          <>
            <button
              type="button"
              disabled={examPdfBusy || examDocxBusy}
              onClick={async () => {
                const chosen = state.questions.filter((q) =>
                  selectedQuestionIds.includes(q.id),
                );
                if (chosen.length === 0) {
                  onNotify('حداقل یک سوال انتخاب کنید.');
                  return;
                }
                const parsedBonus = Number.parseFloat(
                  normalizeDigits(examAttendanceBonusText).replace(',', '.').trim(),
                );
                const bonus = Number.isFinite(parsedBonus) && parsedBonus > 0 ? parsedBonus : 0;
                setExamPdfBusy(true);
                try {
                  const { filename, bytes } = await exportExamPaperPdf(
                    {
                      examTitle: examTitle.trim() || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
                      universityName: universityName || 'دانشگاه حضرت معصومه (س)',
                      universityLogoSrc: universityLogoSrc || '/university-logo.png',
                      courseName: examCourseName.trim(),
                      major: examMajor.trim(),
                      professorName: examProfessor.trim(),
                      examDate: examDate.trim(),
                      duration: examDuration.trim(),
                      allowedItems: examAllowedItems.trim() || '-------',
                      instructionsTitle: examInstructionsTitle.trim(),
                      instructionsLines: examInstructionsText
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean),
                      attendanceBonusPoints: bonus,
                      autoScoringNote: examAutoScoringNote,
                      includeAnswerKey: false,
                      showAnswerLines: examShowLines,
                      showPoints: examShowPoints,
                    },
                    chosen,
                  );
                  setShowExamModal(false);
                  setPendingExamExport({
                    filename,
                    bytes,
                    mimeType: 'application/pdf',
                    extension: 'pdf',
                    description: 'فایل PDF برگه امتحان',
                    dialogTitle: 'ذخیره یا اشتراک‌گذاری برگه امتحان (PDF)',
                    successNote: 'فایل PDF برگه امتحان',
                    pickerId: 'estadyar-exam-export',
                    startIn: 'documents',
                  });
                } catch (err) {
                  onNotify(
                    err instanceof Error
                      ? `ساخت فایل PDF ناموفق بود: ${err.message}`
                      : 'ساخت فایل PDF ناموفق بود.',
                  );
                } finally {
                  setExamPdfBusy(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl text-[13px] font-bold bg-[var(--hb-primary)] text-white hover:bg-[var(--hb-primary-dark)] cursor-pointer inline-flex items-center gap-1 disabled:opacity-65"
            >
              {examPdfBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderDown className="w-4 h-4" />
              )}
              ذخیره PDF
            </button>
            <button
              type="button"
              disabled={examPdfBusy || examDocxBusy}
              onClick={async () => {
                const chosen = state.questions.filter((q) =>
                  selectedQuestionIds.includes(q.id),
                );
                if (chosen.length === 0) {
                  onNotify('حداقل یک سوال انتخاب کنید.');
                  return;
                }
                const parsedBonus = Number.parseFloat(
                  normalizeDigits(examAttendanceBonusText).replace(',', '.').trim(),
                );
                const bonus = Number.isFinite(parsedBonus) && parsedBonus > 0 ? parsedBonus : 0;
                setExamDocxBusy(true);
                try {
                  const { filename, bytes } = await exportExamPaperDocx(
                    {
                      examTitle: examTitle.trim() || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
                      universityName: universityName || 'دانشگاه حضرت معصومه (س)',
                      universityLogoSrc: universityLogoSrc || '/university-logo.png',
                      courseName: examCourseName.trim(),
                      major: examMajor.trim(),
                      professorName: examProfessor.trim(),
                      examDate: examDate.trim(),
                      duration: examDuration.trim(),
                      allowedItems: examAllowedItems.trim() || '-------',
                      instructionsTitle: examInstructionsTitle.trim(),
                      instructionsLines: examInstructionsText
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean),
                      attendanceBonusPoints: bonus,
                      autoScoringNote: examAutoScoringNote,
                      includeAnswerKey: false,
                      showAnswerLines: examShowLines,
                      showPoints: examShowPoints,
                    },
                    chosen,
                  );
                  setShowExamModal(false);
                  setPendingExamExport({
                    filename,
                    bytes,
                    mimeType:
                      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    extension: 'docx',
                    description: 'فایل Word برگه امتحان',
                    dialogTitle: 'ذخیره یا اشتراک‌گذاری برگه امتحان (Word)',
                    successNote: 'فایل Word برگه امتحان',
                    pickerId: 'estadyar-exam-export',
                    startIn: 'documents',
                  });
                } catch (err) {
                  onNotify(
                    err instanceof Error
                      ? `ساخت فایل Word ناموفق بود: ${err.message}`
                      : 'ساخت فایل Word ناموفق بود.',
                  );
                } finally {
                  setExamDocxBusy(false);
                }
              }}
              className="px-3 py-2 rounded-xl text-[13px] font-bold bg-[var(--hb-soft-3)] text-[var(--hb-primary-text)] hover:bg-[var(--hb-soft)] cursor-pointer inline-flex items-center gap-1 disabled:opacity-65"
            >
              {examDocxBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderDown className="w-4 h-4" />
              )}
              ذخیره Word
            </button>
            <button
              type="button"
              disabled={examPdfBusy || examDocxBusy}
              onClick={() => {
                const chosen = state.questions.filter((q) =>
                  selectedQuestionIds.includes(q.id),
                );
                if (chosen.length === 0) {
                  onNotify('حداقل یک سوال انتخاب کنید.');
                  return;
                }
                const parsedBonus = Number.parseFloat(
                  normalizeDigits(examAttendanceBonusText).replace(',', '.').trim(),
                );
                const bonus = Number.isFinite(parsedBonus) && parsedBonus > 0 ? parsedBonus : 0;
                const html = buildExamPaperHtml(
                  {
                    examTitle: examTitle.trim() || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
                    universityName: universityName || 'دانشگاه حضرت معصومه (س)',
                    universityLogoSrc: universityLogoSrc || '/university-logo.png',
                    courseName: examCourseName.trim(),
                    major: examMajor.trim(),
                    professorName: examProfessor.trim(),
                    examDate: examDate.trim(),
                    duration: examDuration.trim(),
                    allowedItems: examAllowedItems.trim() || '-------',
                    instructionsTitle: examInstructionsTitle.trim(),
                    instructionsLines: examInstructionsText
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                    attendanceBonusPoints: bonus,
                    autoScoringNote: examAutoScoringNote,
                    includeAnswerKey: false,
                    showAnswerLines: examShowLines,
                    showPoints: examShowPoints,
                  },
                  chosen,
                );
                const ok = triggerHtmlPrint(html);
                if (!ok) {
                  const cleanCourse = (examCourseName || 'sheet').trim().replace(/[:\\/*?"<>|\s]+/g, '-');
                  setPendingExamExport({
                    filename: `exam-${cleanCourse}-${persianDate(Date.now()).replace(/\//g, '-')}.html`,
                    bytes: utf8ToBytes(html),
                    mimeType: 'text/html;charset=utf-8',
                    extension: 'html',
                    description: 'فایل HTML برگه امتحان',
                    dialogTitle: 'ذخیره یا اشتراک‌گذاری برگه امتحان (HTML)',
                    successNote: 'فایل HTML برگه امتحان',
                    pickerId: 'estadyar-exam-export',
                    startIn: 'documents',
                  });
                } else {
                  onNotify('پنجره چاپ برگه امتحان باز شد.');
                }
                setShowExamModal(false);
              }}
              className="px-3 py-2 rounded-xl text-[13px] font-bold bg-white border border-slate-200 text-[#0F172A] hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
            >
              <Printer className="w-4 h-4 text-[var(--hb-primary)]" />
              چاپ
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-2.5">
          <div className="rounded-xl bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] p-2.5 flex items-center gap-3">
            <img
              src={universityLogoSrc || '/university-logo.png'}
              alt="لوگوی دانشگاه"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-[#0F172A] truncate">
                {universityName || 'دانشگاه حضرت معصومه (س)'}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {toPersianDigits(selectedQuestionIds.length)} سوال برای سربرگ رسمی انتخاب شده است
              </p>
            </div>
          </div>

          <input
            type="text"
            value={examTitle}
            onChange={(e) => setExamTitle(e.target.value)}
            placeholder="عنوان امتحان (مثلاً: امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵)"
            className="w-full h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={examCourseName}
              onChange={(e) => setExamCourseName(e.target.value)}
              placeholder="نام درس"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <input
              type="text"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              placeholder="تاریخ امتحان"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] tabular-nums focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <input
              type="text"
              value={examMajor}
              onChange={(e) => setExamMajor(e.target.value)}
              placeholder="رشته تحصیلی"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <input
              type="text"
              value={examProfessor}
              onChange={(e) => setExamProfessor(e.target.value)}
              placeholder="نام استاد"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <input
              type="text"
              value={examDuration}
              onChange={(e) => setExamDuration(e.target.value)}
              placeholder="مدت زمان آزمون"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <input
              type="text"
              value={examAllowedItems}
              onChange={(e) => setExamAllowedItems(e.target.value)}
              placeholder="وسایل مجاز برای آزمون"
              className="h-10 rounded-xl border border-slate-300 px-3 text-[13px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
          </div>

          <input
            type="text"
            inputMode="decimal"
            value={examAttendanceBonusText}
            onChange={(e) => setExamAttendanceBonusText(e.target.value)}
            placeholder="نمره حضور و فعالیت کلاسی (اختیاری — مثلاً ۲)"
            className="w-full h-10 rounded-xl border border-slate-300 px-3 text-[12.5px] tabular-nums focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <input
            type="text"
            value={examInstructionsTitle}
            onChange={(e) => setExamInstructionsTitle(e.target.value)}
            placeholder="تیتر نکات قبل از پاسخ"
            className="w-full h-9 rounded-xl border border-slate-300 px-3 text-[12px] focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <textarea
            rows={2}
            value={examInstructionsText}
            onChange={(e) => setExamInstructionsText(e.target.value)}
            placeholder="نکات و تذکرات (هر مورد در یک خط)"
            className="w-full rounded-xl border border-slate-300 p-2.5 text-[12px] leading-relaxed resize-y focus:outline-none focus:border-[var(--hb-primary)]"
          />

          <div className="flex flex-col gap-1.5 pt-0.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={examAutoScoringNote}
                onChange={(e) => setExamAutoScoringNote(e.target.checked)}
                className="w-4 h-4 accent-[var(--hb-primary)]"
              />
              درج خودکار خط بارم هر سوال و فعالیت کلاسی در نکات
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={examShowPoints}
                onChange={(e) => setExamShowPoints(e.target.checked)}
                className="w-4 h-4 accent-[var(--hb-primary)]"
              />
              نمایش بارم کنار هر سوال
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={examShowLines}
                onChange={(e) => setExamShowLines(e.target.checked)}
                className="w-4 h-4 accent-[var(--hb-primary)]"
              />
              افزودن خط پاسخ زیر سوالات تشریحی و کوتاه‌پاسخ
            </label>
          </div>
        </div>
      </ModalDialog>

      <SaveLocationModal
        file={pendingExamExport}
        onClose={() => setPendingExamExport(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
