import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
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

  useEffect(() => {
    if (!activeSession) {
      setStatuses({});
      setNotes({});
      setAbsenceTypes({});
      setExpandedNotes({});
      return;
    }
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
  }, [activeSession?.id, initialRecords]);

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
        absenceType: (studentStatus === 'ABSENT'
          ? (absenceTypes[student.id] ?? 'UNEXCUSED')
          : 'NONE') as AbsenceType,
        note: notes[student.id] ?? '',
      };
    });
    onSaveAttendance(activeSession, records);
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-2 pb-28 gap-3.5">
      {/* Top Horizontal Sessions Strip: + جلسه جدید alongside previous sessions */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={onNewSessionClick}
          className={`h-[64px] px-4 rounded-[16px] shrink-0 font-semibold text-[15px] flex items-center gap-1.5 transition cursor-pointer ${
            course.isActive
              ? 'bg-[#DCE4FF] hover:bg-[#cdd8ff] text-[#1D2B4F]'
              : 'bg-gray-200 text-gray-500'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>جلسه جدید</span>
        </button>

        {activeSession && activeSession.id === 0 && (
          <button
            type="button"
            onClick={() => onSelectSession(0)}
            className="min-w-[68px] h-[64px] px-3 rounded-[16px] bg-white border-2 border-[#2D3D63] flex flex-col items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="text-[16px] font-bold text-[#1D2228]">
              {persianDayMonth(activeSession.dateMillis).day}
            </span>
            <span className="text-[12px] text-[#2D3D63] font-medium">
              {persianDayMonth(activeSession.dateMillis).month}
            </span>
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
              className={`min-w-[68px] h-[64px] px-3 rounded-[16px] bg-white flex flex-col items-center justify-center shrink-0 transition cursor-pointer ${
                isSelected
                  ? 'border-2 border-[#2D3D63] shadow-xs'
                  : 'border border-gray-200 hover:border-gray-300'
              }`}
            >
              <span className="text-[16px] font-bold text-[#1D2228]">{dm.day}</span>
              <span className="text-[12px] text-gray-500">{dm.month}</span>
            </button>
          );
        })}
      </div>

      {!course.isActive && (
        <div className="rounded-[16px] bg-[#FCE4EC] border border-[#E5738A]/50 px-3.5 py-2.5 text-[13px] text-[#C23B58]">
          این کلاس غیرفعال است؛ برای ثبت جلسه‌ی جدید آن را از ویرایش کلاس فعال کنید.
        </div>
      )}

      {/* When no session is selected, show clean empty state matching prompt */}
      {!activeSession ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 text-center gap-5">
          <p className="text-[16px] font-medium text-[#1D2228] leading-relaxed max-w-[300px]">
            {students.length === 0
              ? 'هنوز دانشجویی در این کلاس ثبت نشده است. ابتدا دانشجویان را اضافه کنید.'
              : 'ابتدا یک جلسه جدید تعریف یا جلسات قبلی را انتخاب نمایید.'}
          </p>

          {/* Clean vector attendance checklist illustration */}
          <svg
            viewBox="0 0 220 150"
            className="w-[210px] h-[144px] select-none"
            aria-hidden="true"
          >
            {/* Checklist rows */}
            <circle cx="28" cy="40" r="10" fill="none" stroke="#6D63FF" strokeWidth="1.8" />
            <path d="M23 40 l4 4 l7 -8" fill="none" stroke="#6D63FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="48" y="32" width="66" height="14" rx="7" fill="#6D63FF" />

            <circle cx="28" cy="74" r="7" fill="#D5DCE8" />
            <rect x="48" y="67" width="66" height="14" rx="7" fill="#D5DCE8" />

            <circle cx="28" cy="108" r="10" fill="none" stroke="#6D63FF" strokeWidth="1.8" />
            <path d="M23 108 l4 4 l7 -8" fill="none" stroke="#6D63FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="48" y="100" width="66" height="14" rx="7" fill="#6D63FF" />

            {/* Stylized person */}
            <ellipse cx="164" cy="36" rx="18" ry="17" fill="#181926" />
            <circle cx="158" cy="42" r="14" fill="#F29EB0" />
            <path
              d="M126 138 C126 95, 138 66, 162 66 C186 66, 198 92, 198 138 Z"
              fill="#ECEFF4"
            />
            <rect x="128" y="76" width="38" height="18" rx="9" fill="#F29EB0" />
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onImportExcelClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-gray-200 text-[#1E7E52] text-[13px] font-semibold hover:bg-[#F8FBF9] shadow-xs cursor-pointer transition"
            >
              <Upload className="w-4 h-4" />
              <span>ورود دانشجویان از اکسل</span>
            </button>
            <button
              type="button"
              onClick={onDownloadExcelTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF2FF] border border-[#CFDDFF] text-[#23408E] text-[13px] font-semibold hover:bg-[#DCE4FF] shadow-xs cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              <span>فایل نمونه اکسل</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Session Summary Card */}
          <div className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3.5">
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-4 h-4 text-gray-500 shrink-0" />
                <span className="text-[14px] font-semibold text-[#1D2228] truncate">
                  {persianFullDate(activeSession.dateMillis)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeSession.id !== 0 && (
                  <>
                    <button
                      type="button"
                      aria-label="ویرایش جلسه"
                      onClick={() => {
                        setEditTarget(activeSession);
                        setEditDate(persianDate(activeSession.dateMillis));
                        setEditNote(activeSession.note);
                      }}
                      className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="حذف جلسه"
                      onClick={() => setDeleteTarget(activeSession)}
                      className="p-1.5 rounded-full hover:bg-[#FCE4EC] text-[#C23B58] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCF3E7] text-[#1E7E52] text-[13px] font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#2FA06A]" />
                  <span>جلسه {toPersianDigits(activeSession.sessionNumber)}</span>
                </span>
              </div>
            </div>

            {activeSession.note.trim() && (
              <p className="text-[12.5px] text-gray-500 bg-[#F5F6F8] rounded-xl px-3 py-1.5">
                {activeSession.note}
              </p>
            )}

            {/* Middle Row: Stats & Donut Ring */}
            <div className="flex items-center justify-between gap-4 py-1">
              <div className="flex flex-col gap-1">
                <span className="text-[13px] text-gray-500">مجموع نرخ حضور این جلسه</span>
                <span className="text-[24px] font-bold text-[#1E7E52]">
                  {students.length === 0
                    ? 'بدون دانشجو'
                    : `${toPersianDigits(attendancePercent)}٪ حاضر`}
                </span>
                <span className="text-[13px] text-gray-500">
                  {students.length === 0
                    ? 'ابتدا دانشجو اضافه کنید'
                    : `${toPersianDigits(present + late)} دانشجو از ${toPersianDigits(students.length)} نفر`}
                </span>
              </div>
              <CircularProgress
                percent={attendancePercent}
                size={84}
                strokeWidth={10}
                color="#2FA06A"
                trackColor="#E5E7EB"
                hideLabel
              />
            </div>

            {/* 3 Clean Summary Tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              <div
                className={`rounded-[16px] border py-2.5 px-2 flex flex-col items-center justify-center gap-1 min-h-[68px] transition-colors ${
                  present > 0
                    ? 'bg-[#EDF8F2] border-[#B6E2CA] text-[#1E7E52]'
                    : 'bg-[#F6F7F9] border-gray-200/80 text-gray-400'
                }`}
              >
                <div className="flex items-center gap-1 text-[11.5px] font-semibold">
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} />
                  <span>حاضرین</span>
                </div>
                {present > 0 ? (
                  <div className="flex items-baseline gap-1">
                    <span className="text-[19px] font-extrabold leading-none">
                      {toPersianDigits(present)}
                    </span>
                    <span className="text-[11.5px] font-medium opacity-80">نفر</span>
                  </div>
                ) : (
                  <span className="text-[13.5px] font-semibold">ندارد</span>
                )}
              </div>

              <div
                className={`rounded-[16px] border py-2.5 px-2 flex flex-col items-center justify-center gap-1 min-h-[68px] transition-colors ${
                  absent > 0
                    ? 'bg-[#FDF1F4] border-[#F2C2CE] text-[#C23B58]'
                    : 'bg-[#F6F7F9] border-gray-200/80 text-gray-400'
                }`}
              >
                <div className="flex items-center gap-1 text-[11.5px] font-semibold">
                  <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} />
                  <span>غایبین</span>
                </div>
                {absent > 0 ? (
                  <div className="flex items-baseline gap-1">
                    <span className="text-[19px] font-extrabold leading-none">
                      {toPersianDigits(absent)}
                    </span>
                    <span className="text-[11.5px] font-medium opacity-80">نفر</span>
                  </div>
                ) : (
                  <span className="text-[13.5px] font-semibold">ندارد</span>
                )}
              </div>

              <div
                className={`rounded-[16px] border py-2.5 px-2 flex flex-col items-center justify-center gap-1 min-h-[68px] transition-colors ${
                  late > 0
                    ? 'bg-[#FEF7EC] border-[#F0D3A5] text-[#B8741E]'
                    : 'bg-[#F6F7F9] border-gray-200/80 text-gray-400'
                }`}
              >
                <div className="flex items-center gap-1 text-[11.5px] font-semibold">
                  <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                  <span>تأخیر</span>
                </div>
                {late > 0 ? (
                  <div className="flex items-baseline gap-1">
                    <span className="text-[19px] font-extrabold leading-none">
                      {toPersianDigits(late)}
                    </span>
                    <span className="text-[11.5px] font-medium opacity-80">نفر</span>
                  </div>
                ) : (
                  <span className="text-[13.5px] font-semibold">ندارد</span>
                )}
              </div>
            </div>
          </div>

          {/* Student List Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <h3 className="font-bold text-[16px] text-[#1D2228]">لیست دانشجویان:</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {students.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSwapConfirm(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-[#3955B2] text-[12px] font-medium hover:bg-[#F4F7FF] cursor-pointer transition"
                  title="جابجایی نام و نام خانوادگی همه دانشجویان کلاس"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>جابجایی نام/فامیل</span>
                </button>
              )}
              <button
                type="button"
                onClick={onImportExcelClick}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-[#1E7E52] text-[12px] font-medium hover:bg-[#F8FBF9] cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>ورود از اکسل</span>
              </button>
              <button
                type="button"
                onClick={onDownloadExcelTemplate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-[#23408E] text-[12px] font-medium hover:bg-[#EEF2FF] cursor-pointer transition"
                title="دانلود فایل خالی اکسل استاندارد برای ورود دانشجویان"
              >
                <Download className="w-3.5 h-3.5" />
                <span>نمونه اکسل</span>
              </button>
              <button
                type="button"
                onClick={() => setSortAsc((s) => !s)}
                className="inline-flex items-center gap-1 text-[12.5px] text-gray-600 hover:text-[#1D2228] cursor-pointer px-1"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>نام ({sortAsc ? 'صعودی' : 'نزولی'})</span>
              </button>
            </div>
          </div>

          {/* Students List */}
          {students.length === 0 ? (
            <div className="rounded-[22px] bg-white p-6">
              <EmptyState
                title="هنوز دانشجویی در این کلاس ثبت نشده است"
                subtitle="با دکمه‌ی «+ دانشجو جدید» یا «ورود از اکسل» دانشجو اضافه کنید."
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {sortedStudents.map((student, idx) => {
                const status: AttendanceStatus = statuses[student.id] ?? 'PRESENT';
                const absenceType: AbsenceType = absenceTypes[student.id] ?? 'UNEXCUSED';
                const noteVal = notes[student.id] ?? '';
                const showNoteInput = Boolean(
                  expandedNotes[student.id] || noteVal.trim().length > 0,
                );
                const isAltRow = idx % 2 === 1;
                const cardSurfaceCls =
                  status === 'PRESENT'
                    ? isAltRow
                      ? 'bg-[#E2F5EA] border-[#B6E2C8]'
                      : 'bg-[#EDF9F2] border-[#C4E9D3]'
                    : status === 'ABSENT'
                      ? isAltRow
                        ? 'bg-[#FCE4E9] border-[#F0BBC7]'
                        : 'bg-[#FDEFF2] border-[#F4C8D2]'
                      : isAltRow
                        ? 'bg-[#FDF2DF] border-[#EED09D]'
                        : 'bg-[#FEF7EA] border-[#F2D9AE]';
                const numBadgeCls =
                  status === 'PRESENT'
                    ? 'bg-[#CBEBD8] text-[#175B3A]'
                    : status === 'ABSENT'
                      ? 'bg-[#F7CED7] text-[#9A223D]'
                      : 'bg-[#F7E0B5] text-[#8A5310]';

                return (
                  <div
                    key={student.id}
                    className={`rounded-[22px] p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex flex-col gap-3 border transition-colors ${cardSurfaceCls}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1 min-w-0">
                        <span
                          className={`w-6 h-6 mt-0.5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${numBadgeCls}`}
                        >
                          {toPersianDigits(idx + 1)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[16.5px] text-[#1D2228] leading-snug">
                            {student.fullName}
                          </p>
                          <p className="text-[12.5px] text-gray-500 mt-0.5">
                            {toPersianDigits(student.studentNumber)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label="ویرایش دانشجو"
                          onClick={() => onEditStudent(student)}
                          className="p-1.5 rounded-full hover:bg-black/5 text-gray-500 hover:text-[#1D2228] cursor-pointer transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="حذف دانشجو از کلاس"
                          onClick={() => setRemoveStudentTarget(student)}
                          className="p-1.5 rounded-full hover:bg-[#FCE4EC] text-gray-400 hover:text-[#C23B58] cursor-pointer transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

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
                            ? 'bg-[#C4ECD5] border-[#238653] text-[#145332] font-bold'
                            : key === 'ABSENT'
                              ? 'bg-[#F8CBD5] border-[#C23B58] text-[#8C1C36] font-bold'
                              : 'bg-[#FADFA9] border-[#C97B1A] text-[#824B0A] font-bold';
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setStatuses((prev) => ({ ...prev, [student.id]: key }));
                              onChanged();
                            }}
                            className={`flex-1 h-[36px] rounded-[11px] text-[12.5px] border transition cursor-pointer ${
                              selected
                                ? selectedCls
                                : 'bg-white/90 border-gray-200 text-gray-700 hover:bg-white font-medium'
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
                        className={`h-[36px] px-3 rounded-[11px] text-[12.5px] font-medium border flex items-center gap-1 transition cursor-pointer ${
                          showNoteInput
                            ? 'bg-gray-100 border-gray-300 text-[#1D2228]'
                            : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>توضیحات</span>
                      </button>
                    </div>

                    {status === 'ABSENT' && (
                      <div className="flex items-center justify-between bg-[#FCE4EC]/50 rounded-xl px-3 py-1.5">
                        <span className="text-[12.5px] text-gray-600">نوع غیبت:</span>
                        <button
                          type="button"
                          onClick={() => {
                            setAbsenceTypes((prev) => ({
                              ...prev,
                              [student.id]: absenceType === 'EXCUSED' ? 'UNEXCUSED' : 'EXCUSED',
                            }));
                            onChanged();
                          }}
                          className="text-[13px] font-semibold text-[#C23B58] hover:underline cursor-pointer"
                        >
                          {absenceType === 'EXCUSED'
                            ? 'موجه (تغییر به غیرموجه)'
                            : 'غیرموجه (تغییر به موجه)'}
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
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-[#F9FAFB] text-[13px] focus:outline-none focus:border-[#2FA06A]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Floating Bottom Action Bar: + دانشجو جدید & ثبت نهایی */}
      <div className="fixed bottom-[82px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex items-center justify-between gap-2">
        {activeSession && students.length > 0 && (dirty || activeSession.id === 0) ? (
          <button
            type="button"
            onClick={handleSave}
            className="pointer-events-auto h-[50px] px-5 rounded-[18px] bg-[#1E7E52] hover:bg-[#196b45] text-white font-semibold text-[14.5px] flex items-center gap-2 shadow-[0_4px_14px_rgba(30,126,82,0.28)] transition cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>ثبت نهایی</span>
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={onAddStudentClick}
          className="pointer-events-auto h-[50px] px-5 rounded-[18px] bg-[#DCE4FF] hover:bg-[#cdd8ff] text-[#1D2B4F] font-semibold text-[14.5px] flex items-center gap-2 shadow-[0_4px_14px_rgba(30,45,90,0.16)] transition cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>دانشجو جدید</span>
        </button>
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
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-[#176B45] hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (!editTarget) return;
                const millis = jalaliToMillis(editDate);
                if (millis !== null) {
                  onUpdateSession({ ...editTarget, dateMillis: millis, note: editNote.trim() });
                  setEditTarget(null);
                  setShowEditPicker(false);
                }
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#238653] hover:bg-[#238653]/10 cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <DateField label="تاریخ جلسه" value={editDate} onClick={() => setShowEditPicker(true)} />
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-gray-600">توضیحات</span>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#238653]"
              placeholder="توضیحات"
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
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-[#176B45] hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (deleteTarget) onDeleteSession(deleteTarget.id);
                setDeleteTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C64D4D] hover:bg-[#C64D4D]/10 cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-gray-700 leading-relaxed">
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
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (removeStudentTarget) onRemoveStudent(removeStudentTarget);
                setRemoveStudentTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-gray-700 leading-relaxed">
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
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                onSwapNamesOrder();
                setShowSwapConfirm(false);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#3955B2] hover:bg-[#DCE4FF]/60 cursor-pointer"
            >
              اعمال برای همه
            </button>
          </>
        }
      >
        <p className="text-gray-700 leading-relaxed">
          ترتیب نمایش نام همه‌ی دانشجویان این کلاس (مثلاً «علی رضایی» به «رضایی علی») جابجا شود؟
        </p>
      </ModalDialog>
    </div>
  );
};
