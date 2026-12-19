import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AbsenceType,
  AttendanceRecord,
  AttendanceStatus,
  ClassSession,
  Course,
  Student,
} from '../types';
import {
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
  dirty: boolean;
  onSelectSession: (sessionId: number) => void;
  onNewSessionClick: () => void;
  onAddStudentClick: () => void;
  onImportExcelClick: () => void;
  onDownloadExcelTemplate: () => void;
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
  dirty,
  onSelectSession,
  onNewSessionClick,
  onAddStudentClick,
  onImportExcelClick,
  onDownloadExcelTemplate,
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
  const [absenceTypes, setAbsenceTypes] = useState<Record<number, AbsenceType>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionNoteDraft, setSessionNoteDraft] = useState('');
  const [editingSessionNote, setEditingSessionNote] = useState(false);

  const loadedSessionKeyRef = useRef<string | null>(null);

  const [editTarget, setEditTarget] = useState<ClassSession | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [showEditPicker, setShowEditPicker] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassSession | null>(null);
  const [removeStudentTarget, setRemoveStudentTarget] = useState<Student | null>(null);
  const [showSwapConfirm, setShowSwapConfirm] = useState(false);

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
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [showEditPicker, editTarget, deleteTarget, removeStudentTarget, showSwapConfirm]);

  const sessionKey = activeSession
    ? `${course.id}:${activeSession.id}:${activeSession.id === 0 ? draftSeq : ''}`
    : null;

  useEffect(() => {
    if (loadedSessionKeyRef.current === sessionKey) return;
    loadedSessionKeyRef.current = sessionKey;

    setSearchQuery('');
    setEditingSessionNote(false);
    if (!activeSession) {
      setStatuses({});
      setNotes({});
      setAbsenceTypes({});
      setExpandedNotes({});
      setSessionNoteDraft('');
      return;
    }
    setSessionNoteDraft(activeSession.note ?? '');
    if (activeSession.id !== 0) {
      const sMap: Record<number, AttendanceStatus> = {};
      const nMap: Record<number, string> = {};
      const aMap: Record<number, AbsenceType> = {};
      for (const rec of initialRecords) {
        sMap[rec.studentId] = rec.status;
        nMap[rec.studentId] = rec.note;
        aMap[rec.studentId] = rec.absenceType;
      }
      setStatuses(sMap);
      setNotes(nMap);
      setAbsenceTypes(aMap);
      setExpandedNotes({});
    } else {
      setStatuses({});
      setNotes({});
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
    if (!q) return sortedStudents;
    return sortedStudents.filter((s) => {
      const name = normalizePersianText(s.fullName).toLowerCase();
      const num = normalizeDigits(s.studentNumber).toLowerCase();
      const phone = normalizeDigits(s.phone).toLowerCase();
      return name.includes(q) || num.includes(q) || phone.includes(q);
    });
  }, [sortedStudents, searchQuery]);

  const present = students.filter((s) => (statuses[s.id] ?? 'PRESENT') === 'PRESENT').length;
  const absent = students.filter((s) => statuses[s.id] === 'ABSENT').length;
  const late = students.filter((s) => statuses[s.id] === 'LATE').length;
  const attendancePercent =
    students.length === 0 ? 0 : Math.floor(((present + late) * 100) / students.length);

  const handleSave = () => {
    if (!activeSession) return;
    const records = students.map((student) => {
      const studentStatus: AttendanceStatus = statuses[student.id] ?? 'PRESENT';
      return {
        studentId: student.id,
        status: studentStatus,
        absenceType: (studentStatus === 'ABSENT' || studentStatus === 'LATE'
          ? (absenceTypes[student.id] ?? 'UNEXCUSED')
          : 'NONE') as AbsenceType,
        note: notes[student.id] ?? '',
      };
    });
    onSaveAttendance(
      { ...activeSession, note: sessionNoteDraft.trim() },
      records,
    );
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-3 pb-28 gap-3.5">
      {/* Top Horizontal Sessions Strip: + جلسه جدید alongside date chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        <button
          type="button"
          onClick={onNewSessionClick}
          className={`h-[44px] px-4 rounded-[12px] shrink-0 font-bold text-[13.5px] flex items-center gap-1.5 transition cursor-pointer ${
            course.isActive
              ? 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_3px_10px_rgba(15,118,110,0.22)]'
              : 'bg-slate-200 text-slate-500'
          }`}
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span>جلسه جدید</span>
        </button>

        {activeSession && activeSession.id === 0 && (
          <button
            type="button"
            onClick={() => onSelectSession(0)}
            className="h-[44px] px-3.5 rounded-[12px] bg-[#F0FDFA] border-2 border-[#0F766E] text-[#0F766E] text-[13.5px] font-bold flex items-center justify-center shrink-0 whitespace-nowrap cursor-pointer"
          >
            {persianDayMonth(activeSession.dateMillis).day}{' '}
            {persianDayMonth(activeSession.dateMillis).month}
          </button>
        )}

        {sessions.map((session) => {
          const isSelected = activeSession?.id === session.id;
          const dm = persianDayMonth(session.dateMillis);
          return (
            <button
              key={session.id}
              type="button"
              onClick={() => onSelectSession(session.id)}
              className={`h-[44px] px-3.5 rounded-[12px] text-[13.5px] font-bold flex items-center justify-center shrink-0 whitespace-nowrap transition cursor-pointer ${
                isSelected
                  ? 'bg-[#F0FDFA] border-2 border-[#0F766E] text-[#0F766E]'
                  : 'bg-white border border-slate-200 text-[#0F172A] hover:border-slate-300'
              }`}
            >
              {dm.day} {dm.month}
            </button>
          );
        })}
      </div>

      {!course.isActive && (
        <div className="rounded-[14px] bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C]">
          این کلاس غیرفعال است؛ برای ثبت جلسه‌ی جدید آن را از ویرایش کلاس فعال کنید.
        </div>
      )}

      {/* Inside Class Empty State (no session selected) */}
      {!activeSession ? (
        <div className="rounded-[22px] bg-white border border-slate-100 shadow-[0_2px_14px_rgba(15,23,42,0.05)] px-5 py-7 flex flex-col items-center text-center gap-5">
          <p className="text-[15.5px] font-bold text-[#0F172A] leading-relaxed max-w-[290px]">
            {students.length === 0
              ? 'هنوز دانشجویی در این کلاس ثبت نشده است. ابتدا دانشجویان را اضافه کنید.'
              : 'ابتدا یک جلسه جدید تعریف یا جلسات قبلی را انتخاب نمایید.'}
          </p>

          {/* Minimal emerald-themed vector illustration */}
          <svg
            viewBox="0 0 220 144"
            className="w-[210px] h-[138px] select-none"
            aria-hidden="true"
          >
            {/* Row 1: checked */}
            <circle cx="28" cy="36" r="10.5" fill="#0F766E" />
            <path
              d="M23.5 36.2 l3.2 3.2 l6 -6.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="48" y="29" width="60" height="6" rx="3" fill="#0F766E" />
            <rect x="48" y="39" width="44" height="5" rx="2.5" fill="#99F6E4" />

            {/* Row 2: pending */}
            <circle cx="28" cy="72" r="7.5" fill="#E2E8F0" />
            <rect x="48" y="65" width="60" height="6" rx="3" fill="#CBD5E1" />
            <rect x="48" y="75" width="38" height="5" rx="2.5" fill="#E2E8F0" />

            {/* Row 3: checked */}
            <circle cx="28" cy="108" r="10.5" fill="#0F766E" />
            <path
              d="M23.5 108.2 l3.2 3.2 l6 -6.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="48" y="101" width="60" height="6" rx="3" fill="#0F766E" />
            <rect x="48" y="111" width="48" height="5" rx="2.5" fill="#99F6E4" />

            {/* Stylized teacher figure in sage-emerald */}
            <path
              d="M151 28 C148 18, 169 17, 173 28 L175 40 L149 40 Z"
              fill="#1E293B"
            />
            <circle cx="161" cy="40" r="14" fill="#FBD3C1" />
            <path
              d="M148 35 C152 27, 168 25, 174 34 C170 30, 155 29, 148 35 Z"
              fill="#1E293B"
            />
            <circle cx="156" cy="41" r="1.4" fill="#1E293B" />
            <circle cx="165" cy="41" r="1.4" fill="#1E293B" />
            <path
              d="M158 46 Q161 48.5 164 46"
              fill="none"
              stroke="#C97B63"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <rect x="157" y="53" width="8" height="8" rx="3" fill="#F5BCA6" />
            <path
              d="M132 134 C132 88, 141 60, 161 60 C181 60, 192 88, 192 134 Z"
              fill="#A7BFA8"
            />
            <path
              d="M142 94 L126 88 L128 74 L164 78 L161 95 Z"
              fill="#FFFFFF"
              stroke="#E2E8F0"
              strokeWidth="1.5"
            />
            <ellipse cx="160" cy="83" rx="9" ry="5" fill="#FBD3C1" />
            <path d="M174 72 L188 122 L177 125 L168 85 Z" fill="#95B096" />
          </svg>

          <div className="w-full max-w-[260px] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onImportExcelClick}
              className="w-full h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-slate-200 text-[#0F766E] text-[13.5px] font-bold hover:bg-[#F0FDFA] shadow-xs cursor-pointer transition"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>ورود دانشجویان از اکسل</span>
            </button>
            <button
              type="button"
              onClick={onDownloadExcelTemplate}
              className="w-full h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-[12px] bg-white border border-slate-200 text-[#0F172A] text-[13.5px] font-semibold hover:bg-slate-50 shadow-xs cursor-pointer transition"
            >
              <Download className="w-4 h-4 shrink-0 text-slate-600" />
              <span>فایل نمونه اکسل</span>
            </button>
          </div>
        </div>
      ) : (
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
                    نرخ حضور این جلسه
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded-full text-[12px] font-bold whitespace-nowrap tabular-nums ${
                    absent > 0
                      ? 'bg-[#FFE4E6] text-[#BE123C]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {toPersianDigits(absent)} غایب
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-[12px] font-bold whitespace-nowrap tabular-nums ${
                    late > 0
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {toPersianDigits(late)} تأخیر
                </span>
              </div>
            </div>

            {/* Subtle metadata row preserving session edit/delete & date */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[12px] text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-600 shrink-0">
                  جلسه {toPersianDigits(activeSession.sessionNumber)}
                </span>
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
              <span>ورود از اکسل</span>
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

          {/* Students List */}
          {students.length === 0 ? (
            <div className="rounded-[20px] bg-white border border-slate-100 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <EmptyState
                title="هنوز دانشجویی در این کلاس ثبت نشده است"
                subtitle="با دکمه‌ی «+ دانشجو جدید» یا «ورود از اکسل» دانشجو اضافه کنید."
              />
            </div>
          ) : visibleStudents.length === 0 ? (
            <div className="rounded-[20px] bg-white border border-slate-100 p-6 text-center text-[13.5px] text-slate-500">
              دانشجویی با عبارت جستجو‌شده پیدا نشد.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {visibleStudents.map((student, idx) => {
                const status: AttendanceStatus = statuses[student.id] ?? 'PRESENT';
                const absenceType: AbsenceType = absenceTypes[student.id] ?? 'UNEXCUSED';
                const noteVal = notes[student.id] ?? '';
                const showNoteInput = Boolean(
                  expandedNotes[student.id] || noteVal.trim().length > 0,
                );

                const edgeColor =
                  status === 'PRESENT'
                    ? '#6EE7B7'
                    : status === 'ABSENT'
                      ? '#FDA4AF'
                      : '#FCD34D';

                const numBadgeCls =
                  status === 'PRESENT'
                    ? 'bg-[#D1FAE5] text-[#065F46]'
                    : status === 'ABSENT'
                      ? 'bg-[#FFE4E6] text-[#BE123C]'
                      : 'bg-[#FEF3C7] text-[#B45309]';

                return (
                  <div
                    key={student.id}
                    className="relative overflow-hidden rounded-[18px] bg-white border border-slate-100 p-3.5 pr-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3"
                  >
                    {/* Right-edge subtle status stripe */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 right-0 w-[4px]"
                      style={{ backgroundColor: edgeColor }}
                    />

                    {/* Row 1: Number badge, Full name, Student number, Edit/Delete */}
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
                          <p className="text-[12.5px] text-slate-500 mt-0.5 tabular-nums">
                            {toPersianDigits(student.studentNumber)}
                          </p>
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

                    {/* Row 2: 3-state attendance switch + compact Note chip */}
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
                          showNoteInput
                            ? 'bg-slate-100 border-slate-300 text-[#0F172A]'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                        <span>توضیحات</span>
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
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNotes((prev) => ({ ...prev, [student.id]: val }));
                          onChanged();
                        }}
                        placeholder="توضیحات اختیاری..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F8FAFC] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                      />
                    )}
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
          </div>
        </>
      )}

      {/* Floating Bottom Action Bar: + دانشجو جدید (left) & ثبت نهایی (right when dirty) */}
      <div className="fixed bottom-[82px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex items-center justify-between gap-2">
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
                className={`pointer-events-auto h-[50px] px-5 rounded-full active:scale-[0.98] font-bold text-[14.5px] flex items-center gap-2 transition cursor-pointer ${
                  showSave
                    ? 'bg-white hover:bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] shadow-[0_6px_18px_rgba(15,23,42,0.12)]'
                    : 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_8px_20px_rgba(15,118,110,0.3)]'
                }`}
              >
                <Plus className="w-5 h-5" strokeWidth={2.4} />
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
                  onUpdateSession({ ...editTarget, dateMillis: millis, note: trimmed });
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
    </div>
  );
};
