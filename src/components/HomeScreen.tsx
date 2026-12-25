import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  Clock,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import heroBannerBg from '../assets/images/hero_banner_bg_1797776690683.jpg';
import { AppThemeId, Course } from '../types';
import { UpcomingClassInfo } from '../utils/reminders';
import { getThemeMeta } from '../utils/themes';
import { formatCourseSchedule, persianFullDate, toPersianDigits } from '../utils/persian';
import { EmptyState, ModalDialog } from './CommonUI';
import { HeroBannerActions } from './HeroBannerActions';

interface HomeScreenProps {
  courses: Course[];
  totalStudentsCount: number;
  studentCounts: Record<number, number>;
  sessionCounts: Record<number, number>;
  upcomingClass?: UpcomingClassInfo | null;
  theme?: AppThemeId;
  activeTerm?: string;
  onAdd: () => void;
  onOpen: (course: Course) => void;
  onEdit: (course: Course) => void;
  onDelete: (course: Course) => void;
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenAbout?: () => void;
}

const CARD_ACCENTS = [
  {
    strip: '#0F766E',
    iconBg: 'bg-[#CCFBF1]/85',
    iconColor: 'text-[#0F766E]',
    pillBg: 'bg-[#DCF5EC]',
    pillText: 'text-[#0F6A52]',
  },
  {
    strip: '#3730A3',
    iconBg: 'bg-[#E0E7FF]',
    iconColor: 'text-[#3730A3]',
    pillBg: 'bg-[#E0E7FF]/85',
    pillText: 'text-[#1E3A8A]',
  },
  {
    strip: '#D97706',
    iconBg: 'bg-[#FEF3C7]',
    iconColor: 'text-[#D97706]',
    pillBg: 'bg-[#FEF3C7]',
    pillText: 'text-[#B45309]',
  },
] as const;

