import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  formatCourseSchedule,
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
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);
  const coursePickerRef = useRef<HTMLDivElement>(null);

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
    if (!courseMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (coursePickerRef.current && !coursePickerRef.current.contains(e.target as Node)) {
        setCourseMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCourseMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [courseMenuOpen]);

  useEffect(() => {
    const onCloseModal = (e: Event) => {
      if (removeTarget) {
        e.preventDefault();
        setRemoveTarget(null);
      } else if (courseMenuOpen) {
        e.preventDefault();
        setCourseMenuOpen(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [removeTarget, courseMenuOpen]);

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

  const selectedCourseTitle = selectedCourseObj?.title ?? 'همه‌ی کلاس‌ها';
  const selectedCourseFullLabel = selectedCourseObj
    ? formatCourseWithSchedule(selectedCourseObj)
    : '';

  return (
    <div className="flex flex-col flex-1 px-4 pt-2 pb-28 gap-3">
      {/* Custom Theme-Aware Graphical Class Dropdown (matches ReportsScreen) */}
      <div ref={coursePickerRef} className="relative z-30 w-full">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={courseMenuOpen}
          onClick={() => setCourseMenuOpen((open) => !open)}
          className={`w-full min-h-[50px] rounded-full px-4 py-2 flex items-center justify-between gap-2.5 text-right transition cursor-pointer shadow-[0_2px_10px_rgba(15,118,110,0.08)] border ${
            courseMenuOpen
              ? 'bg-[#E8F8F2] border-[#0F766E] shadow-[0_0_0_3px_rgba(15,118,110,0.08)]'
              : 'bg-[#DCF5EC] border-transparent hover:border-[#0F766E]/45'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <GraduationCap className="w-5 h-5 text-[#0F6A52] shrink-0" />
            <span className="text-[14px] font-semibold text-[#0F172A] shrink-0">کلاس:</span>
            {selectedCourseObj ? (
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-[14.5px] font-extrabold text-[#0F172A] truncate">
                  {selectedCourseObj.title}
                </span>
                {formatCourseSchedule(selectedCourseObj) && (
                  <span className="hidden xs:inline-flex sm:inline-flex px-2 py-0.5 rounded-lg bg-white/75 text-[#0F6A52] text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums">
                    {formatCourseSchedule(selectedCourseObj)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[14.5px] font-extrabold text-[#0F172A] truncate">
                همه‌ی کلاس‌ها ({toPersianDigits(courses.length)} کلاس)
              </span>
            )}
          </div>
          <ChevronDown
            className={`w-4.5 h-4.5 text-[#0F172A] shrink-0 transition-transform duration-200 ${
              courseMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {courseMenuOpen && (
          <div
            role="listbox"
            aria-label="فهرست کلاس‌ها"
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 rounded-[20px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.16)] p-2 flex flex-col gap-1 max-h-[320px] overflow-y-auto"
          >
            {/* Option: All Classes */}
            <button
              type="button"
              role="option"
              aria-selected={selectedCourseId === 0}
              onClick={() => {
                onSelectCourse(0);
                setCourseMenuOpen(false);
              }}
              style={
                selectedCourseId === 0
                  ? {
                      background:
                        'linear-gradient(135deg, var(--hb-primary) 0%, var(--hb-primary-dark) 100%)',
                    }
                  : undefined
              }
              className={`w-full rounded-[15px] px-3.5 py-3 flex items-center gap-2.5 text-right transition cursor-pointer ${
                selectedCourseId === 0
                  ? 'text-white shadow-[0_6px_16px_rgba(15,23,42,0.16)]'
                  : 'bg-white text-[#0F172A] hover:bg-[#F0FDFA]'
              }`}
            >
              {selectedCourseId === 0 ? (
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                  <Check className="w-3.5 h-3.5 text-[#0F6A52]" strokeWidth={3.2} />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-full border-2 border-slate-300 shrink-0" />
              )}
              <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                <span
                  className={`text-[15px] font-extrabold truncate ${
                    selectedCourseId === 0 ? 'text-white' : 'text-[#0F172A]'
                  }`}
                >
                  همه‌ی کلاس‌ها
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                    selectedCourseId === 0
                      ? 'bg-white/20 text-white border border-white/25'
                      : 'bg-[#E8F8F2] text-[#0F6A52]'
                  }`}
                >
                  {toPersianDigits(courses.length)} کلاس
                </span>
              </div>
            </button>

            {courses.map((c, idx) => {
              const isSelected = selectedCourseId === c.id;
              const schedule = formatCourseSchedule(c);
              const prevSelected =
                idx === 0 ? selectedCourseId === 0 : selectedCourseId === courses[idx - 1].id;
              const showDivider = !isSelected && !prevSelected;

              return (
                <React.Fragment key={c.id}>
                  {showDivider && (
                    <div className="mx-3 border-t border-slate-100" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectCourse(c.id);
                      setCourseMenuOpen(false);
                    }}
                    style={
                      isSelected
                        ? {
                            background:
                              'linear-gradient(135deg, var(--hb-primary) 0%, var(--hb-primary-dark) 100%)',
                          }
                        : undefined
                    }
                    className={`w-full rounded-[15px] px-3.5 py-3 flex items-center gap-2.5 text-right transition cursor-pointer ${
                      isSelected
                        ? 'text-white shadow-[0_6px_16px_rgba(15,23,42,0.16)]'
                        : 'bg-white text-[#0F172A] hover:bg-[#F0FDFA]'
                    }`}
                  >
                    {isSelected ? (
                      <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                        <Check className="w-3.5 h-3.5 text-[#0F6A52]" strokeWidth={3.2} />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full border-2 border-slate-300 shrink-0" />
                    )}

                    <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                      <span
                        className={`text-[15px] font-extrabold truncate ${
                          isSelected ? 'text-white' : 'text-[#0F172A]'
                        }`}
                      >
                        {c.title}
                      </span>
                      {schedule && (
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                            isSelected
                              ? 'bg-white/20 text-white border border-white/25'
                              : 'bg-[#E8F8F2] text-[#0F6A52]'
                          }`}
                        >
                          {schedule}
                        </span>
                      )}
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Standalone White Search Bar */}
      <div className="w-full h-[48px] rounded-full bg-white px-4 border border-slate-100 shadow-[0_3px_14px_rgba(15,23,42,0.05)] flex items-center gap-2.5">
        <Search className="w-5 h-5 text-slate-500 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجوی نام یا کد دانشجویی..."
          className="flex-1 min-w-0 bg-transparent text-[14px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="پاک کردن جستجو"
            onClick={() => setSearchQuery('')}
            className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Two Side-by-Side Excel Pill Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onImportExcel}
          className="h-[44px] rounded-full bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F172A] font-bold text-[12.5px] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-[0_2px_8px_rgba(15,118,110,0.07)] whitespace-nowrap px-2"
        >
          <Upload className="w-4 h-4 text-[#0F6A52] shrink-0" />
          <span>ورود (اکسل / RTF)</span>
        </button>
        <button
          type="button"
          onClick={onDownloadExcelTemplate}
          className="h-[44px] rounded-full bg-white hover:bg-[#F0FDFA] border border-[#0F766E]/60 text-[#0F172A] font-bold text-[13.5px] flex items-center justify-center gap-2 transition cursor-pointer shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
          title="دانلود فایل خالی اکسل استاندارد"
        >
          <Download className="w-4 h-4 text-[#0F6A52] shrink-0" />
          <span>نمونه اکسل</span>
        </button>
      </div>

      {/* Student Cards */}
      {students.length === 0 ? (
        <div className="rounded-[24px] bg-white border border-slate-100 p-6 shadow-[0_3px_14px_rgba(15,23,42,0.05)] mt-1">
          <EmptyState
            title={
              selectedCourseId === 0
                ? 'هنوز دانشجویی ثبت نشده است'
                : `در کلاس «${selectedCourseTitle}» دانشجویی ثبت نشده است`
            }
            subtitle="با دکمه‌ی «+ دانشجو جدید» یا «ورود (اکسل / RTF)» دانشجو اضافه کنید."
          />
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-[24px] bg-white border border-slate-100 p-8 text-center text-slate-500 text-[13.5px] mt-1">
          دانشجویی با این مشخصات پیدا نشد.
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 mt-0.5">
          {filteredStudents.map((s, idx) => {
            const rep = reportByStudentId.get(s.id);
            const presentSessions = (rep?.presentCount ?? 0) + (rep?.lateCount ?? 0);
            const absentSessions = rep?.absentCount ?? 0;
            const unexcusedSessions = rep?.unexcusedCount ?? 0;
            const totalScore = rep?.totalScore ?? 0;
            const total = presentSessions + absentSessions;
            const percent = total === 0 ? 100 : Math.round((presentSessions * 100) / total);
            const enrolledCourses =
              selectedCourseId === 0
                ? studentCoursesMap[s.id] ?? []
                : selectedCourseFullLabel
                  ? [selectedCourseFullLabel]
                  : [];

            const isBanned = courseMaxAbsences > 0 && unexcusedSessions > courseMaxAbsences;
            const atLimit =
              !isBanned && courseMaxAbsences > 0 && unexcusedSessions === courseMaxAbsences;

            const isEven = idx % 2 === 1;
            const accentStripe = isBanned
              ? '#E11D48'
              : atLimit
                ? '#D97706'
                : isEven
                  ? '#2563EB'
                  : '#059669';
            const ordinalClass = isBanned
              ? 'bg-[#FFE4E6] text-[#BE123C]'
              : atLimit
                ? 'bg-[#FEF3C7] text-[#B45309]'
                : isEven
                  ? 'bg-[#E0E7FF] text-[#1D4ED8]'
                  : 'bg-[#DCF5EC] text-[#0F6A52]';
            const ringColor = isBanned ? '#E11D48' : atLimit ? '#D97706' : '#059669';

            return (
              <div
                key={s.id}
                onClick={() => onSelectStudent(s)}
                className="relative overflow-hidden rounded-[24px] bg-white px-4 pt-3.5 pb-3.5 shadow-[0_4px_18px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_24px_rgba(15,23,42,0.09)] border border-slate-100 flex flex-col gap-3 cursor-pointer transition-all active:scale-[0.995]"
              >
                {/* Thin vertical accent stripe on the right edge */}
                <span
                  aria-hidden="true"
                  className="absolute top-3 bottom-3 right-0 w-[4px] rounded-l-full"
                  style={{ backgroundColor: accentStripe }}
                />

                {/* Top row: info (right) + icons & attendance ring (left) */}
                <div className="flex items-start justify-between gap-2.5 pr-1">
                  <div className="flex flex-col flex-1 min-w-0 gap-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-[13.5px] font-extrabold shrink-0 tabular-nums ${ordinalClass}`}
                      >
                        {toPersianDigits(idx + 1)}
                      </span>
                      <p className="font-extrabold text-[17px] text-[#0F172A] leading-snug truncate">
                        {s.fullName}
                      </p>
                    </div>

                    <p className="text-[13px] text-slate-500 truncate tabular-nums pr-0.5">
                      شماره: {toPersianDigits(s.studentNumber)}
                    </p>

                    {enrolledCourses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {enrolledCourses.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCF5EC]/80 text-[#0F172A] text-[11.5px] font-semibold max-w-full"
                          >
                            <CalendarDays className="w-3.5 h-3.5 text-[#0F6A52] shrink-0" />
                            <span className="truncate">{label}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {(isBanned || atLimit || totalScore !== 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                              امتیاز:{' '}
                              {totalScore > 0
                                ? `+${toPersianDigits(totalScore)}`
                                : toPersianDigits(totalScore)}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    {s.note?.trim() && (
                      <p className="inline-flex items-center gap-1 text-[11.5px] text-slate-600 bg-[#F8FAFC] border border-slate-100 rounded-lg px-2 py-1 max-w-full">
                        <StickyNote className="w-3 h-3 text-[#0F766E] shrink-0" />
                        <span className="truncate">{s.note}</span>
                      </p>
                    )}
                  </div>

                  {/* Left column: action icons + circular ring */}
                  <div className="flex flex-col items-center gap-1 shrink-0">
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
                        size={72}
                        strokeWidth={6.5}
                        color={ringColor}
                        trackColor="#E2E8F0"
                        hideLabel
                      />
                      <div className="absolute flex flex-col items-center justify-center leading-none">
                        <span className="text-[14px] font-extrabold text-[#0F172A] tabular-nums">
                          {toPersianDigits(percent)}٪
                        </span>
                        <span className="text-[10.5px] font-semibold text-slate-600 mt-0.5">
                          حضور
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom 3-column summary strip */}
                <div className="rounded-[14px] bg-[#F8FAFC] border border-slate-100 py-2.5 px-1 grid grid-cols-3 divide-x divide-x-reverse divide-slate-200/80 text-[12px] text-[#0F172A]">
                  <div className="flex items-center justify-center gap-1.5 px-1">
                    <span className="w-5 h-5 rounded-full bg-[#059669] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                    <div className="flex flex-col leading-tight">
                      <span className="text-[11.5px] font-semibold text-slate-700">حضور</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {toPersianDigits(presentSessions)} جلسه
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 px-1">
                    <span className="w-5 h-5 rounded-full bg-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <X className="w-3 h-3" strokeWidth={3} />
                    </span>
                    <div className="flex flex-col leading-tight">
                      <span className="text-[11.5px] font-semibold text-slate-700">غیبت</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {toPersianDigits(absentSessions)} جلسه
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center leading-tight px-1">
                    <span className="text-[11.5px] font-semibold text-slate-700">درصد:</span>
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
          className="pointer-events-auto h-[42px] px-4 rounded-full bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white font-bold text-[13px] flex items-center gap-1.5 shadow-[0_8px_20px_rgba(15,118,110,0.3)] transition cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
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
