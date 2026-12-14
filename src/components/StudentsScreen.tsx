import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, GraduationCap, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { Course, Student, StudentReport } from '../types';
import {
  formatCourseWithSchedule,
  normalizeDigits,
  normalizePersianText,
  toPersianDigits,
} from '../utils/persian';
import { EmptyState, ModalDialog } from './CommonUI';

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
}

const COURSE_TAG_STYLES = [
  'bg-[#E5EDFF] text-[#23408E] border border-[#CFDDFF]',
  'bg-[#E1F5EE] text-[#17694B] border border-[#BDE8D8]',
  'bg-[#E3F4FA] text-[#195E7A] border border-[#BEE5F3]',
] as const;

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
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Student | null>(null);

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
    <div className="flex flex-col flex-1 px-4 pt-2 pb-24 gap-3">
      {/* Class Filter Bar */}
      <div className="w-full rounded-[18px] bg-white px-3.5 py-2.5 shadow-[0_1px_6px_rgba(0,0,0,0.03)] flex items-center gap-2.5">
        <GraduationCap className="w-5 h-5 text-[#3955B2] shrink-0" />
        <span className="text-[13.5px] font-semibold text-gray-600 shrink-0">کلاس:</span>
        <select
          value={selectedCourseId}
          onChange={(e) => onSelectCourse(Number(e.target.value))}
          className="flex-1 min-w-0 bg-transparent text-[14.5px] font-bold text-[#1D2228] focus:outline-none cursor-pointer"
        >
          <option value={0}>همه‌ی کلاس‌ها ({toPersianDigits(courses.length)} کلاس)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCourseWithSchedule(c)}
            </option>
          ))}
        </select>
      </div>

      {/* Search Bar */}
      <div className="w-full rounded-[18px] bg-white px-4 py-3 shadow-[0_1px_6px_rgba(0,0,0,0.03)] flex items-center gap-2.5">
        <Search className="w-5 h-5 text-gray-500 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجوی نام یا کد دانشجویی..."
          className="w-full bg-transparent text-[14.5px] text-[#1D2228] placeholder:text-gray-400 focus:outline-none"
        />
      </div>

      {/* Excel Import & Standard Empty Template Row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onImportExcel}
          className="flex-1 h-[46px] rounded-full bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] font-semibold text-[14px] flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span>افزودن از اکسل</span>
        </button>
        <button
          type="button"
          onClick={onDownloadExcelTemplate}
          className="h-[46px] px-4 rounded-full bg-white hover:bg-[#F0F4FF] border border-[#C7D4FA] text-[#1D2B4F] font-semibold text-[13px] flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer"
          title="دانلود فایل خالی اکسل استاندارد"
        >
          <Download className="w-4 h-4 text-[#1E7E52] shrink-0" />
          <span>نمونه اکسل</span>
        </button>
      </div>

      {/* Student Cards */}
      {students.length === 0 ? (
        <div className="rounded-[22px] bg-white p-6">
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
        <div className="rounded-[22px] bg-white p-8 text-center text-gray-500 text-[13.5px]">
          دانشجویی با این مشخصات پیدا نشد.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredStudents.map((s, idx) => {
            const rep = reportByStudentId.get(s.id);
            const presentSessions = (rep?.presentCount ?? 0) + (rep?.lateCount ?? 0);
            const absentSessions = rep?.absentCount ?? 0;
            const total = presentSessions + absentSessions;
            const percent = total === 0 ? 100 : Math.round((presentSessions * 100) / total);
            const enrolledCourses = studentCoursesMap[s.id] ?? [];

            return (
              <div
                key={s.id}
                onClick={() => onSelectStudent(s)}
                className="rounded-[22px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-transparent hover:border-[#C7D2FE] flex flex-col gap-3 cursor-pointer transition"
              >
                <div className="flex items-start gap-2.5">
                  <span className="w-6 h-6 mt-0.5 rounded-full bg-[#DCE4FF] text-[#1D2B4F] flex items-center justify-center font-bold text-[11px] shrink-0">
                    {toPersianDigits(idx + 1)}
                  </span>

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[16.5px] text-[#1D2228] leading-snug">
                      {s.fullName}
                    </p>
                    <p className="text-[13px] text-gray-500 truncate mt-0.5">
                      شماره: {toPersianDigits(s.studentNumber)}
                      {s.phone ? ` · ${toPersianDigits(s.phone)}` : ''}
                    </p>
                    {selectedCourseId === 0 && enrolledCourses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {enrolledCourses.map((title, tagIdx) => (
                          <span
                            key={title}
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              COURSE_TAG_STYLES[tagIdx % COURSE_TAG_STYLES.length]
                            }`}
                          >
                            {title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      aria-label="ویرایش دانشجو"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(s);
                      }}
                      className="p-2 rounded-full hover:bg-black/5 text-gray-500 hover:text-[#1D2228] cursor-pointer transition"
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
                      className="p-2 rounded-full hover:bg-[#FCE4EC] text-gray-400 hover:text-[#C23B58] cursor-pointer transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Attendance Stats Strip */}
                <div className="rounded-[14px] bg-[#F4F5F7] px-3 py-2 flex items-center justify-between gap-2 text-[12.5px] font-medium text-[#1D2228]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#1E7E52] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                    <span>حضور: {toPersianDigits(presentSessions)} جلسه</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-[#C63D3D] text-white flex items-center justify-center shrink-0">
                      <X className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                    <span>غیبت: {toPersianDigits(absentSessions)} جلسه</span>
                  </div>

                  <span className="font-semibold text-[#1D2228]">
                    درصد: {toPersianDigits(percent)}٪
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + دانشجو جدید button */}
      <div className="fixed bottom-[82px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
        <button
          type="button"
          onClick={onAdd}
          className="pointer-events-auto h-[52px] px-5 rounded-[18px] bg-[#DCE4FF] hover:bg-[#ced9ff] active:scale-[0.98] text-[#1D2B4F] font-semibold text-[15px] flex items-center gap-2 shadow-[0_4px_14px_rgba(30,45,90,0.16)] transition cursor-pointer"
        >
          <Plus className="w-5 h-5" />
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
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (removeTarget) onRemove(removeTarget);
                setRemoveTarget(null);
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
            >
              حذف
            </button>
          </>
        }
      >
        <p className="text-gray-700 leading-relaxed">
          {selectedCourseId === 0
            ? `«${removeTarget?.fullName}» از همه‌ی کلاس‌ها و سوابق حضور و غیاب حذف می‌شود.`
            : `«${removeTarget?.fullName}» از این کلاس و حضور و غیاب‌های ثبت‌شده‌اش در همین کلاس حذف می‌شود.`}
        </p>
      </ModalDialog>
    </div>
  );
};
