import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderDown,
  ImagePlus,
  Loader2,
  Printer,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Course,
  MaterialsState,
  QuestionBankItem,
  QuestionDifficulty,
  QuestionKind,
} from '../types';
import {
  type DrawnExamQuestion,
  type ExamScoringMode,
  distributeEqualPoints,
  normalizeTopicKey,
  pickHybridExamQuestions,
  pickRandomExamQuestions,
  pickReplacementQuestion,
} from '../data/materialsStore';
import { utf8ToBytes } from '../utils/fileSave';
import { exportExamPaperDocx } from '../utils/examDocxExport';
import { exportExamPaperPdf } from '../utils/pdfExport';
import { normalizeDigits, persianDate, toPersianDigits } from '../utils/persian';
import {
  buildExamPaperHtml,
  DEFAULT_EXAM_INSTRUCTIONS_LINES,
  DEFAULT_EXAM_INSTRUCTIONS_TITLE,
  type ExamPaperConfig,
  triggerHtmlPrint,
} from '../utils/printTemplates';
import { DateField, JalaliDatePickerDialog } from './JalaliDatePicker';
import { type PendingExportFile, SaveLocationModal } from './SaveLocationModal';

interface ExamDesignerTabProps {
  courses: Course[];
  activeTerm?: string;
  professorName?: string;
  department?: string;
  universityName?: string;
  universityLogoSrc?: string;
  state: MaterialsState;
  initialCourseFilter?: string;
  onChange: (updater: (prev: MaterialsState) => MaterialsState) => void;
  onNotify: (msg: string) => void;
  onGoToQuestionBank: () => void;
  onOpenNewQuestion: () => void;
}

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

