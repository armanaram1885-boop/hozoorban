import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  Award,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Download,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Minus,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AbsenceType,
  AttendanceRecord,
  AttendanceStatus,
  ClassSession,
  Course,
  SessionType,
  Student,
  StudentReport,
} from '../types';
import {
  formatCourseSchedule,
  jalaliToMillis,
  normalizeDigits,
  normalizePersianText,
  persianDate,
  persianDayMonth,
  persianFullDate,
  toPersianDigits,
} from '../utils/persian';
import { CircularProgress, EmptyState, ModalDialog } from './CommonUI';
import { DateField, JalaliDatePickerDialog } from './JalaliDatePicker';

interface CourseAttendanceScreenProps {
  course: Course;
  students: Student[];
  sessions: ClassSession[];
  activeSession: ClassSession | null;
  draftSeq?: number;
  initialRecords: AttendanceRecord[];
  studentReports?: StudentReport[];
  dirty: boolean;
  onSelectSession: (sessionId: number) => void;
  onNewSessionClick: () => void;
  onAddStudentClick: () => void;
  onImportExcelClick: () => void;
  onDownloadExcelTemplate: () => void;
  onBack?: () => void;
  onEditCourse?: () => void;
  onOpenMaterials?: () => void;
  onEditStudent: (student: Student) => void;
  onRemoveStudent: (student: Student) => void;
  onSwapNamesOrder: () => void;
  onUpdateSession: (session: ClassSession) => void;
  onDeleteSession: (sessionId: number) => void;
  onChanged: () => void;
  onSaveAttendance: (
    session: ClassSession,
    records: Array<{
      studentId: number;
      status: AttendanceStatus;
      absenceType: AbsenceType;
      note: string;
      score?: number;
    }>,
  ) => void;
  bulkActionSignal: { type: 'PRESENT' | 'ABSENT'; seq: number } | null;
}