export const HomeScreen: React.FC<HomeScreenProps> = ({
  courses,
  totalStudentsCount,
  studentCounts,
  sessionCounts,
  upcomingClass,
  theme = 'emerald',
  activeTerm,
  onAdd,
  onOpen,
  onEdit,
  onDelete,
  onBack,
  onOpenSettings,
  onOpenAbout,
}) => {
  const heroFilter = getThemeMeta(theme).heroFilter;
  const totalSessionsCount = Object.values(sessionCounts).reduce((sum, n) => sum + n, 0);
  const todayLabel = persianFullDate(Date.now());

  const [selectedFilter, setSelectedFilter] = useState<string>('ALL_ACTIVE');
  const [actionTarget, setActionTarget] = useState<Course | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const uniqueTerms = Array.from(
    new Set(courses.filter((c) => c.isActive && c.term?.trim()).map((c) => c.term!.trim())),
  );
  const archivedCount = courses.filter((c) => !c.isActive).length;
  const activeCount = courses.filter((c) => c.isActive).length;

  const showFilterBar = activeTerm
    ? archivedCount > 0
    : uniqueTerms.length > 0 || archivedCount > 0;
  const effectiveFilter =
    !showFilterBar ||
    (selectedFilter === 'ARCHIVE' && archivedCount === 0) ||
    (selectedFilter !== 'ALL_ACTIVE' &&
      selectedFilter !== 'ARCHIVE' &&
      !uniqueTerms.includes(selectedFilter))
      ? 'ALL_ACTIVE'
      : selectedFilter;

  const visibleCourses = courses.filter((c) => {
    if (!showFilterBar) return true;
    if (effectiveFilter === 'ARCHIVE') return !c.isActive;
    if (effectiveFilter === 'ALL_ACTIVE') return c.isActive;
    return c.isActive && (c.term?.trim() ?? '') === effectiveFilter;
  });

  const headerTermLabel = (() => {
    if (activeTerm?.trim()) return toPersianDigits(activeTerm.trim());
    if (
      effectiveFilter !== 'ALL_ACTIVE' &&
      effectiveFilter !== 'ARCHIVE'
    ) {
      return toPersianDigits(effectiveFilter);
    }
    if (uniqueTerms.length === 1) return toPersianDigits(uniqueTerms[0]);
    return 'همه‌ی نیمسال‌ها';
  })();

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
    <div className="flex flex-col flex-1 px-3.5 pt-2.5 pb-24 gap-3">
      {/* Hero Banner with embedded logo, title & top-left controls */}
      <div className="relative">
        <HeroBannerActions
          onBack={onBack}
          onOpenSettings={onOpenSettings}
          onOpenAbout={onOpenAbout}
        />

        <div className="relative overflow-hidden rounded-[22px] px-4 py-3.5 min-h-[126px] bg-[#065347] text-white shadow-[0_12px_26px_rgba(6,95,82,0.24)] flex flex-col justify-between gap-3">
          <img
            src={heroBannerBg}
            alt=""
            aria-hidden="true"
            style={heroFilter !== 'none' ? { filter: heroFilter } : undefined}
            className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none transition-[filter] duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-l from-slate-950/60 via-slate-950/30 to-slate-950/20 pointer-events-none"
          />

          {/* Right side: frameless logo + title + date */}
          <div className="relative z-10 flex items-center gap-2.5 pl-20">
            <img
              src="/hozorban-logo.png"
              alt="حضوربان"
              className="w-11 h-11 object-contain shrink-0 brightness-0 invert drop-shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
            />
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="text-[21px] font-extrabold text-white leading-tight drop-shadow-xs truncate">
                حضوربان
              </h1>
              <span className="text-[12px] font-medium text-white/90 flex items-center gap-1 whitespace-nowrap">
                <CalendarDays className="w-3.5 h-3.5 text-white/85 shrink-0" strokeWidth={1.9} />
                <span>{todayLabel}</span>
              </span>
            </div>
          </div>

          {/* Bottom glass capsule stat pills */}
          <div className="relative z-10 flex items-center justify-end gap-1.5 flex-nowrap">
            <div className="rounded-full bg-black/25 border border-white/25 backdrop-blur-sm px-2.5 py-1 text-[11.5px] font-bold text-white inline-flex items-center gap-1 tabular-nums whitespace-nowrap shrink-0">
              <CalendarDays className="w-3.5 h-3.5 text-white/90 shrink-0" strokeWidth={2} />
              <span>{toPersianDigits(totalSessionsCount)}</span>
              <span className="font-medium text-white/95">جلسه</span>
            </div>

            <div className="rounded-full bg-black/25 border border-white/25 backdrop-blur-sm px-2.5 py-1 text-[11.5px] font-bold text-white inline-flex items-center gap-1 tabular-nums whitespace-nowrap shrink-0">
              <Users className="w-3.5 h-3.5 text-white/90 shrink-0" strokeWidth={2} />
              <span>{toPersianDigits(totalStudentsCount)}</span>
              <span className="font-medium text-white/95">دانشجو</span>
            </div>

            <div className="rounded-full bg-black/25 border border-white/25 backdrop-blur-sm px-2.5 py-1 text-[11.5px] font-bold text-white inline-flex items-center gap-1 tabular-nums whitespace-nowrap shrink-0">
              <BookOpen className="w-3.5 h-3.5 text-white/90 shrink-0" strokeWidth={2} />
              <span>{toPersianDigits(courses.length)}</span>
              <span className="font-medium text-white/95">کلاس</span>
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Class Reminder Banner */}
      {upcomingClass && (
        <button
          type="button"
          onClick={() => onOpen(upcomingClass.course)}
          className="w-full text-right rounded-[18px] bg-gradient-to-l from-[#FEF3C7] to-[#FFFBEB] border border-[#FCD34D]/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-[0_3px_12px_rgba(217,119,6,0.12)] cursor-pointer transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
              <Bell className="w-4.5 h-4.5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-[#92400E] truncate">
                {upcomingClass.minutesUntil <= 0
                  ? `کلاس «${upcomingClass.course.title}» در حال برگزاری است`
                  : `یادآور: ${upcomingClass.course.title} تا ${toPersianDigits(upcomingClass.minutesUntil)} دقیقه دیگر`}
              </p>
              <p className="text-[11.5px] font-medium text-[#B45309] tabular-nums">
                {toPersianDigits(formatCourseSchedule(upcomingClass.course))} · برای ثبت حضور لمس کنید
              </p>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-[#B45309] shrink-0" />
        </button>
      )}

      {/* Section Heading */}
      <div className="flex items-center justify-between px-0.5 pt-0.5 gap-2">
        <h3 className="text-[15.5px] font-extrabold text-[#0F172A] shrink-0">کلاس‌های من</h3>
        <span className="text-[12px] font-bold text-[#0F6A52] truncate">
          {headerTermLabel}
        </span>
      </div>

      {/* Term & Archive Filter Chips */}
      {showFilterBar && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedFilter('ALL_ACTIVE')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-bold shrink-0 whitespace-nowrap transition cursor-pointer ${
              effectiveFilter === 'ALL_ACTIVE'
                ? 'bg-[#0F766E] text-white shadow-[0_3px_10px_rgba(15,118,110,0.22)]'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            همه فعال ({toPersianDigits(activeCount)})
          </button>
          {!activeTerm &&
            uniqueTerms.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSelectedFilter(term)}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-bold shrink-0 whitespace-nowrap transition cursor-pointer ${
                  effectiveFilter === term
                    ? 'bg-[#0F766E] text-white shadow-[0_3px_10px_rgba(15,118,110,0.22)]'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {term}
              </button>
            ))}
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedFilter('ARCHIVE')}
              className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12.5px] font-bold shrink-0 whitespace-nowrap transition cursor-pointer ${
                effectiveFilter === 'ARCHIVE'
                  ? 'bg-slate-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>آرشیو ({toPersianDigits(archivedCount)})</span>
            </button>
          )}
        </div>
      )}

      {visibleCourses.length === 0 ? (
        <div className="flex-1 flex items-center justify-center rounded-[20px] bg-white border border-slate-100 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <EmptyState
            title={
              courses.length === 0
                ? 'هنوز کلاسی ثبت نشده است'
                : effectiveFilter === 'ARCHIVE'
                  ? 'کلاس آرشیوشده‌ای وجود ندارد'
                  : 'کلاسی در این ترم یافت نشد'
            }
            subtitle={
              courses.length === 0
                ? 'برای شروع، دکمه‌ی «+ کلاس جدید» را لمس کنید.'
                : 'می‌توانید فیلتر ترم دیگری را انتخاب کنید یا کلاس جدید بسازید.'
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {visibleCourses.map((course, idx) => {
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const sCount = studentCounts[course.id] ?? 0;
            const sesCount = sessionCounts[course.id] ?? 0;
            const schedule = [course.weekday.trim(), course.classTime.trim()]
              .filter(Boolean)
              .join(' ');
            const subtitle =
              (schedule ? toPersianDigits(schedule) : '') ||
              course.description.trim() ||
              (course.isActive ? 'برای ثبت حضور لمس کنید' : 'کلاس آرشیوشده');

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
                className={`group relative overflow-hidden rounded-[16px] bg-white px-3 pr-3.5 py-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.045)] border border-slate-100 flex items-center justify-between gap-2 cursor-pointer hover:shadow-[0_5px_14px_rgba(15,23,42,0.08)] active:scale-[0.99] transition-all select-none ${
                  course.isActive ? '' : 'opacity-70'
                }`}
              >
                {/* Right-edge colored accent bar (RTL start edge) */}
                <span
                  aria-hidden="true"
                  className="absolute top-2 bottom-2 right-0 w-[3.5px] rounded-l-full"
                  style={{ backgroundColor: course.isActive ? accent.strip : '#CBD5E1' }}
                />

                {/* Right: Compact Book Icon Badge + Course Title & Schedule */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${
                      course.isActive ? `${accent.iconBg} ${accent.iconColor}` : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <BookOpen className="w-[18px] h-[18px]" strokeWidth={2} />
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <p className="text-[14.5px] font-extrabold text-[#0F172A] leading-tight truncate">
                      {course.title}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11.5px] text-slate-500 truncate tabular-nums leading-tight">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {subtitle}
                        {!course.isActive && (schedule || course.description.trim()) ? ' · آرشیو' : ''}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Vertical subtle divider */}
                <span aria-hidden="true" className="w-px h-8 bg-slate-200/80 shrink-0" />

                {/* Left: Compact Sessions Pill, Students + Credits on 1 line & Chevron */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="flex flex-col items-center gap-1 min-w-[78px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap tabular-nums leading-tight ${
                        course.isActive
                          ? `${accent.pillBg} ${accent.pillText}`
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <CalendarDays className="w-3 h-3 shrink-0" />
                      <span>{toPersianDigits(sesCount)} جلسه</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-600 whitespace-nowrap tabular-nums leading-tight">
                      <Users className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>
                        {sCount > 0 ? `${toPersianDigits(sCount)} دانشجو` : 'بدون دانشجو'}
                        {course.credits
                          ? ` · ${toPersianDigits(course.credits)} و${sCount >= 40 ? '×۲' : ''}`
                          : ''}
                      </span>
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
      <div className="fixed bottom-[88px] z-20 pointer-events-none w-full max-w-[540px] left-1/2 -translate-x-1/2 px-4 flex justify-end">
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
