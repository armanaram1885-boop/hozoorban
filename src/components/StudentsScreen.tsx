import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Share2,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Course, Student, StudentReport } from '../types';
import {
  formatCourseWithSchedule,
  normalizeDigits,
  normalizePersianText,
  toPersianDigits,
} from '../utils/persian';
import { shareStudentStatus } from '../utils/shareStudent';
import { CircularProgress, EmptyState, ModalDialog } from './CommonUI';

interface StudentsScreenProps {
  courses: Course[];
  selectedCourseId: number;
  onSelectCourse: (courseId: number) => void;
  studentCoursesMap: Record<number, string[]>;
  students: Student[];
  reports: StudentReport[];
  onAdd: () => void;
  onImportExcel: () => void;
  onDownloadExcelTemplate: () => void;
  onSelectStudent: (student: Student) => void;
  onEdit: (student: Student) => void;
  onRemove: (student: Student) => void;
  onNotify?: (msg: string) => void;
}

export const StudentsScreen: React.FC<StudentsScreenProps> = ({
  courses,
  selectedCourseId,
  onSelectCourse,
  studentCoursesMap,
  students,
  reports,
  onAdd,
  onImportExcel,
  onDownloadExcelTemplate,
  onSelectStudent,
  onEdit,
  onRemove,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Student | null>(null);
  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );
  const courseMaxAbsences =
    selectedCourseObj && typeof selectedCourseObj.maxAbsences === 'number'
      ? selectedCourseObj.maxAbsences
      : selectedCourseObj
        ? 3
        : 0;

  useEffect(() => {
    const onCloseModal = (e: Event) => {
      if (removeTarget) {
        e.preventDefault();
        setRemoveTarget(null);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [removeTarget]);

  const reportByStudentId = useMemo(() => {
    const map = new Map<number, StudentReport>();
    reports.forEach((r) => map.set(r.studentId, r));
    return map;
  }, [reports]);

  const filteredStudents = useMemo(() => {
    const q = normalizePersianText(normalizeDigits(searchQuery)).toLowerCase();
    if (!q) return students;
    return students.filter((s) => {
      const name = normalizePersianText(s.fullName).toLowerCase();
      const num = normalizeDigits(s.studentNumber).toLowerCase();
      const phone = normalizeDigits(s.phone).toLowerCase();
      return name.includes(q) || num.includes(q) || phone.includes(q);
    });
  }, [students, searchQuery]);

  const selectedCourseTitle =
    courses.find((c) => c.id === selectedCourseId)?.title ?? 'همه‌ی کلاس‌ها';

  return (
    <div className="flex flex-col flex-1 px-4 pt-2.5 pb-28 gap-3">
      {/* Mint Class Filter Bar */}
      <div className="relative w-full h-[48px] rounded-full bg-[#DCF5EC] px-4 flex items-center gap-2 shadow-[0_2px_10px_rgba(15,118,110,0.08)]">
        <GraduationCap className="w-5 h-5 text-[#0F6A52] shrink-0" />
        <span className="text-[13.5px] font-semibold text-[#0F6A52] shrink-0">کلاس:</span>
        <select
          value={selectedCourseId}
          onChange={(e) => onSelectCourse(Number(e.target.value))}
          className="flex-1 min-w-0 appearance-none bg-transparent text-[14px] font-bold text-[#0F172A] focus:outline-none cursor-pointer pl-6"
        >
          <option value={0}>همه‌ی کلاس‌ها ({toPersianDigits(courses.length)} کلاس)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCourseWithSchedule(c)}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 text-[#0F6A52] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {/* Rounded Search Bar */}
      <div className="w-full h-[46px] rounded-full bg-white px-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-2.5">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجوی نام یا کد دانشجویی..."
          className="w-full bg-transparent text-[13.5px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {/* Balanced Side-by-Side Excel Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onImportExcel}
          className="h-[42px] rounded-full bg-[#CCFBF1] hover:bg-[#99F6E4]/80 text-[#0F6A52] font-bold text-[13px] flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span>افزودن از اکسل</span>
        </button>
        <button
          type="button"
          onClick={onDownloadExcelTemplate}
          className="h-[42px] rounded-full bg-white hover:bg-[#F0FDFA] border border-[#0F766E]/50 text-[#0F6A52] font-bold text-[13px] flex items-center justify-center gap-1.5 transition cursor-pointer"
          title="دانلود فایل خالی اکسل استاندارد"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>نمونه اکسل</span>
        </button>
      </div>

      {/* Student Cards */}
      {students.length === 0 ? (
        <div className="rounded-[22px] bg-white border border-slate-100 p-6 shadow-[0_3px_14px_rgba(15,23,42,0.05)]">
          <EmptyState
            title={
              selectedCourseId === 0
                ? 'هنوز دانشجویی ثبت نشده است'
                : `در کلاس «${selectedCourseTitle}» دانشجویی ثبت نشده است`
            }
            subtitle="با دکمه‌ی «+ دانشجو جدید» یا «افزودن از اکسل» دانشجو اضافه کنید."
          />
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-[22px] bg-white border border-slate-100 p-8 text-center text-slate-500 text-[13.5px]">
          دانشجویی با این مشخصات پیدا نشد.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredStudents.map((s, idx) => {
            const rep = reportByStudentId.get(s.id);
            const presentSessions = (rep?.presentCount ?? 0) + (rep?.lateCount ?? 0);
            const absentSessions = rep?.absentCount ?? 0;
            const unexcusedSessions = rep?.unexcusedCount ?? 0;
            const totalScore = rep?.totalScore ?? 0;
            const total = presentSessions + absentSessions;
            const percent = total === 0 ? 100 : Math.round((presentSessions * 100) / total);
            const enrolledCourses = studentCoursesMap[s.id] ?? [];

            const isBanned = courseMaxAbsences > 0 && unexcusedSessions > courseMaxAbsences;
            const atLimit =
              !isBanned && courseMaxAbsences > 0 && unexcusedSessions === courseMaxAbsences;

            const ringColor = isBanned ? '#E11D48' : atLimit ? '#D97706' : '#059669';

            return (
              <div
                key={s.id}
                onClick={() => onSelectStudent(s)}
                className="relative overflow-hidden rounded-[22px] bg-white p-3.5 pr-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 hover:border-[#99F6E4] flex flex-col gap-3 cursor-pointer transition"
              >
                {/* Thin right-edge status stripe */}
                <span
                  aria-hidden="true"
                  className="absolute top-2 bottom-2 right-0 w-[4px] rounded-l-full"
                  style={{ backgroundColor: ringColor }}
                />

                {/* Top row: student info (right) & actions + progress ring (left) */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <span className="w-7 h-7 mt-0.5 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center font-bold text-[12px] shrink-0 tabular-nums">
                      {toPersianDigits(idx + 1)}
                    </span>

                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-[16px] text-[#0F172A] leading-snug truncate">
                        {s.fullName}
                      </p>
                      <p className="text-[12.5px] text-slate-500 truncate mt-0.5 tabular-nums">
                        شماره: {toPersianDigits(s.studentNumber)}
                        {s.phone ? ` · ${toPersianDigits(s.phone)}` : ''}
                      </p>

                      {/* Warning & Score Badges */}
                      {(isBanned || atLimit || totalScore !== 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {isBanned && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[10.5px] font-bold">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>محروم از امتحان ({toPersianDigits(unexcusedSessions)} غیبت)</span>
                            </span>
                          )}
                          {atLimit && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>در مرز محرومیت ({toPersianDigits(unexcusedSessions)} غیبت)</span>
                            </span>
                          )}
                          {totalScore !== 0 && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums ${
                                totalScore > 0
                                  ? 'bg-[#DCF5EC] text-[#0F6A52]'
                                  : 'bg-[#FFE4E6] text-[#BE123C]'
                              }`}
                            >
                              <Award className="w-3 h-3 shrink-0" />
                              <span>
                                امتیاز: {totalScore > 0 ? `+${toPersianDigits(totalScore)}` : toPersianDigits(totalScore)}
                              </span>
                            </span>
                          )}
                        </div>
                      )}

                      {s.note?.trim() && (
                        <p className="mt-1.5 inline-flex items-start gap-1 text-[11.5px] text-slate-600 bg-[#F8FAFC] border border-slate-100 rounded-lg px-2 py-1 max-w-full">
                          <StickyNote className="w-3 h-3 text-[#0F766E] shrink-0 mt-0.5" />
                          <span className="truncate">{s.note}</span>
                        </p>
                      )}

                      {selectedCourseId === 0 && enrolledCourses.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {enrolledCourses.map((title) => (
                            <span
                              key={title}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E0F5EE] text-[#0F6A52] text-[11px] font-semibold max-w-full"
                            >
                              <CalendarDays className="w-3 h-3 shrink-0" />
                              <span className="truncate">{title}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Left column: share/edit/delete icons + circular attendance ring */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label="اشتراک‌گذاری وضعیت دانشجو"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            const res = await shareStudentStatus({
                              student: s,
                              report: rep,
                              courseTitle: selectedCourseObj
                                ? formatCourseWithSchedule(selectedCourseObj)
                                : undefined,
                              maxAbsences: courseMaxAbsences || undefined,
                            });
                            if (res === 'copied') {
                              onNotify?.(`گزارش وضعیت «${s.fullName}» کپی شد و آماده ارسال است.`);
                            }
                          } catch {
                            onNotify?.('اشتراک‌گذاری گزارش ناموفق بود.');
                          }
                        }}
                        className="p-1.5 rounded-full hover:bg-[#DCF5EC] text-[#0F6A52] cursor-pointer transition"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="ویرایش دانشجو"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(s);
                        }}
                        className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 hover:text-[#0F172A] cursor-pointer transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="حذف دانشجو"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRemoveTarget(s);
                        }}
                        className="p-1.5 rounded-full hover:bg-[#FFE4E6] text-slate-400 hover:text-[#BE123C] cursor-pointer transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="relative flex items-center justify-center">
                      <CircularProgress
                        percent={percent}
                        size={64}
                        strokeWidth={6}
                        color={ringColor}
                        trackColor="#E2E8F0"
                        hideLabel
                      />
                      <div className="absolute flex flex-col items-center justify-center leading-none">
                        <span className="text-[12.5px] font-extrabold text-[#0F172A] tabular-nums">
                          {toPersianDigits(percent)}٪
                        </span>
                        <span className="text-[9.5px] font-semibold text-slate-500 mt-0.5">
                          حضور
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom 3-column attendance summary strip */}
                <div className="rounded-[14px] bg-[#F8FAFC] border border-slate-100 py-2 px-1 grid grid-cols-3 divide-x divide-x-reverse divide-slate-200/80 text-[12px] text-[#0F172A]">
                  <div className="flex items-center justify-center gap-1.5 px-1">
                    <span className="w-4 h-4 rounded-full bg-[#059669] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                    <div className="flex flex-col leading-tight">
                      <span className="text-[11px] font-semibold text-slate-600">حضور</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {toPersianDigits(presentSessions)} جلسه
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 px-1">
                    <span className="w-4 h-4 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <X className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                    <div className="flex flex-col leading-tight">
                      <span className="text-[11px] font-semibold text-slate-600">غیبت</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {toPersianDigits(absentSessions)} جلسه
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center leading-tight px-1">
                    <span className="text-[11px] font-semibold text-slate-600">درصد:</span>
                    <span className="font-extrabold text-[#0F172A] tabular-nums">
                      {toPersianDigits(percent)}٪
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + دانشجو جدید capsule button */}
      <div className="fixed bottom-[88px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
        <button
          type="button"
          onClick={onAdd}
          className="pointer-events-auto h-[50px] px-5 rounded-full bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white font-bold text-[15px] flex items-center gap-2 shadow-[0_8px_20px_rgba(15,118,110,0.3)] transition cursor-pointer"
        >
          <Plus className="w-5 h-5" strokeWidth={2.4} />
          <span>دانشجو جدید</span>
        </button>
      </div>

      <ModalDialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title={selectedCourseId === 0 ? 'حذف دانشجو' : 'حذف دانشجو از کلاس'}
        actions={
          <>
            <button
              type="button"
              onClick={() => setRemoveTarget(null)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (removeTarget) onRemove(removeTarget);
                setRemoveTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-slate-700 leading-relaxed">
          {selectedCourseId === 0
            ? `«${removeTarget?.fullName}» از همه‌ی کلاس‌ها و سوابق حضور و غیاب حذف می‌شود.`
            : `«${removeTarget?.fullName}» از این کلاس و حضور و غیاب‌های ثبت‌شده‌اش در همین کلاس حذف می‌شود.`}
        </p>
      </ModalDialog>
    </div>
  );
};