export const CourseAttendanceScreen: React.FC<CourseAttendanceScreenProps> = ({
  course,
  students,
  sessions,
  activeSession,
  draftSeq = 0,
  initialRecords,
  studentReports = [],
  dirty,
  onSelectSession,
  onNewSessionClick,
  onAddStudentClick,
  onImportExcelClick,
  onDownloadExcelTemplate,
  onBack,
  onEditCourse,
  onOpenMaterials,
  onEditStudent,
  onRemoveStudent,
  onSwapNamesOrder,
  onUpdateSession,
  onDeleteSession,
  onChanged,
  onSaveAttendance,
  bulkActionSignal,
}) => {
  const [statuses, setStatuses] = useState<Record<number, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [scores, setScores] = useState<Record<number, number>>({});
  const [absenceTypes, setAbsenceTypes] = useState<Record<number, AbsenceType>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNMARKED' | 'PRESENT' | 'LATE' | 'ABSENT'>('ALL');
  const [exceptMode, setExceptMode] = useState(false);
  const [sessionNoteDraft, setSessionNoteDraft] = useState('');
  const [editingSessionNote, setEditingSessionNote] = useState(false);
  const [swipeState, setSwipeState] = useState<{ id: number; dx: number } | null>(null);
  const swipeStartRef = useRef<{ id: number; x: number; y: number; locked: 'x' | 'y' | null } | null>(null);

  const loadedSessionKeyRef = useRef<string | null>(null);

  const [editTarget, setEditTarget] = useState<ClassSession | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editSessionType, setEditSessionType] = useState<SessionType>('REGULAR');
  const [showEditPicker, setShowEditPicker] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassSession | null>(null);
  const [removeStudentTarget, setRemoveStudentTarget] = useState<Student | null>(null);
  const [showSwapConfirm, setShowSwapConfirm] = useState(false);
  const [showUnmarkedSaveModal, setShowUnmarkedSaveModal] = useState(false);

  const maxAbsences = typeof course.maxAbsences === 'number' ? course.maxAbsences : 3;
  const reportByStudentId = useMemo(() => {
    const map = new Map<number, StudentReport>();
    studentReports.forEach((r) => map.set(r.studentId, r));
    return map;
  }, [studentReports]);

  useEffect(() => {
    const onCloseModal = (e: Event) => {
      if (showEditPicker) {
        e.preventDefault();
        setShowEditPicker(false);
      } else if (editTarget) {
        e.preventDefault();
        setEditTarget(null);
      } else if (deleteTarget) {
        e.preventDefault();
        setDeleteTarget(null);
      } else if (removeStudentTarget) {
        e.preventDefault();
        setRemoveStudentTarget(null);
      } else if (showSwapConfirm) {
        e.preventDefault();
        setShowSwapConfirm(false);
      } else if (showUnmarkedSaveModal) {
        e.preventDefault();
        setShowUnmarkedSaveModal(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [showEditPicker, editTarget, deleteTarget, removeStudentTarget, showSwapConfirm, showUnmarkedSaveModal]);

  const sessionKey = activeSession
    ? `${course.id}:${activeSession.id}:${activeSession.id === 0 ? draftSeq : ''}`
    : null;

  useEffect(() => {
    if (loadedSessionKeyRef.current === sessionKey) return;
    loadedSessionKeyRef.current = sessionKey;

    setSearchQuery('');
    setStatusFilter('ALL');
    setShowUnmarkedSaveModal(false);
    setExceptMode(false);
    setEditingSessionNote(false);
    setSwipeState(null);
    if (!activeSession) {
      setStatuses({});
      setNotes({});
      setScores({});
      setAbsenceTypes({});
      setExpandedNotes({});
      setSessionNoteDraft('');
      return;
    }
    setSessionNoteDraft(activeSession.note ?? '');
    if (activeSession.id !== 0) {
      const sMap: Record<number, AttendanceStatus> = {};
      const nMap: Record<number, string> = {};
      const scMap: Record<number, number> = {};
      const aMap: Record<number, AbsenceType> = {};
      for (const rec of initialRecords) {
        sMap[rec.studentId] = rec.status;
        nMap[rec.studentId] = rec.note;
        if (typeof rec.score === 'number' && rec.score !== 0) scMap[rec.studentId] = rec.score;
        aMap[rec.studentId] = rec.absenceType;
      }
      setStatuses(sMap);
      setNotes(nMap);
      setScores(scMap);
      setAbsenceTypes(aMap);
      setExpandedNotes({});
    } else {
      setStatuses({});
      setNotes({});
      setScores({});
      setAbsenceTypes({});
      setExpandedNotes({});
    }
  }, [sessionKey, activeSession, initialRecords]);

  useEffect(() => {
    if (!bulkActionSignal || !activeSession || students.length === 0) return;
    const next: Record<number, AttendanceStatus> = {};
    students.forEach((s) => {
      next[s.id] = bulkActionSignal.type;
    });
    setStatuses(next);
    onChanged();
  }, [bulkActionSignal?.seq]);

  const sortedStudents = useMemo(() => {
    const arr = [...students];
    arr.sort((a, b) =>
      sortAsc
        ? a.fullName.localeCompare(b.fullName, 'fa')
        : b.fullName.localeCompare(a.fullName, 'fa'),
    );
    return arr;
  }, [students, sortAsc]);

  const visibleStudents = useMemo(() => {
    const q = normalizePersianText(normalizeDigits(searchQuery)).toLowerCase();
    return sortedStudents.filter((s) => {
      if (statusFilter === 'UNMARKED' && statuses[s.id]) return false;
      if (
        (statusFilter === 'PRESENT' || statusFilter === 'LATE' || statusFilter === 'ABSENT') &&
        statuses[s.id] !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const name = normalizePersianText(s.fullName).toLowerCase();
      const num = normalizeDigits(s.studentNumber).toLowerCase();
      const phone = normalizeDigits(s.phone).toLowerCase();
      return name.includes(q) || num.includes(q) || phone.includes(q);
    });
  }, [sortedStudents, searchQuery, statusFilter, statuses]);

  const present = students.filter((s) => statuses[s.id] === 'PRESENT').length;
  const absent = students.filter((s) => statuses[s.id] === 'ABSENT').length;
  const late = students.filter((s) => statuses[s.id] === 'LATE').length;
  const unmarked = students.filter((s) => !statuses[s.id]).length;
  const attendancePercent =
    students.length === 0 ? 0 : Math.floor(((present + late) * 100) / students.length);

  const fillRemainingUnmarked = (targetStatus: 'PRESENT' | 'ABSENT') => {
    setStatuses((prev) => {
      const next = { ...prev };
      let changed = false;
      students.forEach((s) => {
        if (!next[s.id]) {
          next[s.id] = targetStatus;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    if (statusFilter === 'UNMARKED') setStatusFilter('ALL');
    onChanged();
  };

  const commitSave = (fillUnmarked: 'PRESENT' | 'ABSENT' = 'PRESENT') => {
    if (!activeSession) return;
    const finalizedStatuses: Record<number, AttendanceStatus> = { ...statuses };
    let filledAny = false;
    const records = students.map((student) => {
      const current = finalizedStatuses[student.id];
      const studentStatus: AttendanceStatus = current ?? fillUnmarked;
      if (!current) {
        finalizedStatuses[student.id] = studentStatus;
        filledAny = true;
      }
      const sc = scores[student.id] ?? 0;
      return {
        studentId: student.id,
        status: studentStatus,
        absenceType: (studentStatus === 'ABSENT' || studentStatus === 'LATE'
          ? (absenceTypes[student.id] ?? 'UNEXCUSED')
          : 'NONE') as AbsenceType,
        note: notes[student.id] ?? '',
        ...(sc !== 0 ? { score: sc } : {}),
      };
    });
    if (filledAny) {
      setStatuses(finalizedStatuses);
    }
    setShowUnmarkedSaveModal(false);
    onSaveAttendance(
      { ...activeSession, note: sessionNoteDraft.trim() },
      records,
    );
  };

  const handleSave = () => {
    if (!activeSession) return;
    if (unmarked > 0 && activeSession.sessionType !== 'CANCELLED') {
      setShowUnmarkedSaveModal(true);
      return;
    }
    commitSave('PRESENT');
  };

  const handleCardTouchStart = (id: number, e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    swipeStartRef.current = {
      id,
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleCardTouchMove = (id: number, e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    if (!start || start.id !== id || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'y';
        return;
      } else {
        return;
      }
    }
    if (start.locked === 'x') {
      const clamped = Math.max(-88, Math.min(88, dx));
      setSwipeState({ id, dx: clamped });
    }
  };

  const handleCardTouchEnd = (id: number) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.id !== id || !swipeState || swipeState.id !== id) {
      setSwipeState(null);
      return;
    }
    const finalDx = swipeState.dx;
    setSwipeState(null);
    if (finalDx >= 62) {
      setStatuses((prev) => ({ ...prev, [id]: 'PRESENT' }));
      onChanged();
      try {
        navigator.vibrate?.(15);
      } catch {
        // ignore
      }
    } else if (finalDx <= -62) {
      setStatuses((prev) => ({ ...prev, [id]: 'ABSENT' }));
      onChanged();
      try {
        navigator.vibrate?.(15);
      } catch {
        // ignore
      }
    }
  };

  const isCancelledSession = activeSession?.sessionType === 'CANCELLED';
  const isMakeupSession = activeSession?.sessionType === 'MAKEUP';

  const scheduleLabel = formatCourseSchedule(course);
  const termBadgeText = course.term?.trim()
    ? toPersianDigits(course.term.trim())
    : course.isActive
      ? 'کلاس فعال'
      : 'آرشیوشده';

  if (!activeSession) {
    return (
      <div className="flex flex-col flex-1 pb-4">
        {/* Rounded-bottom themed Course Header Card */}
        <div className="sticky top-0 z-20 rounded-b-[26px] bg-white/95 backdrop-blur-md border-b border-[var(--hb-soft-border)] shadow-[0_6px_20px_rgba(15,23,42,0.05)] px-4 pt-3 pb-3.5 flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {onBack && (
                <button
                  type="button"
                  aria-label="بازگشت"
                  onClick={onBack}
                  className="mt-0.5 p-1.5 -mr-1 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition shrink-0"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}
              <div className="flex flex-col items-start gap-1 min-w-0">
                <h1 className="text-[19px] font-extrabold text-[#0F172A] leading-tight truncate max-w-full">
                  {course.title}
                </h1>
                {(scheduleLabel || course.description.trim()) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--hb-soft)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[11.5px] font-bold tabular-nums max-w-full truncate">
                    <CalendarDays className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">
                      {scheduleLabel || course.description.trim()}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {onEditCourse && (
              <button
                type="button"
                aria-label="ویرایش کلاس"
                onClick={onEditCourse}
                className="mt-0.5 p-1.5 -ml-1 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition shrink-0"
              >
                <Pencil className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </button>
            )}
          </div>

          {/* 3 naturally sized stat pills so the term label fits without truncation */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="shrink-0 h-[34px] rounded-full bg-[var(--hb-soft)]/80 border border-[var(--hb-soft-ring)] text-[var(--hb-primary-text)] text-[11.5px] font-bold flex items-center justify-center gap-1 px-2.5 whitespace-nowrap tabular-nums">
              <CalendarDays className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>{toPersianDigits(sessions.length)} جلسه</span>
            </div>
            <div className="shrink-0 h-[34px] rounded-full bg-[var(--hb-soft)]/80 border border-[var(--hb-soft-ring)] text-[var(--hb-primary-text)] text-[11.5px] font-bold flex items-center justify-center gap-1 px-2.5 whitespace-nowrap tabular-nums">
              <Users className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>{toPersianDigits(students.length)} دانشجو</span>
            </div>
            <div className="flex-auto min-w-0 h-[34px] rounded-full bg-[var(--hb-soft)]/80 border border-[var(--hb-soft-ring)] text-[var(--hb-primary-text)] text-[11px] font-bold flex items-center justify-center gap-1 px-2.5 whitespace-nowrap">
              <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span className="truncate">{termBadgeText}</span>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex flex-col flex-1 px-4 pt-4 gap-3">
          {!course.isActive && (
            <div className="rounded-[14px] bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C]">
              این کلاس غیرفعال است؛ برای ثبت جلسه‌ی جدید آن را از ویرایش کلاس فعال کنید.
            </div>
          )}

          {/* Section Title */}
          <div className="flex items-center gap-1.5 px-0.5">
            <CalendarDays className="w-[18px] h-[18px] text-[var(--hb-primary)] shrink-0" strokeWidth={2.1} />
            <h2 className="text-[15.5px] font-extrabold text-[#0F172A]">جلسات برگزار شده</h2>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-[24px] bg-white border border-slate-100 shadow-[0_6px_22px_rgba(15,23,42,0.05)] px-5 py-5 flex flex-col items-center text-center gap-3">
              <p className="text-[14.5px] font-extrabold text-[#0F172A] leading-relaxed max-w-[280px]">
                {students.length === 0
                  ? 'هنوز دانشجویی در این کلاس ثبت نشده است. ابتدا دانشجویان را اضافه کنید.'
                  : 'هنوز جلسه‌ای ثبت نشده است. با دکمه‌ی «+ جلسه جدید» شروع کنید.'}
              </p>
              <img
                src="/assets/aistudio/image_753fa52a.png"
                alt="دانشگاه حضرت معصومه"
                className="w-full max-w-[250px] h-[126px] object-contain rounded-2xl select-none pointer-events-none"
              />
            </div>
          ) : (
            <div className="relative pr-6 flex flex-col gap-2">
              {/* Vertical timeline line on right edge */}
              <span
                aria-hidden="true"
                className="absolute right-[6px] top-5 bottom-5 w-[2px] rounded-full bg-[var(--hb-soft-ring)]"
              />

              {sessions.map((session) => {
                const dm = persianDayMonth(session.dateMillis);
                const isCancel = session.sessionType === 'CANCELLED';
                const isMake = session.sessionType === 'MAKEUP';

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className="group relative w-full text-right cursor-pointer"
                  >
                    {/* Timeline dot (centered dead-on right-[6px] 2px rail) */}
                    <span
                      aria-hidden="true"
                      className={`absolute -right-[22px] top-1/2 -translate-y-1/2 w-[10px] h-[10px] rounded-full ring-[3px] ring-[var(--hb-page-bg)] transition ${
                        isCancel ? 'bg-slate-400' : 'bg-[var(--hb-primary)]/75 group-hover:bg-[var(--hb-primary)]'
                      }`}
                    />

                    {/* Session Card */}
                    <div className="relative overflow-hidden rounded-[15px] bg-white border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] group-hover:shadow-[0_5px_16px_rgba(15,23,42,0.08)] group-active:scale-[0.99] transition px-3.5 pl-3.5 py-2.5 flex items-center justify-between gap-2">
                      {/* Left-edge accent bar (matches attached design) */}
                      <span
                        aria-hidden="true"
                        className={`absolute top-2 bottom-2 left-0 w-[4px] rounded-r-full ${
                          isCancel ? 'bg-slate-400/70' : 'bg-[var(--hb-primary)]/75'
                        }`}
                      />

                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar
                          className={`w-[16px] h-[16px] shrink-0 ${
                            isCancel ? 'text-slate-400' : 'text-[var(--hb-primary)]'
                          }`}
                          strokeWidth={2}
                        />
                        <span
                          className={`text-[14.5px] font-extrabold tabular-nums truncate ${
                            isCancel ? 'text-slate-500 line-through' : 'text-[#0F172A]'
                          }`}
                        >
                          {dm.day} {dm.month}
                        </span>
                        {isMake && (
                          <span className="px-2 py-0.5 rounded-full bg-[#E0E7FF] text-[#3730A3] text-[10.5px] font-bold shrink-0">
                            جبرانی
                          </span>
                        )}
                        {isCancel && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10.5px] font-bold shrink-0">
                            تعطیل
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCancel ? (
                          <Minus className="w-[17px] h-[17px] text-slate-400" strokeWidth={2.2} />
                        ) : (
                          <CheckCircle2
                            className="w-[18px] h-[18px] text-[var(--hb-primary)]"
                            strokeWidth={2}
                          />
                        )}
                        <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-[var(--hb-primary)] transition-colors" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact 2-row Bottom Action Card */}
          <div className="mt-auto pt-3">
            <div className="rounded-[20px] bg-white border border-slate-100 shadow-[0_6px_20px_rgba(15,23,42,0.06)] p-3 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onNewSessionClick}
                  className={`h-[42px] px-3 rounded-full text-[13px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    course.isActive
                      ? 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_4px_12px_rgba(15,118,110,0.2)]'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                  <span>جلسه جدید</span>
                </button>
                <button
                  type="button"
                  onClick={onAddStudentClick}
                  className="h-[42px] px-3 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 shadow-[0_4px_12px_rgba(15,118,110,0.2)] transition cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                  <span>دانشجو جدید</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onImportExcelClick}
                  className="h-[40px] px-2.5 rounded-full bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[12px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>ورود (اکسل / RTF)</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadExcelTemplate}
                  className="h-[40px] px-2.5 rounded-full bg-white hover:bg-[#F0FDFA] border border-[var(--hb-soft-ring)] text-[#0F6A52] text-[12px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>فایل نمونه اکسل</span>
                </button>
              </div>

              {onOpenMaterials && (
                <button
                  type="button"
                  onClick={onOpenMaterials}
                  className="h-[40px] w-full px-3 rounded-full bg-white hover:bg-[var(--hb-soft-4)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
                >
                  <BookOpen className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
                  <span>منابع و سوالات این درس در درس‌بان</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 px-4 pt-3 gap-3 pb-28">
      {/* Top Horizontal Sessions Strip: + جلسه جدید alongside date chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={onNewSessionClick}
          className={`h-[48px] px-4.5 rounded-[20px] shrink-0 font-bold text-[14px] flex items-center gap-1.5 transition cursor-pointer ${
            course.isActive
              ? 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_6px_14px_rgba(15,118,110,0.24)]'
              : 'bg-slate-200 text-slate-500'
          }`}
        >
          <Plus className="w-4.5 h-4.5" strokeWidth={2.4} />
          <span>جلسه جدید</span>
        </button>

        {activeSession && activeSession.id === 0 && (
          <button
            type="button"
            onClick={() => onSelectSession(0)}
            className="h-[48px] px-4 rounded-[20px] bg-[#DCF5EC] border-2 border-[#0F766E] text-[#0F6A52] text-[13.5px] font-bold flex items-center justify-center shrink-0 whitespace-nowrap cursor-pointer"
          >
            {persianDayMonth(activeSession.dateMillis).day}{' '}
            {persianDayMonth(activeSession.dateMillis).month}
          </button>
        )}

        {sessions.map((session) => {
          const isSelected = activeSession?.id === session.id;
          const dm = persianDayMonth(session.dateMillis);
          const isCancel = session.sessionType === 'CANCELLED';
          const isMake = session.sessionType === 'MAKEUP';
          return (
            <button
              key={session.id}
              type="button"
              onClick={() => onSelectSession(session.id)}
              className={`h-[48px] px-4 rounded-[20px] text-[13.5px] font-bold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer ${
                isSelected
                  ? isCancel
                    ? 'bg-slate-200 border-2 border-slate-500 text-slate-700'
                    : 'bg-[#DCF5EC] border-2 border-[#0F766E] text-[#0F6A52]'
                  : isCancel
                    ? 'bg-slate-100 border border-slate-200 text-slate-500 line-through'
                    : 'bg-white border border-slate-100 text-[#0F172A] shadow-[0_3px_12px_rgba(15,23,42,0.06)] hover:border-[#D4EFE4]'
              }`}
            >
              <span>
                {dm.day} {dm.month}
              </span>
              {isCancel && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-300/70 text-slate-700 no-underline">
                  تعطیل
                </span>
              )}
              {isMake && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E0E7FF] text-[#3730A3]">
                  جبرانی
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!course.isActive && (
        <div className="rounded-[14px] bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C]">
          این کلاس غیرفعال است؛ برای ثبت جلسه‌ی جدید آن را از ویرایش کلاس فعال کنید.
        </div>
      )}

      {true && (
        <>
          {/* Compact Horizontal Session Summary Card */}
          <div className="rounded-[20px] bg-white border border-slate-100 p-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.05)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <CircularProgress
                  percent={attendancePercent}
                  size={58}
                  strokeWidth={6}
                  color="#0F766E"
                  trackColor="#E2E8F0"
                  labelColor="#0F172A"
                  labelSizeClass="text-[13px]"
                />
                <div className="flex flex-col min-w-0">
                  <span className="text-[17px] font-extrabold text-[#0F172A] leading-tight tabular-nums truncate">
                    {students.length === 0
                      ? 'بدون دانشجو'
                      : `${toPersianDigits(present + late)}/${toPersianDigits(students.length)} حاضر`}
                  </span>
                  <span className="text-[12.5px] text-slate-500 mt-0.5 truncate">
                    {students.length > 0 && unmarked > 0
                      ? `${toPersianDigits(unmarked)} نفر هنوز نامعین`
                      : 'نرخ حضور این جلسه'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1 shrink-0 max-w-[155px]">
                {unmarked > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap tabular-nums bg-slate-100 text-slate-600 border border-slate-200/80">
                    {toPersianDigits(unmarked)} نامعین
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full text-[11.5px] font-bold whitespace-nowrap tabular-nums ${
                    absent > 0
                      ? 'bg-[#FFE4E6] text-[#BE123C]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {toPersianDigits(absent)} غایب
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11.5px] font-bold whitespace-nowrap tabular-nums ${
                    late > 0
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {toPersianDigits(late)} تأخیر
                </span>
              </div>
            </div>

            {isCancelledSession && (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 text-[12px] font-semibold text-[#92400E] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>این جلسه «تعطیل/کنسل» ثبت شده و در درصد حضور و سقف غیبت محاسبه نمی‌شود.</span>
              </div>
            )}

            {/* Subtle metadata row preserving session edit/delete & date */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[12px] text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-600 shrink-0">
                  جلسه {toPersianDigits(activeSession.sessionNumber)}
                </span>
                {isMakeupSession && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E0E7FF] text-[#3730A3] text-[10.5px] font-bold">
                    جبرانی
                  </span>
                )}
                {isCancelledSession && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10.5px] font-bold">
                    تعطیل
                  </span>
                )}
                <span className="text-slate-300">·</span>
                <span className="truncate">{persianFullDate(activeSession.dateMillis)}</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label="ویرایش جلسه"
                  onClick={() => {
                    setEditTarget(activeSession);
                    setEditDate(persianDate(activeSession.dateMillis));
                    setEditNote(sessionNoteDraft);
                    setEditSessionType(activeSession.sessionType ?? 'REGULAR');
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-[#0F172A] cursor-pointer transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {activeSession.id !== 0 && (
                  <button
                    type="button"
                    aria-label="حذف جلسه"
                    onClick={() => setDeleteTarget(activeSession)}
                    className="p-1 rounded-lg hover:bg-[#FFE4E6] text-slate-400 hover:text-[#BE123C] cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Session Note / Topic Area */}
            {editingSessionNote ? (
              <div className="flex flex-col gap-2 bg-[#F8FAFC] border border-[#99F6E4] rounded-xl p-2.5">
                <textarea
                  rows={2}
                  value={sessionNoteDraft}
                  onChange={(e) => {
                    setSessionNoteDraft(e.target.value);
                    onChanged();
                  }}
                  placeholder="توضیحات جلسه (مثلاً: تا کجا درس داده شد، تکلیف یا رویدادهای مهم...)"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-[12.5px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#0F766E] resize-none leading-relaxed"
                  autoFocus
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = sessionNoteDraft.trim();
                      setSessionNoteDraft(trimmed);
                      onUpdateSession({ ...activeSession, note: trimmed });
                      setEditingSessionNote(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-[12px] font-bold cursor-pointer transition"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                    <span>ذخیره یادداشت</span>
                  </button>
                </div>
              </div>
            ) : sessionNoteDraft.trim() ? (
              <button
                type="button"
                onClick={() => setEditingSessionNote(true)}
                className="w-full text-right flex items-start justify-between gap-2 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200/70 rounded-xl px-3 py-2 cursor-pointer transition"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <StickyNote className="w-3.5 h-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                  <span className="text-[12.5px] text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                    {sessionNoteDraft}
                  </span>
                </div>
                <Pencil className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditingSessionNote(true)}
                className="w-full flex items-center gap-1.5 bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-dashed border-slate-300 hover:border-[#0F766E]/50 rounded-xl px-3 py-1.5 text-[12px] font-medium text-slate-500 hover:text-[#0F766E] cursor-pointer transition"
              >
                <StickyNote className="w-3.5 h-3.5 shrink-0" />
                <span>افزودن توضیحات و یادداشت جلسه (مبحث تدریس‌شده، رویدادها...)</span>
              </button>
            )}
          </div>

          {/* Clean 3-Item Toolbar: Search + Excel Import + Sort */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی دانشجو..."
                className="w-full h-[38px] pr-8 pl-2.5 rounded-[11px] bg-white border border-slate-200 text-[12.5px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <button
              type="button"
              onClick={onImportExcelClick}
              className="h-[38px] px-2.5 rounded-[11px] bg-white border border-slate-200 text-[#0F172A] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap hover:bg-[#F0FDFA] hover:border-[#99F6E4] cursor-pointer transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span>اکسل / RTF</span>
            </button>

            <button
              type="button"
              onClick={() => setSortAsc((s) => !s)}
              className="h-[38px] px-2.5 rounded-[11px] bg-white border border-slate-200 text-[#0F172A] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap hover:bg-slate-50 cursor-pointer transition"
              title={`مرتب‌سازی نام (${sortAsc ? 'صعودی' : 'نزولی'})`}
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>مرتب‌سازی</span>
            </button>
          </div>

          {/* Quick Mode & Compact Status Filter */}
          {students.length > 0 && !isCancelledSession && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = !exceptMode;
                    setExceptMode(nextMode);
                    if (nextMode && unmarked > 0) {
                      const filled: Record<number, AttendanceStatus> = { ...statuses };
                      students.forEach((s) => {
                        if (!filled[s.id]) filled[s.id] = 'PRESENT';
                      });
                      setStatuses(filled);
                      onChanged();
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold transition cursor-pointer shrink-0 ${
                    exceptMode
                      ? 'bg-[#0F766E] text-white shadow-[0_3px_10px_rgba(15,118,110,0.24)]'
                      : 'bg-[#DCF5EC] text-[#0F6A52] hover:bg-[#CCFBF1]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{exceptMode ? 'خروج از حالت سریع' : 'همه حاضر به جز...'}</span>
                </button>

                {unmarked > 0 ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fillRemainingUnmarked('ABSENT')}
                      className="px-2.5 py-1.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] text-[11.5px] font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      بقیه غایب
                    </button>
                    <button
                      type="button"
                      onClick={() => fillRemainingUnmarked('PRESENT')}
                      className="px-2.5 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#047857] text-[11.5px] font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      بقیه حاضر
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 truncate">
                    {exceptMode
                      ? 'روی نام غایبین بزنید'
                      : 'کشیدن کارت: راست=حاضر · چپ=غایب'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { key: 'ALL', label: 'همه', count: students.length },
                    ...(unmarked > 0 || statusFilter === 'UNMARKED'
                      ? [{ key: 'UNMARKED' as const, label: 'نامعین', count: unmarked }]
                      : []),
                    { key: 'PRESENT', label: 'حاضر', count: present },
                    { key: 'LATE', label: 'تأخیر', count: late },
                    { key: 'ABSENT', label: 'غایب', count: absent },
                  ] as Array<{
                    key: 'ALL' | 'UNMARKED' | 'PRESENT' | 'LATE' | 'ABSENT';
                    label: string;
                    count: number;
                  }>
                ).map((item) => {
                  const active = statusFilter === item.key;
                  const activeCls =
                    item.key === 'PRESENT'
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : item.key === 'ABSENT'
                        ? 'bg-[#E11D48] text-white border-[#E11D48]'
                        : item.key === 'LATE'
                          ? 'bg-[#D97706] text-white border-[#D97706]'
                          : item.key === 'UNMARKED'
                            ? 'bg-slate-600 text-white border-slate-600'
                            : 'bg-[#0F172A] text-white border-[#0F172A]';
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusFilter(item.key)}
                      className={`h-[30px] px-2.5 rounded-full border text-[11.5px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap tabular-nums transition cursor-pointer ${
                        active
                          ? activeCls
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className={active ? 'opacity-90' : 'text-slate-400'}>
                        {toPersianDigits(item.count)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Students List */}
          {students.length === 0 ? (
            <div className="rounded-[20px] bg-white border border-slate-100 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <EmptyState
                title="هنوز دانشجویی در این کلاس ثبت نشده است"
                subtitle="با دکمه‌ی «+ دانشجو جدید» یا «ورود از اکسل» دانشجو اضافه کنید."
              />
            </div>
          ) : visibleStudents.length === 0 ? (
            <div className="rounded-[20px] bg-white border border-slate-100 p-6 text-center flex flex-col items-center gap-2.5">
              <p className="text-[13.5px] text-slate-500">
                {searchQuery.trim()
                  ? 'دانشجویی با عبارت جستجو‌شده پیدا نشد.'
                  : statusFilter === 'UNMARKED'
                    ? 'همه‌ی دانشجویان این جلسه تعیین وضعیت شده‌اند.'
                    : 'دانشجویی با این وضعیت وجود ندارد.'}
              </p>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold cursor-pointer transition"
                >
                  نمایش همه
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {visibleStudents.map((student, idx) => {
                const status: AttendanceStatus | undefined = statuses[student.id];
                const isUnmarked = !status;
                const absenceType: AbsenceType = absenceTypes[student.id] ?? 'UNEXCUSED';
                const noteVal = notes[student.id] ?? '';
                const scoreVal = scores[student.id] ?? 0;
                const rep = reportByStudentId.get(student.id);
                const prevUnexcused = rep?.unexcusedCount ?? 0;
                const totalScoreSoFar = rep?.totalScore ?? 0;
                const isBanned = maxAbsences > 0 && prevUnexcused > maxAbsences;
                const atLimit = !isBanned && maxAbsences > 0 && prevUnexcused === maxAbsences;
                const showNoteInput = Boolean(
                  expandedNotes[student.id] || noteVal.trim().length > 0,
                );
                const dx = swipeState?.id === student.id ? swipeState.dx : 0;

                const edgeColor =
                  status === 'PRESENT'
                    ? '#6EE7B7'
                    : status === 'ABSENT'
                      ? '#FDA4AF'
                      : status === 'LATE'
                        ? '#FCD34D'
                        : '#CBD5E1';

                const numBadgeCls =
                  status === 'PRESENT'
                    ? 'bg-[#D1FAE5] text-[#065F46]'
                    : status === 'ABSENT'
                      ? 'bg-[#FFE4E6] text-[#BE123C]'
                      : status === 'LATE'
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-slate-100 text-slate-600';

                if (exceptMode) {
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => {
                        const nextStatus: AttendanceStatus =
                          !status
                            ? 'PRESENT'
                            : status === 'PRESENT'
                              ? 'ABSENT'
                              : status === 'ABSENT'
                                ? 'LATE'
                                : 'PRESENT';
                        setStatuses((prev) => ({ ...prev, [student.id]: nextStatus }));
                        onChanged();
                      }}
                      className={`w-full text-right rounded-[16px] px-3.5 py-3 border flex items-center justify-between gap-2 transition cursor-pointer ${
                        isUnmarked
                          ? 'bg-white border-dashed border-slate-300 text-slate-700'
                          : status === 'PRESENT'
                            ? 'bg-white border-slate-100 text-[#0F172A]'
                            : status === 'ABSENT'
                              ? 'bg-[#FFF1F2] border-[#FDA4AF] text-[#BE123C]'
                              : 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center shrink-0 tabular-nums ${numBadgeCls}`}
                        >
                          {toPersianDigits(idx + 1)}
                        </span>
                        <span className="font-bold text-[15px] truncate">{student.fullName}</span>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-[12px] font-extrabold shrink-0 ${
                          isUnmarked
                            ? 'bg-slate-100 text-slate-500'
                            : status === 'PRESENT'
                              ? 'bg-[#DCF5EC] text-[#0F6A52]'
                              : status === 'ABSENT'
                                ? 'bg-[#E11D48] text-white'
                                : 'bg-[#D97706] text-white'
                        }`}
                      >
                        {isUnmarked
                          ? 'نامعین'
                          : status === 'PRESENT'
                            ? 'حاضر'
                            : status === 'ABSENT'
                              ? 'غایب'
                              : 'تأخیر'}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={student.id}
                    className="relative overflow-hidden rounded-[18px]"
                  >
                    {/* Swipe reveal underlay */}
                    {dx !== 0 && (
                      <div
                        aria-hidden="true"
                        className={`absolute inset-0 flex items-center px-5 text-[13px] font-extrabold text-white ${
                          dx > 0
                            ? 'bg-[#059669] justify-start'
                            : 'bg-[#E11D48] justify-end'
                        }`}
                      >
                        {dx > 0 ? 'حاضر ✓' : 'غایب ✕'}
                      </div>
                    )}

                    <div
                      onTouchStart={(e) => handleCardTouchStart(student.id, e)}
                      onTouchMove={(e) => handleCardTouchMove(student.id, e)}
                      onTouchEnd={() => handleCardTouchEnd(student.id)}
                      onTouchCancel={() => setSwipeState(null)}
                      style={
                        dx !== 0
                          ? { transform: `translateX(${dx}px)`, transition: 'none' }
                          : { transform: 'translateX(0)', transition: 'transform 160ms ease-out' }
                      }
                      className="relative overflow-hidden rounded-[18px] bg-white border border-slate-100 p-3.5 pr-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3"
                    >
                      {/* Right-edge subtle status stripe */}
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 right-0 w-[4px]"
                        style={{ backgroundColor: edgeColor }}
                      />

                      {/* Row 1: Number badge, Full name, Student number, Warning badges, Edit/Delete */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <span
                            className={`w-7 h-7 mt-0.5 rounded-full text-[12px] font-bold flex items-center justify-center shrink-0 tabular-nums ${numBadgeCls}`}
                          >
                            {toPersianDigits(idx + 1)}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[15.5px] text-[#0F172A] leading-snug">
                              {student.fullName}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[12.5px] text-slate-500 tabular-nums">
                                {toPersianDigits(student.studentNumber)}
                              </span>
                              {isUnmarked && (
                                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold leading-none">
                                  نامعین
                                </span>
                              )}
                            </div>
                            {(isBanned || atLimit || totalScoreSoFar !== 0) && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {isBanned && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[10.5px] font-bold">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>محروم ({toPersianDigits(prevUnexcused)} غیبت)</span>
                                  </span>
                                )}
                                {atLimit && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>مرز محرومیت ({toPersianDigits(prevUnexcused)})</span>
                                  </span>
                                )}
                                {totalScoreSoFar !== 0 && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums ${
                                      totalScoreSoFar > 0
                                        ? 'bg-[#DCF5EC] text-[#0F6A52]'
                                        : 'bg-[#FFE4E6] text-[#BE123C]'
                                    }`}
                                  >
                                    <Award className="w-3 h-3 shrink-0" />
                                    <span>
                                      کل: {totalScoreSoFar > 0 ? `+${toPersianDigits(totalScoreSoFar)}` : toPersianDigits(totalScoreSoFar)}
                                    </span>
                                  </span>
                                )}
                              </div>
                            )}
                            {student.note?.trim() && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 max-w-full">
                                <StickyNote className="w-3 h-3 text-[#0F766E] shrink-0" />
                                <span className="truncate">{student.note}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label="ویرایش دانشجو"
                            onClick={() => onEditStudent(student)}
                            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 hover:text-[#0F172A] cursor-pointer transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="حذف دانشجو از کلاس"
                            onClick={() => setRemoveStudentTarget(student)}
                            className="p-1.5 rounded-full hover:bg-[#FFE4E6] text-slate-400 hover:text-[#BE123C] cursor-pointer transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Row 2: 3-state attendance switch + compact Note/Score chip */}
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            ['PRESENT', 'حاضر'],
                            ['ABSENT', 'غایب'],
                            ['LATE', 'تأخیر'],
                          ] as const
                        ).map(([key, label]) => {
                          const selected = status === key;
                          const selectedCls =
                            key === 'PRESENT'
                              ? 'bg-[#0F766E] text-white font-bold shadow-[0_2px_6px_rgba(15,118,110,0.25)]'
                              : key === 'ABSENT'
                                ? 'bg-[#E11D48] text-white font-bold shadow-[0_2px_6px_rgba(225,29,72,0.22)]'
                                : 'bg-[#D97706] text-white font-bold shadow-[0_2px_6px_rgba(217,119,6,0.22)]';
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setStatuses((prev) => ({ ...prev, [student.id]: key }));
                                onChanged();
                              }}
                              className={`flex-1 h-[36px] rounded-[11px] text-[13px] transition cursor-pointer ${
                                selected
                                  ? selectedCls
                                  : 'bg-[#F1F5F9] text-slate-700 hover:bg-slate-200/80 font-medium'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNotes((prev) => ({
                              ...prev,
                              [student.id]: !prev[student.id],
                            }))
                          }
                          className={`h-[36px] px-2.5 rounded-[11px] text-[12px] font-medium border flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer ${
                            showNoteInput || scoreVal !== 0
                              ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F6A52] font-bold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {scoreVal !== 0
                              ? scoreVal > 0
                                ? `+${toPersianDigits(scoreVal)}`
                                : toPersianDigits(scoreVal)
                              : 'جزئیات'}
                          </span>
                        </button>
                      </div>

                      {/* Row 3: Excused/Unexcused toggle (only for ABSENT or LATE) */}
                      {(status === 'ABSENT' || status === 'LATE') && (
                        <div className="flex items-center justify-center gap-1.5 bg-[#F8FAFC] rounded-[11px] px-3 py-2 text-[12.5px]">
                          <span className="text-slate-600">
                            {status === 'ABSENT' ? 'نوع غیبت:' : 'نوع تأخیر:'}{' '}
                            <strong className="font-semibold text-slate-700">
                              {absenceType === 'EXCUSED' ? 'موجه' : 'غیرموجه'}
                            </strong>
                          </span>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              setAbsenceTypes((prev) => ({
                                ...prev,
                                [student.id]: absenceType === 'EXCUSED' ? 'UNEXCUSED' : 'EXCUSED',
                              }));
                              onChanged();
                            }}
                            className={`font-semibold underline underline-offset-2 cursor-pointer ${
                              status === 'ABSENT' ? 'text-[#BE123C]' : 'text-[#B45309]'
                            }`}
                          >
                            {absenceType === 'EXCUSED' ? 'تغییر به غیرموجه' : 'تغییر به موجه'}
                          </button>
                        </div>
                      )}

                      {showNoteInput && (
                        <div className="flex flex-col gap-2 bg-[#F8FAFC] rounded-xl p-2.5 border border-slate-100">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-slate-600 flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-[#0F766E]" />
                              <span>امتیاز فعالیت این جلسه:</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label="کاهش امتیاز"
                                onClick={() => {
                                  setScores((prev) => ({
                                    ...prev,
                                    [student.id]: Math.max(-5, (prev[student.id] ?? 0) - 1),
                                  }));
                                  onChanged();
                                }}
                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-[#FFE4E6] hover:text-[#BE123C] flex items-center justify-center cursor-pointer transition"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span
                                className={`min-w-[34px] text-center text-[13px] font-extrabold tabular-nums ${
                                  scoreVal > 0
                                    ? 'text-[#059669]'
                                    : scoreVal < 0
                                      ? 'text-[#E11D48]'
                                      : 'text-slate-600'
                                }`}
                              >
                                {scoreVal > 0 ? `+${toPersianDigits(scoreVal)}` : toPersianDigits(scoreVal)}
                              </span>
                              <button
                                type="button"
                                aria-label="افزایش امتیاز"
                                onClick={() => {
                                  setScores((prev) => ({
                                    ...prev,
                                    [student.id]: Math.min(10, (prev[student.id] ?? 0) + 1),
                                  }));
                                  onChanged();
                                }}
                                className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-[#DCF5EC] hover:text-[#0F6A52] flex items-center justify-center cursor-pointer transition"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNotes((prev) => ({ ...prev, [student.id]: val }));
                              onChanged();
                            }}
                            placeholder="توضیحات اختیاری این جلسه..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Secondary class tools placed quietly below the list */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {students.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSwapConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-[12px] font-medium hover:text-[#0F172A] hover:bg-slate-50 cursor-pointer transition"
                title="جابجایی نام و نام خانوادگی همه دانشجویان کلاس"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>جابجایی نام/فامیل</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDownloadExcelTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-[12px] font-medium hover:text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer transition"
              title="دانلود فایل خالی اکسل استاندارد برای ورود دانشجویان"
            >
              <Download className="w-3.5 h-3.5" />
              <span>فایل نمونه اکسل</span>
            </button>
            {onOpenMaterials && (
              <button
                type="button"
                onClick={onOpenMaterials}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[12px] font-semibold hover:bg-[var(--hb-soft-4)] cursor-pointer transition"
                title="مشاهده جزوه‌ها، پاورپوینت‌ها و سوالات این درس در درس‌بان"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>منابع و سوالات درس</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* Floating Bottom Action Bar: + دانشجو جدید (left) & ثبت نهایی (right when dirty) */}
      <div className="fixed bottom-[88px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex items-center justify-between gap-2">
        {(() => {
          const showSave = Boolean(
            activeSession && students.length > 0 && (dirty || activeSession.id === 0),
          );
          return (
            <>
              {showSave ? (
                <button
                  type="button"
                  onClick={handleSave}
                  className="pointer-events-auto h-[50px] px-5 rounded-full bg-[#059669] hover:bg-[#047857] active:scale-[0.98] text-white font-bold text-[14.5px] flex items-center gap-2 shadow-[0_8px_22px_rgba(5,150,105,0.34)] transition cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} />
                  <span>ثبت نهایی</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={onAddStudentClick}
                className={`pointer-events-auto h-[42px] px-4 rounded-full active:scale-[0.98] font-bold text-[13px] flex items-center gap-1.5 transition cursor-pointer ${
                  showSave
                    ? 'bg-white hover:bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] shadow-[0_6px_18px_rgba(15,23,42,0.12)]'
                    : 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_8px_20px_rgba(15,118,110,0.3)]'
                }`}
              >
                <Plus className="w-4 h-4" strokeWidth={2.4} />
                <span>دانشجو جدید</span>
              </button>
            </>
          );
        })()}
      </div>

      {/* Edit Session Dialog */}
      <ModalDialog
        open={editTarget !== null}
        onClose={() => {
          setEditTarget(null);
          setShowEditPicker(false);
        }}
        title={editTarget ? `ویرایش جلسه ${toPersianDigits(editTarget.sessionNumber)}` : ''}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setEditTarget(null);
                setShowEditPicker(false);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (!editTarget) return;
                const millis = jalaliToMillis(editDate);
                if (millis !== null) {
                  const trimmed = editNote.trim();
                  onUpdateSession({
                    ...editTarget,
                    dateMillis: millis,
                    note: trimmed,
                    sessionType: editSessionType,
                  });
                  if (activeSession && editTarget.id === activeSession.id) {
                    setSessionNoteDraft(trimmed);
                  }
                  setEditTarget(null);
                  setShowEditPicker(false);
                }
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <DateField label="تاریخ جلسه" value={editDate} onClick={() => setShowEditPicker(true)} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] text-slate-600">نوع جلسه</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['REGULAR', 'عادی'],
                  ['MAKEUP', 'جبرانی'],
                  ['CANCELLED', 'تعطیل/کنسل'],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setEditSessionType(type)}
                  className={`py-2 px-2 rounded-xl text-[12px] font-bold transition cursor-pointer ${
                    editSessionType === type
                      ? type === 'CANCELLED'
                        ? 'bg-slate-700 text-white'
                        : type === 'MAKEUP'
                          ? 'bg-[#3730A3] text-white'
                          : 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-slate-600">توضیحات و یادداشت جلسه</span>
            <textarea
              rows={3}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13.5px] leading-relaxed focus:outline-none focus:border-[#0F766E] resize-none"
              placeholder="مثلاً: تا کجا درس داده شده یا چه اتفاقاتی در این جلسه افتاده..."
            />
          </label>
        </div>
      </ModalDialog>

      <JalaliDatePickerDialog
        open={editTarget !== null && showEditPicker}
        initial={editDate}
        onDismiss={() => setShowEditPicker(false)}
        onConfirm={(d) => {
          setEditDate(d);
          setShowEditPicker(false);
        }}
      />

      {/* Delete Session Dialog */}
      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="حذف جلسه"
        actions={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (deleteTarget) onDeleteSession(deleteTarget.id);
                setDeleteTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-slate-700 leading-relaxed">
          جلسه {deleteTarget ? toPersianDigits(deleteTarget.sessionNumber) : ''} و تمام رکوردهای
          حضور و غیاب آن حذف شود؟
        </p>
      </ModalDialog>

      {/* Delete Student from Course Dialog */}
      <ModalDialog
        open={removeStudentTarget !== null}
        onClose={() => setRemoveStudentTarget(null)}
        title="حذف دانشجو از کلاس"
        actions={
          <>
            <button
              type="button"
              onClick={() => setRemoveStudentTarget(null)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (removeStudentTarget) onRemoveStudent(removeStudentTarget);
                setRemoveStudentTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-slate-700 leading-relaxed">
          «{removeStudentTarget?.fullName}» از این کلاس و حضور و غیاب‌های ثبت‌شده‌اش در همین کلاس
          حذف شود؟
        </p>
      </ModalDialog>

      {/* Swap Names Order Confirmation Dialog */}
      <ModalDialog
        open={showSwapConfirm}
        onClose={() => setShowSwapConfirm(false)}
        title="تغییر ترتیب نام و نام خانوادگی"
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowSwapConfirm(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                onSwapNamesOrder();
                setShowSwapConfirm(false);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
            >
              اعمال برای همه
            </button>
          </>
        }
      >
        <p className="text-slate-700 leading-relaxed">
          ترتیب نمایش نام همه‌ی دانشجویان این کلاس (مثلاً «علی رضایی» به «رضایی علی») جابجا شود؟
        </p>
      </ModalDialog>

      {/* Unmarked Students Save Prompt */}
      <ModalDialog
        open={showUnmarkedSaveModal}
        onClose={() => setShowUnmarkedSaveModal(false)}
        title="تعیین تکلیف دانشجویان نامعین"
        actions={
          <div className="w-full flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUnmarkedSaveModal(false)}
              className="px-3.5 py-2 rounded-xl text-[13px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              برگشت
            </button>
            <button
              type="button"
              onClick={() => commitSave('PRESENT')}
              className="px-3.5 py-2 rounded-xl text-[13px] font-bold bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] cursor-pointer"
            >
              ثبت بقیه حاضر
            </button>
            <button
              type="button"
              onClick={() => commitSave('ABSENT')}
              className="px-3.5 py-2 rounded-xl text-[13px] font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white cursor-pointer"
            >
              ثبت بقیه غایب
            </button>
          </div>
        }
      >
        <p className="text-slate-700 leading-relaxed text-[13.5px]">
          {toPersianDigits(unmarked)} دانشجو هنوز نامعین هستند. قبل از ثبت نهایی، وضعیت آن‌ها چگونه ذخیره شود؟
        </p>
      </ModalDialog>
    </div>
  );
};