function parsePositiveFloat(raw: string, fallback: number): number {
  const cleaned = normalizeDigits(raw).replace(',', '.').trim();
  if (!cleaned) return fallback;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function parsePositiveInt(raw: string, fallback: number): number {
  const cleaned = normalizeDigits(raw).replace(/[^\d]/g, '').trim();
  if (!cleaned) return fallback;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function formatScore(value: number): string {
  return toPersianDigits(Math.round(value * 100) / 100);
}

async function compressHeaderImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن تصویر سربرگ ناموفق بود.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('فایل تصویر معتبر نیست.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر پشتیبانی نمی‌شود.'));
      img.onload = () => {
        const MAX_WIDTH = 1400;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        // White fill ensures transparent PNG headers print crisply as JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        resolve(compressed);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const ExamDesignerTab: React.FC<ExamDesignerTabProps> = ({
  courses,
  activeTerm,
  professorName,
  department,
  universityName,
  universityLogoSrc,
  state,
  initialCourseFilter = 'all',
  onChange,
  onNotify,
  onGoToQuestionBank,
  onOpenNewQuestion,
}) => {
  const headerInputRef = useRef<HTMLInputElement | null>(null);
  const [headerUploading, setHeaderUploading] = useState(false);
  const [useCustomHeader, setUseCustomHeader] = useState(Boolean(state.examHeaderDataUrl));

  // Random selection configuration
  const [courseFilter, setCourseFilter] = useState<string>(initialCourseFilter || 'all');
  const [examStructure, setExamStructure] = useState<'descriptive' | 'hybrid' | 'custom'>('descriptive');
  const [kindFilter, setKindFilter] = useState<'all' | QuestionKind>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuestionDifficulty>('all');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [questionCountText, setQuestionCountText] = useState<string>('5');
  const [descriptiveCountText, setDescriptiveCountText] = useState<string>('3');
  const [mcqCountText, setMcqCountText] = useState<string>('5');
  const [scoringMode, setScoringMode] = useState<ExamScoringMode>('equal');
  const [totalPointsText, setTotalPointsText] = useState<string>('20');
  const [attendanceBonusText, setAttendanceBonusText] = useState<string>('0');
  const [perQuestionPointsText, setPerQuestionPointsText] = useState<string>('2');
  const [descriptivePointsText, setDescriptivePointsText] = useState<string>('3');
  const [mcqPointsText, setMcqPointsText] = useState<string>('1');

  // Exam paper metadata (matches official university PDF form)
  const [examTitle, setExamTitle] = useState(
    activeTerm
      ? `امتحان پایان ${activeTerm}`
      : 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
  );
  const [examCourseName, setExamCourseName] = useState(() => {
    if (initialCourseFilter && initialCourseFilter !== 'all' && initialCourseFilter !== 'general') {
      return courses.find((c) => String(c.id) === initialCourseFilter)?.title ?? '';
    }
    if (courses.length === 1) return courses[0].title;
    return '';
  });
  const [examMajor, setExamMajor] = useState('عمومی معارف اسلامی');
  const [examProfessor, setExamProfessor] = useState(professorName || '');
  const [examDate, setExamDate] = useState(() => persianDate(Date.now()));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [examDuration, setExamDuration] = useState('۹۰ دقیقه');
  const [examAllowedItems, setExamAllowedItems] = useState('-------');
  const [instructionsTitle, setInstructionsTitle] = useState(DEFAULT_EXAM_INSTRUCTIONS_TITLE);
  const [instructionsText, setInstructionsText] = useState(
    DEFAULT_EXAM_INSTRUCTIONS_LINES.join('\n'),
  );
  const [autoScoringNote, setAutoScoringNote] = useState(true);
  const [showPoints, setShowPoints] = useState(false);
  const [showAnswerLines, setShowAnswerLines] = useState(false);
  const [showMetaSection, setShowMetaSection] = useState(true);

  // Drawn exam sheet preview state
  const [drawn, setDrawn] = useState<DrawnExamQuestion[]>([]);
  const [drawError, setDrawError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);
  const [pendingExport, setPendingExport] = useState<PendingExportFile | null>(null);

  useEffect(() => {
    if (state.examHeaderDataUrl) {
      setUseCustomHeader(true);
    }
  }, [state.examHeaderDataUrl]);

  useEffect(() => {
    if (professorName && !examProfessor) {
      setExamProfessor(professorName);
    }
  }, [professorName, examProfessor]);

  useEffect(() => {
    if (courseFilter !== 'all' && courseFilter !== 'general') {
      const found = courses.find((c) => String(c.id) === courseFilter);
      if (found) setExamCourseName(found.title);
    }
  }, [courseFilter, courses]);

  useEffect(() => {
    const onCloseModal = (ev: Event) => {
      if (pendingExport) {
        ev.preventDefault();
        setPendingExport(null);
      } else if (showDatePicker) {
        ev.preventDefault();
        setShowDatePicker(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [pendingExport, showDatePicker]);

  const courseNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of courses) map.set(c.id, c.title);
    return map;
  }, [courses]);

  const courseQuestionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let general = 0;
    for (const q of state.questions) {
      if (q.courseId) {
        const key = String(q.courseId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      } else {
        general += 1;
      }
    }
    return { counts, general };
  }, [state.questions]);

  const basePool = useMemo(() => {
    return state.questions.filter((q) => {
      if (courseFilter === 'general' && q.courseId) return false;
      if (
        courseFilter !== 'all' &&
        courseFilter !== 'general' &&
        String(q.courseId ?? '') !== courseFilter
      ) {
        return false;
      }
      if (examStructure === 'descriptive' && q.kind !== 'descriptive') return false;
      if (examStructure === 'hybrid' && q.kind !== 'descriptive' && q.kind !== 'mcq') return false;
      if (examStructure === 'custom' && kindFilter !== 'all' && q.kind !== kindFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [state.questions, courseFilter, examStructure, kindFilter, difficultyFilter]);

  const availableTopics = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const q of basePool) {
      const raw = q.topic?.trim();
      const key = normalizeTopicKey(raw);
      if (!key || !raw) continue;
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { key, label: raw, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'fa'));
  }, [basePool]);

  useEffect(() => {
    if (selectedTopics.length === 0) return;
    const validKeys = new Set(availableTopics.map((t) => t.key));
    const pruned = selectedTopics.filter((k) => validKeys.has(k));
    if (pruned.length !== selectedTopics.length) {
      setSelectedTopics(pruned);
    }
  }, [availableTopics, selectedTopics]);

  const matchingPool = useMemo(() => {
    if (selectedTopics.length === 0) return basePool;
    const chosen = new Set(selectedTopics);
    return basePool.filter((q) => chosen.has(normalizeTopicKey(q.topic)));
  }, [basePool, selectedTopics]);

  const descriptivePool = useMemo(
    () => matchingPool.filter((q) => q.kind === 'descriptive'),
    [matchingPool],
  );
  const mcqPool = useMemo(
    () => matchingPool.filter((q) => q.kind === 'mcq'),
    [matchingPool],
  );

  const drawnTopicSummary = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const row of drawn) {
      const raw = row.question.topic?.trim();
      const key = normalizeTopicKey(raw);
      if (!key || !raw) continue;
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { label: raw, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'fa'));
  }, [drawn]);

  const drawnKindCounts = useMemo(() => {
    let desc = 0;
    let mcq = 0;
    for (const row of drawn) {
      if (row.question.kind === 'descriptive') desc += 1;
      else if (row.question.kind === 'mcq') mcq += 1;
    }
    return { desc, mcq };
  }, [drawn]);

  const requestedCount = parsePositiveInt(questionCountText, 0);
  const requestedDescCount = parsePositiveInt(descriptiveCountText, 0);
  const requestedMcqCount = parsePositiveInt(mcqCountText, 0);
  const targetTotalPoints = parsePositiveFloat(totalPointsText, 20);
  const attendanceBonusPoints = parsePositiveFloat(attendanceBonusText, 0);
  const targetQuestionsTotal = Math.max(0, Math.round((targetTotalPoints - attendanceBonusPoints) * 100) / 100);
  const perQuestionPoints = parsePositiveFloat(perQuestionPointsText, 2);
  const descriptivePoints = parsePositiveFloat(descriptivePointsText, 3);
  const mcqPoints = parsePositiveFloat(mcqPointsText, 1);

  const effectiveDescPreview = Math.min(requestedDescCount, descriptivePool.length);
  const effectiveMcqPreview = Math.min(requestedMcqCount, mcqPool.length);
  const effectivePreviewCount =
    examStructure === 'hybrid'
      ? effectiveDescPreview + effectiveMcqPreview
      : Math.min(requestedCount, matchingPool.length);
  const equalPerQuestionHint =
    effectivePreviewCount > 0 && targetQuestionsTotal > 0
      ? Math.round((targetQuestionsTotal / effectivePreviewCount) * 100) / 100
      : 0;
  const computedTotalFromPerQuestion =
    effectivePreviewCount > 0
      ? examStructure === 'hybrid'
        ? Math.round(
            (effectiveDescPreview * descriptivePoints +
              effectiveMcqPreview * mcqPoints +
              attendanceBonusPoints) *
              100,
          ) / 100
        : Math.round((effectivePreviewCount * perQuestionPoints + attendanceBonusPoints) * 100) / 100
      : 0;

  const drawnTotalPoints = useMemo(() => {
    const sum = drawn.reduce((acc, row) => acc + (Number.isFinite(row.points) ? row.points : 0), 0);
    return Math.round(sum * 100) / 100;
  }, [drawn]);
  const drawnGrandTotal = Math.round((drawnTotalPoints + attendanceBonusPoints) * 100) / 100;

  const expectedPerQuestionTotal =
    examStructure === 'hybrid'
      ? drawn.reduce(
          (acc, row) => acc + (row.question.kind === 'mcq' ? mcqPoints : descriptivePoints),
          0,
        )
      : drawn.length * perQuestionPoints;

  const pointsMismatch =
    drawn.length > 0 &&
    scoringMode !== 'bank' &&
    Math.abs(
      drawnTotalPoints -
        (scoringMode === 'equal' ? targetQuestionsTotal : expectedPerQuestionTotal),
    ) > 0.01;

  const handleHeaderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('لطفاً یک فایل تصویری (PNG یا JPG) برای سربرگ انتخاب کنید.');
      return;
    }
    setHeaderUploading(true);
    try {
      const dataUrl = await compressHeaderImage(file);
      onChange((prev) => ({
        ...prev,
        examHeaderDataUrl: dataUrl,
        examHeaderName: file.name,
      }));
      setUseCustomHeader(true);
      onNotify('سربرگ امتحان با موفقیت ذخیره شد.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ذخیره تصویر سربرگ ناموفق بود.');
    } finally {
      setHeaderUploading(false);
    }
  };

  const handleRemoveHeader = () => {
    onChange((prev) => ({
      ...prev,
      examHeaderDataUrl: undefined,
      examHeaderName: undefined,
    }));
    setUseCustomHeader(false);
    onNotify('سربرگ سفارشی حذف شد.');
  };

  const handleDrawQuestions = () => {
    setDrawError('');
    let picked: DrawnExamQuestion[] = [];

    if (examStructure === 'hybrid') {
      if (requestedDescCount <= 0 && requestedMcqCount <= 0) {
        setDrawError('تعداد سوالات تشریحی یا چهارگزینه‌ای را وارد کنید.');
        return;
      }
      if (requestedDescCount > descriptivePool.length) {
        setDrawError(
          `در این فیلتر فقط ${toPersianDigits(descriptivePool.length)} سوال تشریحی موجود است.`,
        );
        return;
      }
      if (requestedMcqCount > mcqPool.length) {
        setDrawError(
          `در این فیلتر فقط ${toPersianDigits(mcqPool.length)} سوال چهارگزینه‌ای موجود است.`,
        );
        return;
      }
      picked = pickHybridExamQuestions(
        descriptivePool,
        requestedDescCount,
        mcqPool,
        requestedMcqCount,
        {
          scoringMode,
          totalPoints: targetQuestionsTotal,
          descriptivePoints,
          mcqPoints,
        },
      );
    } else {
      if (matchingPool.length === 0) {
        setDrawError(
          examStructure === 'descriptive'
            ? 'با این فیلترها سوال تشریحی در مخزن موجود نیست.'
            : 'با این فیلترها سوالی در مخزن موجود نیست.',
        );
        return;
      }
      if (requestedCount <= 0) {
        setDrawError('تعداد سوال مورد نظر را وارد کنید (حداقل ۱).');
        return;
      }
      if (requestedCount > matchingPool.length) {
        setDrawError(
          `در این فیلتر فقط ${toPersianDigits(matchingPool.length)} سوال موجود است. تعداد سوال را کاهش دهید یا فیلترها را بازتر کنید.`,
        );
        return;
      }
      picked = pickRandomExamQuestions(matchingPool, requestedCount, {
        scoringMode,
        totalPoints: targetQuestionsTotal,
        perQuestionPoints,
      });
    }

    setDrawn(picked);

    if (!examCourseName.trim()) {
      if (courseFilter !== 'all' && courseFilter !== 'general') {
        setExamCourseName(courseNameMap.get(Number(courseFilter)) ?? '');
      } else {
        const pickedCourseIds = Array.from(
          new Set(picked.map((r) => r.question.courseId).filter((id): id is number => Boolean(id))),
        );
        if (pickedCourseIds.length === 1) {
          setExamCourseName(courseNameMap.get(pickedCourseIds[0]) ?? '');
        }
      }
    }

    const distinctDrawnTopics = new Set(
      picked.map((r) => normalizeTopicKey(r.question.topic)).filter(Boolean),
    ).size;

    if (examStructure === 'hybrid') {
      const dCount = picked.filter((r) => r.question.kind === 'descriptive').length;
      const mCount = picked.filter((r) => r.question.kind === 'mcq').length;
      onNotify(
        `برگه ترکیبی (${toPersianDigits(dCount)} تشریحی + ${toPersianDigits(mCount)} چهارگزینه‌ای)${
          distinctDrawnTopics > 1 ? ` با توزیع متعادل در ${toPersianDigits(distinctDrawnTopics)} مبحث` : ''
        } طراحی شد.`,
      );
    } else {
      onNotify(
        distinctDrawnTopics > 1
          ? `${toPersianDigits(picked.length)} سوال به‌صورت متعادل بین ${toPersianDigits(distinctDrawnTopics)} مبحث طراحی شد.`
          : `${toPersianDigits(picked.length)} سوال به‌صورت تصادفی طراحی شد.`,
      );
    }
  };

  const handleRedistributeEqual = () => {
    if (drawn.length === 0) return;
    const shares = distributeEqualPoints(drawn.length, targetQuestionsTotal);
    setDrawn((prev) => prev.map((row, idx) => ({ ...row, points: shares[idx] ?? 0 })));
    onNotify(`بارم ${formatScore(targetQuestionsTotal)} نمره به‌صورت مساوی بین سوالات تقسیم شد.`);
  };

  const handleReplaceRow = (index: number) => {
    const usedIds = new Set(drawn.map((d) => d.question.id));
    const currentRow = drawn[index];
    const poolForReplace =
      examStructure === 'hybrid' && currentRow
        ? matchingPool.filter((q) => q.kind === currentRow.question.kind)
        : matchingPool;
    const remainingTopics = drawn
      .filter((_, idx) => idx !== index && (examStructure !== 'hybrid' || dMatchesKind(idx, currentRow?.question.kind)))
      .map((d) => d.question.topic ?? '')
      .filter(Boolean);
    function dMatchesKind(idx: number, kind?: QuestionKind) {
      return !kind || drawn[idx]?.question.kind === kind;
    }
    const replacement = pickReplacementQuestion(
      poolForReplace,
      usedIds,
      currentRow?.question.topic,
      remainingTopics,
    );
    if (!replacement) {
      onNotify('سوال جایگزین دیگری در مخزن با این فیلترها باقی نمانده است.');
      return;
    }
    setDrawn((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, question: replacement } : row)),
    );
    onNotify(`سوال ${toPersianDigits(index + 1)} با یک سوال تصادفی دیگر جایگزین شد.`);
  };

  const handleMoveRow = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= drawn.length) return;
    setDrawn((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleRemoveRow = (index: number) => {
    setDrawn((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateRowPoints = (index: number, raw: string) => {
    const val = parsePositiveFloat(raw, 0);
    setDrawn((prev) => prev.map((row, idx) => (idx === index ? { ...row, points: val } : row)));
  };

  const getExamPayload = (): { config: ExamPaperConfig; questions: QuestionBankItem[] } => {
    const preparedQuestions: QuestionBankItem[] = drawn.map((row) => ({
      ...row.question,
      points: row.points,
    }));
    const config: ExamPaperConfig = {
      examTitle: examTitle.trim() || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
      universityName: universityName || 'دانشگاه حضرت معصومه (س)',
      universityLogoSrc: universityLogoSrc || '/university-logo.png',
      customHeaderImageUrl: useCustomHeader ? state.examHeaderDataUrl : undefined,
      courseName: examCourseName.trim(),
      major: examMajor.trim(),
      professorName: examProfessor.trim(),
      examDate: examDate.trim(),
      duration: examDuration.trim(),
      allowedItems: examAllowedItems.trim() || '-------',
      instructionsTitle: instructionsTitle.trim(),
      instructionsLines: instructionsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      attendanceBonusPoints,
      autoScoringNote,
      includeAnswerKey: false,
      showAnswerLines,
      showPoints,
    };
    return { config, questions: preparedQuestions };
  };

  const handleSaveDocxWithLocation = async () => {
    if (drawn.length === 0) {
      onNotify('ابتدا سوالات برگه امتحان را طراحی کنید.');
      return;
    }
    if (docxBusy) return;
    setDocxBusy(true);
    try {
      const { config, questions } = getExamPayload();
      const { filename, bytes } = await exportExamPaperDocx(config, questions);
      setPendingExport({
        filename,
        bytes,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
      setDocxBusy(false);
    }
  };

  const handleSavePdfWithLocation = async () => {
    if (drawn.length === 0) {
      onNotify('ابتدا سوالات برگه امتحان را طراحی کنید.');
      return;
    }
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const { config, questions } = getExamPayload();
      const { filename, bytes } = await exportExamPaperPdf(config, questions);
      setPendingExport({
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
      setPdfBusy(false);
    }
  };

  const handleSaveHtmlWithLocation = () => {
    if (drawn.length === 0) {
      onNotify('ابتدا سوالات برگه امتحان را طراحی کنید.');
      return;
    }
    const { config, questions } = getExamPayload();
    const html = buildExamPaperHtml(config, questions);
    const cleanCourse = (examCourseName || 'designed').trim().replace(/[:\\/*?"<>|\s]+/g, '-');
    setPendingExport({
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
  };

  const handlePrintExam = () => {
    if (drawn.length === 0) {
      onNotify('ابتدا سوالات برگه امتحان را طراحی کنید.');
      return;
    }
    const { config, questions } = getExamPayload();
    const html = buildExamPaperHtml(config, questions);
    const ok = triggerHtmlPrint(html);
    if (!ok) {
      handleSaveHtmlWithLocation();
    } else {
      onNotify('پنجره پیش‌نمایش و چاپ برگه امتحان باز شد.');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Hidden image uploader */}
      <input
        ref={headerInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleHeaderUpload(e)}
      />

      {/* 1. Custom Exam Header Upload */}
      <section className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col gap-2.5 shadow-[0_1px_8px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-slate-100">
              سربرگ امتحان
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              تصویر سربرگ دلخواه خود را آپلود کنید تا سوالات روی آن طراحی شوند.
            </p>
          </div>
          <button
            type="button"
            disabled={headerUploading}
            onClick={() => headerInputRef.current?.click()}
            className="h-[36px] px-3 rounded-[11px] bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] text-[var(--hb-primary-text)] text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-60"
          >
            <ImagePlus className="w-4 h-4" />
            <span>{headerUploading ? 'در حال ذخیره...' : state.examHeaderDataUrl ? 'تعویض' : 'آپلود سربرگ'}</span>
          </button>
        </div>

        {state.examHeaderDataUrl ? (
          <div className="flex flex-col gap-2">
            <div className="relative rounded-[14px] overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
              <img
                src={state.examHeaderDataUrl}
                alt="پیش‌نمایش سربرگ امتحان"
                className="w-full max-h-[120px] object-contain mx-auto bg-white"
              />
              <button
                type="button"
                aria-label="حذف سربرگ سفارشی"
                onClick={handleRemoveHeader}
                className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomHeader}
                  onChange={(e) => setUseCustomHeader(e.target.checked)}
                  className="w-4 h-4 accent-[var(--hb-primary)]"
                />
                <span>استفاده از سربرگ آپلودشده در برگه امتحان</span>
              </label>
              {state.examHeaderName && (
                <span className="text-[11px] text-slate-400 truncate max-w-[120px]" dir="ltr">
                  {state.examHeaderName}
                </span>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={headerUploading}
            onClick={() => headerInputRef.current?.click()}
            className="w-full py-4 px-3 rounded-[14px] border border-dashed border-[var(--hb-soft-ring)] bg-[var(--hb-soft-4)] hover:bg-[var(--hb-soft-3)] text-[var(--hb-primary-text)] flex flex-col items-center justify-center gap-1 cursor-pointer transition"
          >
            <ImagePlus className="w-5 h-5" />
            <span className="text-[12.5px] font-bold">
              انتخاب تصویر سربرگ (JPG یا PNG)
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              اختیاری — در صورت عدم انتخاب از سربرگ پیش‌فرض دانشگاه استفاده می‌شود
            </span>
          </button>
        )}
      </section>

      {/* 2. Random Selection & Scoring Configuration */}
      <section className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col gap-3 shadow-[0_1px_8px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-slate-100">
            تنظیمات انتخاب تصادفی و بارم
          </h3>
          <span className="text-[11.5px] font-bold text-[var(--hb-primary-text)] tabular-nums">
            {toPersianDigits(matchingPool.length)} سوال موجود
          </span>
        </div>

        {state.questions.length === 0 ? (
          <div className="rounded-[14px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 px-3.5 py-4 flex flex-col items-center text-center gap-2">
            <p className="text-[13px] font-bold text-[#0F172A] dark:text-slate-100">
              مخزن سوالات هنوز خالی است
            </p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              ابتدا سوالات درس را در مخزن سوال وارد کنید تا برگه به‌صورت تصادفی از میان آن‌ها ساخته شود.
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={onOpenNewQuestion}
                className="h-[38px] px-4 rounded-[11px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[12.5px] font-bold cursor-pointer transition"
              >
                افزودن سوال
              </button>
              <button
                type="button"
                onClick={onGoToQuestionBank}
                className="h-[38px] px-4 rounded-[11px] bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[12.5px] font-bold cursor-pointer transition"
              >
                مشاهده مخزن
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Course picker */}
            <div className="flex flex-col gap-1">
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                منبع سوالات (درس)
              </label>
              <select
                value={courseFilter}
                onChange={(e) => {
                  setCourseFilter(e.target.value);
                  setDrawError('');
                }}
                className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13px] font-semibold text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
              >
                <option value="all">
                  همه درس‌ها ({toPersianDigits(state.questions.length)} سوال)
                </option>
                {courseQuestionCounts.general > 0 && (
                  <option value="general">
                    عمومی ({toPersianDigits(courseQuestionCounts.general)} سوال)
                  </option>
                )}
                {courses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.title} ({toPersianDigits(courseQuestionCounts.counts.get(String(c.id)) ?? 0)} سوال)
                  </option>
                ))}
              </select>
            </div>

            {/* Exam Structure Mode */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                ساختار سوالات امتحان
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    ['descriptive', 'تشریحی'],
                    ['hybrid', 'ترکیبی (تشریحی+تستی)'],
                    ['custom', 'سایر انواع'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setExamStructure(mode);
                      setDrawError('');
                    }}
                    className={`h-[34px] px-1 rounded-[9px] text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      examStructure === mode
                        ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Kind (only in custom mode) & Difficulty filter */}
            <div className={`grid gap-2 ${examStructure === 'custom' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {examStructure === 'custom' && (
                <div className="flex flex-col gap-1">
                  <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                    نوع سوال
                  </label>
                  <select
                    value={kindFilter}
                    onChange={(e) => {
                      setKindFilter(e.target.value as 'all' | QuestionKind);
                      setDrawError('');
                    }}
                    className="h-[40px] px-2.5 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                  >
                    <option value="all">همه انواع</option>
                    <option value="descriptive">تشریحی</option>
                    <option value="mcq">چندگزینه‌ای</option>
                    <option value="short">کوتاه‌پاسخ</option>
                    <option value="truefalse">صحیح / غلط</option>
                  </select>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                  سطح سختی
                </label>
                <select
                  value={difficultyFilter}
                  onChange={(e) => {
                    setDifficultyFilter(e.target.value as 'all' | QuestionDifficulty);
                    setDrawError('');
                  }}
                  className="h-[40px] px-2.5 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                >
                  <option value="all">همه سطوح</option>
                  <option value="easy">آسان</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">سخت</option>
                </select>
              </div>
            </div>

            {/* Chapters / Topics balanced filter (only shown when questions have topics) */}
            {availableTopics.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                    فصل / مبحث (توزیع متعادل)
                  </label>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {selectedTopics.length === 0
                      ? 'توزیع استاندارد بین همه مباحث'
                      : `${toPersianDigits(selectedTopics.length)} مبحث انتخاب شده`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTopics([]);
                      setDrawError('');
                    }}
                    className={`h-[30px] px-2.5 rounded-full border text-[11.5px] font-bold transition cursor-pointer ${
                      selectedTopics.length === 0
                        ? 'bg-[var(--hb-primary)] text-white border-[var(--hb-primary)]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    همه مباحث
                  </button>
                  {availableTopics.map((topic) => {
                    const active = selectedTopics.includes(topic.key);
                    return (
                      <button
                        key={topic.key}
                        type="button"
                        onClick={() => {
                          setSelectedTopics((prev) =>
                            prev.includes(topic.key)
                              ? prev.filter((k) => k !== topic.key)
                              : [...prev, topic.key],
                          );
                          setDrawError('');
                        }}
                        className={`h-[30px] px-2.5 rounded-full border text-[11.5px] font-bold inline-flex items-center gap-1 tabular-nums transition cursor-pointer ${
                          active
                            ? 'bg-[var(--hb-soft)] text-[var(--hb-primary-text)] border-[var(--hb-primary)]'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{topic.label}</span>
                        <span className="opacity-70">({toPersianDigits(topic.count)})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scoring Mode */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                نحوه محاسبه بارم
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    ['equal', 'بارم مساوی'],
                    ['perQuestion', 'نمره هر سوال'],
                    ['bank', 'بارم مخزن'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScoringMode(mode)}
                    className={`h-[34px] rounded-[9px] text-[12px] font-bold transition cursor-pointer ${
                      scoringMode === mode
                        ? 'bg-white dark:bg-slate-900 text-[var(--hb-primary-text)] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Count & Points inputs */}
            {examStructure === 'hybrid' ? (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between gap-1">
                      <span>تعداد تشریحی</span>
                      <span className="text-[10.5px] text-slate-400 tabular-nums">
                        موجود: {toPersianDigits(descriptivePool.length)}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={descriptiveCountText}
                      onChange={(e) => {
                        setDescriptiveCountText(e.target.value);
                        setDrawError('');
                      }}
                      placeholder={`حداکثر ${toPersianDigits(descriptivePool.length)}`}
                      className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between gap-1">
                      <span>تعداد چهارگزینه‌ای</span>
                      <span className="text-[10.5px] text-slate-400 tabular-nums">
                        موجود: {toPersianDigits(mcqPool.length)}
                      </span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={mcqCountText}
                      onChange={(e) => {
                        setMcqCountText(e.target.value);
                        setDrawError('');
                      }}
                      placeholder={`حداکثر ${toPersianDigits(mcqPool.length)}`}
                      className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                </div>

                {scoringMode === 'equal' ? (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                      بارم کل امتحان
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={totalPointsText}
                      onChange={(e) => setTotalPointsText(e.target.value)}
                      placeholder="مثلاً ۲۰"
                      className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                ) : scoringMode === 'perQuestion' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                        نمره هر تشریحی
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={descriptivePointsText}
                        onChange={(e) => setDescriptivePointsText(e.target.value)}
                        placeholder="مثلاً ۳"
                        className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                        نمره هر چهارگزینه‌ای
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={mcqPointsText}
                        onChange={(e) => setMcqPointsText(e.target.value)}
                        placeholder="مثلاً ۱"
                        className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-[40px] px-3 rounded-[12px] bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] flex items-center justify-center text-[11.5px] font-bold text-[var(--hb-primary-text)] text-center">
                    بارم ذخیره‌شده هر سوال از مخزن استفاده می‌شود
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                    تعداد سوال برگه
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={questionCountText}
                    onChange={(e) => {
                      setQuestionCountText(e.target.value);
                      setDrawError('');
                    }}
                    placeholder={`حداکثر ${toPersianDigits(matchingPool.length)}`}
                    className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                  />
                </div>

                {scoringMode === 'equal' ? (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                      بارم کل امتحان
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={totalPointsText}
                      onChange={(e) => setTotalPointsText(e.target.value)}
                      placeholder="مثلاً ۲۰"
                      className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                ) : scoringMode === 'perQuestion' ? (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                      نمره هر سوال
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={perQuestionPointsText}
                      onChange={(e) => setPerQuestionPointsText(e.target.value)}
                      placeholder="مثلاً ۲"
                      className="h-[42px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13.5px] font-bold text-center tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-1 justify-end">
                    <div className="h-[42px] px-3 rounded-[12px] bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] flex items-center justify-center text-[11.5px] font-bold text-[var(--hb-primary-text)] text-center">
                      بارم ذخیره‌شده هر سوال
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Attendance & class activity bonus */}
            <div className="flex flex-col gap-1">
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                نمره حضور و فعالیت کلاسی (اختیاری)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={attendanceBonusText}
                onChange={(e) => setAttendanceBonusText(e.target.value)}
                placeholder="مثلاً ۲ (در صورت صفر، درج نمی‌شود)"
                className="h-[40px] px-3 rounded-[12px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[13px] font-bold tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
              />
            </div>

            {/* Live summary hint */}
            {scoringMode === 'equal' && effectivePreviewCount > 0 && targetQuestionsTotal > 0 && (
              <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {examStructure === 'hybrid'
                  ? `${toPersianDigits(effectiveDescPreview)} تشریحی + ${toPersianDigits(effectiveMcqPreview)} چهارگزینه‌ای (${toPersianDigits(effectivePreviewCount)} سوال)`
                  : `${toPersianDigits(effectivePreviewCount)} سوال`}{' '}
                × <strong className="text-[var(--hb-primary-text)]">{formatScore(equalPerQuestionHint)}</strong> نمره
                {attendanceBonusPoints > 0 ? ` + ${formatScore(attendanceBonusPoints)} نمره حضور و فعالیت` : ''} ={' '}
                <strong className="text-[var(--hb-primary-text)]">{formatScore(targetTotalPoints)}</strong> نمره
              </p>
            )}
            {scoringMode === 'perQuestion' && effectivePreviewCount > 0 && (
              <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {examStructure === 'hybrid'
                  ? `(${toPersianDigits(effectiveDescPreview)}×${formatScore(descriptivePoints)} + ${toPersianDigits(effectiveMcqPreview)}×${formatScore(mcqPoints)})${attendanceBonusPoints > 0 ? ` + ${formatScore(attendanceBonusPoints)}` : ''} = `
                  : `جمع بارم امتحان${attendanceBonusPoints > 0 ? ' (با حضور و فعالیت)' : ''}: `}
                <strong className="text-[var(--hb-primary-text)]">{formatScore(computedTotalFromPerQuestion)}</strong> نمره
              </p>
            )}

            {drawError && (
              <p className="rounded-[12px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/35 px-3 py-2 text-[12px] font-semibold text-rose-700 dark:text-rose-200">
                {drawError}
              </p>
            )}
          </>
        )}
      </section>

      {/* 3. Collapsible Exam Metadata */}
      <section className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-[0_1px_8px_rgba(15,23,42,0.03)]">
        <button
          type="button"
          onClick={() => setShowMetaSection((v) => !v)}
          className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-right cursor-pointer"
        >
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-slate-100">
              مشخصات و نکات برگه امتحان
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {examCourseName || 'نام درس'} · {examDate} · {examDuration}
            </p>
          </div>
          {showMetaSection ? (
            <ChevronUp className="w-4.5 h-4.5 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4.5 h-4.5 text-slate-500 shrink-0" />
          )}
        </button>

        {showMetaSection && (
          <div className="px-3.5 pb-3.5 pt-1 flex flex-col gap-2 border-t border-slate-100 dark:border-slate-800">
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="عنوان امتحان (مثلاً: امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵)"
              className="w-full h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                list="exam-designer-course-list"
                value={examCourseName}
                onChange={(e) => setExamCourseName(e.target.value)}
                placeholder="نام درس"
                className="h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
              <datalist id="exam-designer-course-list">
                {courses.map((c) => (
                  <option key={c.id} value={c.title} />
                ))}
                {department?.trim() && <option value={department.trim()} />}
              </datalist>
              <input
                type="text"
                value={examMajor}
                onChange={(e) => setExamMajor(e.target.value)}
                placeholder="رشته تحصیلی (مثلاً عمومی معارف اسلامی)"
                className="h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
              <input
                type="text"
                value={examProfessor}
                onChange={(e) => setExamProfessor(e.target.value)}
                placeholder="نام استاد"
                className="h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
              <DateField
                label="تاریخ امتحان"
                value={examDate}
                onClick={() => setShowDatePicker(true)}
              />
              <input
                type="text"
                value={examDuration}
                onChange={(e) => setExamDuration(e.target.value)}
                placeholder="مدت زمان آزمون (مثلاً ۹۰ دقیقه)"
                className="h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
              <input
                type="text"
                value={examAllowedItems}
                onChange={(e) => setExamAllowedItems(e.target.value)}
                placeholder="وسایل مجاز برای آزمون"
                className="h-[40px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12.5px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300">
                تیتر نکات قبل از پاسخ
              </label>
              <input
                type="text"
                value={instructionsTitle}
                onChange={(e) => setInstructionsTitle(e.target.value)}
                placeholder="با سلام لطفا قبل از پاسخ به سوال ها..."
                className="w-full h-[38px] rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[12px] focus:outline-none focus:border-[var(--hb-primary)]"
              />
              <label className="text-[11.5px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                نکات و تذکرات (هر مورد در یک خط)
              </label>
              <textarea
                rows={3}
                value={instructionsText}
                onChange={(e) => setInstructionsText(e.target.value)}
                placeholder="هر تذکر در یک خط..."
                className="w-full rounded-[11px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-[12px] leading-relaxed resize-y focus:outline-none focus:border-[var(--hb-primary)]"
              />
            </div>

            <div className="flex flex-col gap-1.5 pt-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScoringNote}
                  onChange={(e) => setAutoScoringNote(e.target.checked)}
                  className="w-4 h-4 accent-[var(--hb-primary)]"
                />
                درج خودکار خط بارم هر سوال و فعالیت کلاسی در نکات
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPoints}
                  onChange={(e) => setShowPoints(e.target.checked)}
                  className="w-4 h-4 accent-[var(--hb-primary)]"
                />
                نمایش بارم کنار هر سوال
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnswerLines}
                  onChange={(e) => setShowAnswerLines(e.target.checked)}
                  className="w-4 h-4 accent-[var(--hb-primary)]"
                />
                افزودن خط پاسخ زیر سوالات تشریحی و کوتاه‌پاسخ
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Primary Draw / Reshuffle CTA */}
      {state.questions.length > 0 && (
        <button
          type="button"
          onClick={handleDrawQuestions}
          className="w-full h-[48px] rounded-[15px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.38)] active:scale-[0.99] transition cursor-pointer"
        >
          <Shuffle className="w-4.5 h-4.5" />
          <span>{drawn.length > 0 ? 'قرعه‌کشی جدید سوالات' : 'طراحی تصادفی برگه سوال'}</span>
        </button>
      )}

      {/* 4. Drawn Exam Preview */}
      {drawn.length > 0 && (
        <section className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 flex flex-col gap-3 shadow-[0_1px_8px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums flex items-center gap-1.5 flex-wrap">
              <span>سوالات انتخاب‌شده ({toPersianDigits(drawn.length)})</span>
              {drawnKindCounts.desc > 0 && drawnKindCounts.mcq > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[11px] font-bold">
                  {toPersianDigits(drawnKindCounts.desc)} تشریحی + {toPersianDigits(drawnKindCounts.mcq)} چهارگزینه‌ای
                </span>
              )}
            </h3>
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-[12px] font-bold tabular-nums ${
                pointsMismatch
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-[var(--hb-soft)] text-[var(--hb-primary-text)]'
              }`}
            >
              {pointsMismatch ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                جمع بارم: {formatScore(drawnGrandTotal)}
                {scoringMode === 'equal' && targetTotalPoints > 0
                  ? ` از ${formatScore(targetTotalPoints)}`
                  : ''}{' '}
                نمره
                {attendanceBonusPoints > 0
                  ? ` (${formatScore(drawnTotalPoints)} + ${formatScore(attendanceBonusPoints)})`
                  : ''}
              </span>
            </div>
          </div>

          {drawnTopicSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 px-2.5 py-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 ml-1">
                توزیع مباحث:
              </span>
              {drawnTopicSummary.map((t) => (
                <span
                  key={t.label}
                  className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-[#0F172A] dark:text-slate-200 tabular-nums"
                >
                  {t.label}: {toPersianDigits(t.count)}
                </span>
              ))}
            </div>
          )}

          {scoringMode === 'equal' && pointsMismatch && (
            <button
              type="button"
              onClick={handleRedistributeEqual}
              className="self-start text-[11.5px] font-bold text-[var(--hb-primary-text)] hover:underline cursor-pointer"
            >
              تقسیم دوباره مساوی {formatScore(targetQuestionsTotal)} نمره بین سوالات
            </button>
          )}

          <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {drawn.map((row, idx) => (
              <div key={`${row.question.id}-${idx}`} className="py-2.5 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-extrabold text-[var(--hb-primary-text)]">
                        سوال {toPersianDigits(idx + 1)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{QUESTION_KIND_LABEL[row.question.kind]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DIFFICULTY_LABEL[row.question.difficulty]}</span>
                      {row.question.topic?.trim() && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[10.5px] font-bold">
                            {row.question.topic.trim()}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[13px] font-semibold text-[#0F172A] dark:text-slate-100 leading-relaxed mt-0.5 line-clamp-3">
                      {row.question.prompt}
                    </p>
                  </div>

                  {/* Inline point editor */}
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`نمره سوال ${idx + 1}`}
                      value={String(row.points)}
                      onChange={(e) => handleUpdateRowPoints(idx, e.target.value)}
                      className="w-[54px] h-[34px] rounded-[9px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-[12.5px] font-bold tabular-nums text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[var(--hb-primary)]"
                    />
                    <span className="text-[11px] text-slate-500">نمره</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    aria-label="بالا"
                    disabled={idx === 0}
                    onClick={() => handleMoveRow(idx, -1)}
                    className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="پایین"
                    disabled={idx === drawn.length - 1}
                    onClick={() => handleMoveRow(idx, 1)}
                    className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReplaceRow(idx)}
                    className="h-8 px-2.5 rounded-lg bg-[var(--hb-soft-3)] hover:bg-[var(--hb-soft)] text-[var(--hb-primary-text)] text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>تعویض</span>
                  </button>
                  <button
                    type="button"
                    aria-label="حذف از برگه"
                    onClick={() => handleRemoveRow(idx)}
                    className="w-8 h-8 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-500 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 pt-1.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pdfBusy || docxBusy}
                onClick={() => void handleSavePdfWithLocation()}
                className="h-[46px] rounded-[13px] bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-65 shadow-[0_6px_16px_-6px_rgba(15,23,42,0.3)]"
              >
                {pdfBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderDown className="w-4 h-4" />
                )}
                <span>{pdfBusy ? 'ساخت PDF...' : 'ذخیره PDF'}</span>
              </button>
              <button
                type="button"
                disabled={pdfBusy || docxBusy}
                onClick={() => void handleSaveDocxWithLocation()}
                className="h-[46px] rounded-[13px] bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-65"
              >
                {docxBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderDown className="w-4 h-4" />
                )}
                <span>{docxBusy ? 'ساخت Word...' : 'ذخیره Word (.docx)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveHtmlWithLocation}
                className="h-[40px] rounded-[12px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-100 text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <FolderDown className="w-3.5 h-3.5" />
                <span>ذخیره HTML</span>
              </button>
              <button
                type="button"
                onClick={handlePrintExam}
                className="h-[40px] rounded-[12px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-[var(--hb-primary)]" />
                <span>چاپ مستقیم</span>
              </button>
            </div>
          </div>
        </section>
      )}

      <JalaliDatePickerDialog
        open={showDatePicker}
        initial={examDate}
        onDismiss={() => setShowDatePicker(false)}
        onConfirm={(d) => {
          setExamDate(d);
          setShowDatePicker(false);
        }}
      />

      <SaveLocationModal
        file={pendingExport}
        onClose={() => setPendingExport(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
