import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  FileText,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Course } from '../types';
import { formatCourseSchedule, persianFullDate, toPersianDigits } from '../utils/persian';
import { EmptyState, ModalDialog } from './CommonUI';

interface HomeScreenProps {
  courses: Course[];
  totalStudentsCount: number;
  studentCounts: Record<number, number>;
  sessionCounts: Record<number, number>;
  onAdd: () => void;
  onOpen: (course: Course) => void;
  onEdit: (course: Course) => void;
  onDelete: (course: Course) => void;
}

const CARD_ACCENTS = [
  {
    strip: '#0F766E',
    pillBg: 'bg-[#D1FAE5]',
    pillText: 'text-[#065F46]',
  },
  {
    strip: '#312E81',
    pillBg: 'bg-[#DBEAFE]',
    pillText: 'text-[#1E3A8A]',
  },
  {
    strip: '#D97706',
    pillBg: 'bg-[#FEF3C7]',
    pillText: 'text-[#92400E]',
  },
] as const;

export const HomeScreen: React.FC<HomeScreenProps> = ({
  courses,
  totalStudentsCount,
  studentCounts,
  sessionCounts,
  onAdd,
  onOpen,
  onEdit,
  onDelete,
}) => {
  const totalSessionsCount = Object.values(sessionCounts).reduce((sum, n) => sum + n, 0);
  const todayLabel = persianFullDate(Date.now());

  const [actionTarget, setActionTarget] = useState<Course | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearPressTimer();
  }, []);

  useEffect(() => {
    const onCloseModal = (e: Event) => {
      if (actionTarget) {
        e.preventDefault();
        setActionTarget(null);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [actionTarget]);

  const startLongPress = (course: Course, clientX: number, clientY: number) => {
    clearPressTimer();
    longPressFiredRef.current = false;
    pressStartRef.current = { x: clientX, y: clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      longPressFiredRef.current = true;
      try {
        navigator.vibrate?.(25);
      } catch {
        // ignore if unsupported
      }
      setActionTarget(course);
    }, 500);
  };

  const moveLongPress = (clientX: number, clientY: number) => {
    const start = pressStartRef.current;
    if (!start || pressTimerRef.current === null) return;
    if (Math.hypot(clientX - start.x, clientY - start.y) > 10) {
      clearPressTimer();
    }
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-3.5 pb-24 gap-4">
      {/* Emerald-Teal Summary Card */}
      <div className="relative overflow-hidden rounded-[22px] px-4 py-4 bg-gradient-to-l from-[#0F766E] to-[#115E59] text-white shadow-[0_10px_24px_rgba(15,118,110,0.22)] flex flex-col gap-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-[14px] bg-white/15 border border-white/15 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6 text-white" strokeWidth={1.8} />
          </div>
          <div className="flex flex-col min-w-0">
            <h2 className="text-[18px] font-bold text-white leading-snug truncate">
              حضوربان کلاس‌ها
            </h2>
            <span className="text-[12.5px] text-white/85 flex items-center gap-1.5 truncate mt-0.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
              <span>{todayLabel}</span>
            </span>
          </div>
        </div>

        <div className="rounded-[14px] bg-white/12 border border-white/15 px-2.5 py-2.5 flex items-center justify-around">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            <BookOpen className="w-4 h-4 text-emerald-100 shrink-0" />
            <span className="tabular-nums font-bold">{toPersianDigits(courses.length)}</span>
            <span className="text-white/90 font-medium">کلاس</span>
          </div>

          <span className="w-px h-5 bg-white/25 shrink-0" />

          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            <Users className="w-4 h-4 text-emerald-100 shrink-0" />
            <span className="tabular-nums font-bold">{toPersianDigits(totalStudentsCount)}</span>
            <span className="text-white/90 font-medium">دانشجو</span>
          </div>

          <span className="w-px h-5 bg-white/25 shrink-0" />

          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            <CalendarDays className="w-4 h-4 text-emerald-100 shrink-0" />
            <span className="tabular-nums font-bold">{toPersianDigits(totalSessionsCount)}</span>
            <span className="text-white/90 font-medium">جلسه</span>
          </div>
        </div>
      </div>

      {/* Section Heading */}
      <div className="flex items-center justify-between px-0.5 pt-1">
        <h3 className="text-[17px] font-extrabold text-[#0F172A]">کلاس‌های من</h3>
        <span className="text-[12.5px] font-semibold text-slate-500 tabular-nums">
          {toPersianDigits(courses.length)} کلاس
        </span>
      </div>

      {courses.length === 0 ? (
        <div className="flex-1 flex items-center justify-center rounded-[20px] bg-white border border-slate-100 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <EmptyState
            title="هنوز کلاسی ثبت نشده است"
            subtitle="برای شروع، دکمه‌ی «+ کلاس جدید» را لمس کنید."
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {courses.map((course, idx) => {
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const sCount = studentCounts[course.id] ?? 0;
            const sesCount = sessionCounts[course.id] ?? 0;
            const schedule = [course.weekday.trim(), course.classTime.trim()]
              .filter(Boolean)
              .join(' ');
            const subtitle =
              (schedule ? toPersianDigits(schedule) : '') ||
              course.description.trim() ||
              (course.isActive ? 'برای ثبت حضور لمس کنید' : 'کلاس غیرفعال');

            return (
              <div
                key={course.id}
                onPointerDown={(e) => {
                  if (e.button !== 0 && e.pointerType === 'mouse') return;
                  startLongPress(course, e.clientX, e.clientY);
                }}
                onPointerMove={(e) => moveLongPress(e.clientX, e.clientY)}
                onPointerUp={() => clearPressTimer()}
                onPointerCancel={() => clearPressTimer()}
                onPointerLeave={() => clearPressTimer()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearPressTimer();
                  setActionTarget(course);
                }}
                onClick={() => {
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  onOpen(course);
                }}
                className={`group relative overflow-hidden rounded-[18px] bg-white px-4 pr-5 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center justify-between gap-3 cursor-pointer hover:shadow-[0_4px_14px_rgba(15,23,42,0.08)] active:scale-[0.99] transition-all select-none ${
                  course.isActive ? '' : 'opacity-65'
                }`}
              >
                {/* Right-edge colored accent bar (RTL start edge) */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 right-0 w-[5px]"
                  style={{ backgroundColor: course.isActive ? accent.strip : '#CBD5E1' }}
                />

                {/* Course Title & Schedule */}
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <p className="text-[17px] font-bold text-[#0F172A] leading-snug truncate">
                    {course.title}
                  </p>
                  <p className="text-[13px] text-slate-500 truncate tabular-nums">
                    {subtitle}
                    {!course.isActive && (schedule || course.description.trim()) ? ' · غیرفعال' : ''}
                  </p>
                </div>

                {/* Sessions Badge, Students Count & Chevron */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="flex flex-col items-center gap-1.5 min-w-[78px]">
                    <span
                      className={`px-3 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap tabular-nums ${
                        course.isActive
                          ? `${accent.pillBg} ${accent.pillText}`
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {toPersianDigits(sesCount)} جلسه
                    </span>
                    <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{sCount > 0 ? `${toPersianDigits(sCount)} دانشجو` : 'بدون دانشجو'}</span>
                    </span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-[#0F766E] transition-colors shrink-0" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + کلاس جدید capsule button (bottom-left in RTL) */}
      <div className="fixed bottom-[82px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
        <button
          type="button"
          onClick={onAdd}
          className="pointer-events-auto h-[50px] px-5 rounded-full bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white font-bold text-[15px] flex items-center gap-2 shadow-[0_8px_20px_rgba(15,118,110,0.3)] transition cursor-pointer"
        >
          <Plus className="w-5 h-5" strokeWidth={2.4} />
          <span>کلاس جدید</span>
        </button>
      </div>

      {/* Long-press Course Action Modal */}
      <ModalDialog
        open={actionTarget !== null}
        onClose={() => setActionTarget(null)}
        title={actionTarget?.title ?? ''}
        actions={
          <button
            type="button"
            onClick={() => setActionTarget(null)}
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            انصراف
          </button>
        }
      >
        {actionTarget && (
          <div className="flex flex-col gap-2.5">
            {formatCourseSchedule(actionTarget) && (
              <p className="text-[12.5px] text-slate-500 -mt-1 mb-1">
                {toPersianDigits(formatCourseSchedule(actionTarget))}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                const target = actionTarget;
                setActionTarget(null);
                onEdit(target);
              }}
              className="w-full px-4 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              <span>ویرایش کلاس</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = actionTarget;
                setActionTarget(null);
                onDelete(target);
              }}
              className="w-full px-4 py-3 rounded-xl bg-[#FFE4E6] hover:bg-[#fecdd3] text-[#BE123C] font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>حذف کلاس</span>
            </button>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
