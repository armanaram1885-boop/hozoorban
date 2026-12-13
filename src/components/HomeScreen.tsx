import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CalendarDays,
  ChevronLeft,
  GraduationCap,
  Layers,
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
    bg: '#DCE4FF',
    color: '#1D2B4F',
    strip: '#DCE4FF',
    Icon: BookOpen,
  },
  {
    bg: '#EDF0F4',
    color: '#334155',
    strip: '#CBD5E1',
    Icon: Calculator,
  },
  {
    bg: '#DCE4FF',
    color: '#1D2B4F',
    strip: '#B8C8FA',
    Icon: GraduationCap,
  },
  {
    bg: '#EDF0F4',
    color: '#334155',
    strip: '#CBD5E1',
    Icon: Layers,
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
    <div className="flex flex-col flex-1 px-4 pt-2 pb-24 gap-4">
      {/* Compact Graphic Banner */}
      <div className="relative overflow-hidden rounded-[20px] px-4 py-3.5 bg-[#EDF0F4] border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="حضوربان"
            className="w-11 h-11 rounded-[13px] object-cover shrink-0 shadow-xs border border-white"
          />
          <div className="flex flex-col min-w-0">
            <h2 className="text-[16px] font-bold text-[#1D2228] leading-snug truncate">
              حضوربان کلاس‌ها
            </h2>
            <span className="text-[12px] text-[#475569] flex items-center gap-1 truncate">
              <Sparkles className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <span>{todayLabel}</span>
            </span>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-white border border-gray-200/80 px-2.5 py-2 flex items-center justify-center gap-2">
            <BookOpen className="w-4 h-4 text-[#3955B2] shrink-0" />
            <div className="flex items-baseline gap-1">
              <span className="text-[17px] font-extrabold text-[#1D2228] leading-none">
                {toPersianDigits(courses.length)}
              </span>
              <span className="text-[12px] font-medium text-gray-500">کلاس</span>
            </div>
          </div>
          <div className="rounded-[14px] bg-white border border-gray-200/80 px-2.5 py-2 flex items-center justify-center gap-2">
            <Users className="w-4 h-4 text-[#1E7E52] shrink-0" />
            <div className="flex items-baseline gap-1">
              <span className="text-[17px] font-extrabold text-[#1D2228] leading-none">
                {toPersianDigits(totalStudentsCount)}
              </span>
              <span className="text-[12px] font-medium text-gray-500">دانشجو</span>
            </div>
          </div>
          <div className="rounded-[14px] bg-white border border-gray-200/80 px-2.5 py-2 flex items-center justify-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#B8741E] shrink-0" />
            <div className="flex items-baseline gap-1">
              <span className="text-[17px] font-extrabold text-[#1D2228] leading-none">
                {toPersianDigits(totalSessionsCount)}
              </span>
              <span className="text-[12px] font-medium text-gray-500">جلسه</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section Heading */}
      <div className="flex items-center justify-between px-0.5">
        <h3 className="text-[16px] font-bold text-[#1D2228]">کلاس‌های من</h3>
      </div>

      {courses.length === 0 ? (
        <div className="flex-1 flex items-center justify-center rounded-[24px] bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <EmptyState
            title="هنوز کلاسی ثبت نشده است"
            subtitle="برای شروع، دکمه‌ی «+ کلاس جدید» را لمس کنید."
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5">
          {courses.map((course, idx) => {
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const IconComp = accent.Icon;
            const sCount = studentCounts[course.id] ?? 0;
            const sesCount = sessionCounts[course.id] ?? 0;
            const schedule = [course.weekday.trim(), course.classTime.trim()]
              .filter(Boolean)
              .join(' ');
            const subtitle =
              schedule ||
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
                className={`group relative overflow-hidden rounded-[22px] bg-white p-4 shadow-[0_4px_14px_rgba(15,23,42,0.05)] border border-gray-100 flex flex-col justify-between gap-3 cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all min-h-[196px] select-none ${
                  course.isActive ? '' : 'opacity-70'
                }`}
              >
                {/* Top subtle colored accent bar */}
                <div
                  className="absolute top-0 inset-x-0 h-1.5"
                  style={{ backgroundColor: course.isActive ? accent.strip : '#CBD5E1' }}
                />

                <div className="flex items-center justify-between gap-1.5 pt-1">
                  <div
                    className="w-11 h-11 rounded-[15px] flex items-center justify-center shrink-0 shadow-xs"
                    style={{ background: accent.bg }}
                  >
                    <IconComp className="w-5 h-5" style={{ color: accent.color }} />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#E3F5EB] text-[#1E7E52] text-[13.5px] font-bold whitespace-nowrap">
                    {toPersianDigits(sesCount)} جلسه
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <p className="font-bold text-[16px] text-[#1D2228] leading-snug line-clamp-2">
                    {course.title}
                  </p>
                  <p className="text-[12.5px] text-gray-500 truncate">{subtitle}</p>
                </div>

                <div className="w-full rounded-full bg-[#F2F4F7] group-hover:bg-[#E8EEFF] py-2 px-3 flex items-center justify-between text-[14px] font-bold text-[#1D2228] transition-colors">
                  <span>
                    {sCount > 0 ? `${toPersianDigits(sCount)} دانشجو` : 'بدون دانشجو'}
                    {!course.isActive && ' · غیرفعال'}
                  </span>
                  <ChevronLeft className="w-4 h-4 text-gray-400 group-hover:text-[#3955B2] transition-colors" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + کلاس جدید button */}
      <div className="fixed bottom-[82px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
        <button
          type="button"
          onClick={onAdd}
          className="pointer-events-auto h-[52px] px-5 rounded-[18px] bg-[#DCE4FF] hover:bg-[#ced9ff] active:scale-[0.98] text-[#1D2B4F] font-semibold text-[15px] flex items-center gap-2 shadow-[0_6px_18px_rgba(30,45,90,0.18)] transition cursor-pointer"
        >
          <Plus className="w-5 h-5" />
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
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
          >
            انصراف
          </button>
        }
      >
        {actionTarget && (
          <div className="flex flex-col gap-2.5">
            {formatCourseSchedule(actionTarget) && (
              <p className="text-[12.5px] text-gray-500 -mt-1 mb-1">
                {formatCourseSchedule(actionTarget)}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                const target = actionTarget;
                setActionTarget(null);
                onEdit(target);
              }}
              className="w-full px-4 py-3 rounded-xl bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer transition"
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
              className="w-full px-4 py-3 rounded-xl bg-[#FDE8EC] hover:bg-[#fad3db] text-[#C23B58] font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer transition"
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
