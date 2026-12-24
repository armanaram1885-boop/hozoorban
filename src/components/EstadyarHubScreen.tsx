import React from 'react';
import {
  Briefcase,
  Calendar,
  CalendarClock,
  ChevronLeft,
  FileText,
  GraduationCap,
  HelpCircle,
  Landmark,
  Presentation,
  Users,
} from 'lucide-react';
import type { AppModule, Course, FacultyArticle, FacultyPointsState, MaterialsState } from '../types';
import { computePointsSummary, FACULTY_ARTICLES, getPromotionWindow } from '../data/pointsStore';
import { formatCourseSchedule, toPersianDigits } from '../utils/persian';

interface EstadyarHubScreenProps {
  activeTerm?: string;
  promotionDate?: string;
  coursesCount: number;
  studentsCount: number;
  upcomingCourse: Course | null;
  upcomingLabel?: string;
  materialsState: MaterialsState;
  pointsState: FacultyPointsState;
  onOpenModule: (module: AppModule) => void;
}

const ARTICLE_ICON: Record<FacultyArticle, React.ReactNode> = {
  cultural: <Landmark className="w-3.5 h-3.5 shrink-0" />,
  educational: <GraduationCap className="w-3.5 h-3.5 shrink-0" />,
  research: <FileText className="w-3.5 h-3.5 shrink-0" />,
  executive: <Briefcase className="w-3.5 h-3.5 shrink-0" />,
};

export const EstadyarHubScreen: React.FC<EstadyarHubScreenProps> = ({
  activeTerm,
  promotionDate,
  coursesCount,
  studentsCount,
  upcomingCourse,
  upcomingLabel,
  materialsState,
  pointsState,
  onOpenModule,
}) => {
  const slidesCount = materialsState.materials.filter((m) => m.kind === 'slides').length;
  const handoutsCount = materialsState.materials.filter((m) => m.kind === 'handout').length;
  const questionsCount = materialsState.questions.length;

  const promotionWindow = getPromotionWindow(promotionDate);
  const summary = computePointsSummary(pointsState, {
    promotionWindow,
    period: promotionWindow ? 'current' : 'all',
  });

  return (
    <div className="relative flex-1 flex flex-col px-3.5 pt-3 pb-2.5 gap-2.5 overflow-x-clip">
      {/* Module 1: Hozorban */}
      <button
        type="button"
        onClick={() => onOpenModule('hozorban')}
        className="group relative w-full text-right rounded-[22px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800 dark:via-slate-800 dark:to-slate-800/90 border border-[var(--hb-soft-border)] px-3.5 py-3 flex flex-col gap-2.5 overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_24px_-8px_rgba(15,23,42,0.1)] hover:border-[var(--hb-soft-ring)] active:scale-[0.988] transition-all cursor-pointer"
      >
        {/* Top jewel sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-8 h-[2px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/40 to-transparent"
        />
        {/* Decorative geometric contour art */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-4 -top-4 w-40 h-28 opacity-[0.09] dark:opacity-[0.14]"
        >
          <circle cx="42" cy="36" r="28" fill="none" stroke="var(--hb-primary)" strokeWidth="2" />
          <circle cx="42" cy="36" r="46" fill="none" stroke="var(--hb-primary)" strokeWidth="1.5" />
          <circle cx="42" cy="36" r="66" fill="none" stroke="var(--hb-primary)" strokeWidth="1.2" />
          <path
            d="M10 92 Q50 64 95 88 T176 74"
            fill="none"
            stroke="var(--hb-primary)"
            strokeWidth="1.6"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Sculpted glossy icon badge */}
            <div className="relative w-[56px] h-[56px] rounded-[17px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 p-2 shadow-[0_8px_18px_-4px_rgba(15,23,42,0.24)] ring-1 ring-inset ring-white/25 overflow-hidden">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 -right-4 w-12 h-12 rounded-full bg-white/22 blur-[6px]"
              />
              <img
                src="/hozorban-logo.png"
                alt="حضوربان"
                className="relative z-10 w-full h-full object-contain brightness-0 invert drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[17.5px] font-extrabold text-[#0F172A] leading-snug tracking-tight">
                حضوربان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.5] mt-0.5 line-clamp-2">
                مدیریت کلاس‌ها، ثبت حضور و غیاب، لیست دانشجویان و گزارش‌ها
              </p>
            </div>
          </div>

          <span className="w-8 h-8 rounded-full bg-[var(--hb-soft-3)] dark:bg-white/[0.08] text-[var(--hb-primary)] flex items-center justify-center shrink-0 group-hover:bg-[var(--hb-primary)] group-hover:text-white transition-colors">
            <ChevronLeft className="w-4.5 h-4.5" strokeWidth={2.5} />
          </span>
        </div>

        {/* Single-row stat bar */}
        <div className="relative z-10 flex items-center gap-1.5 border-t border-[var(--hb-soft-border)]/75 pt-2.5 flex-nowrap overflow-hidden">
          <span className="inline-flex items-center gap-1 h-[29px] px-2 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap shrink-0">
            <Presentation className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(coursesCount)} کلاس
          </span>
          <span className="inline-flex items-center gap-1 h-[29px] px-2 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap shrink-0">
            <Users className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(studentsCount)} دانشجو
          </span>
          {activeTerm && (
            <span className="inline-flex items-center gap-1 h-[29px] px-2 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums min-w-0">
              <Calendar className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
              <span className="truncate">{activeTerm}</span>
            </span>
          )}
        </div>

        {/* Inline upcoming class line only if a class is coming up today */}
        {upcomingCourse && (
          <div className="relative z-10 -mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--hb-primary-text)] font-semibold min-w-0">
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              کلاس بعدی: {upcomingCourse.title} ({upcomingLabel || formatCourseSchedule(upcomingCourse)})
            </span>
          </div>
        )}
      </button>

      {/* Module 2: Darsban */}
      <button
        type="button"
        onClick={() => onOpenModule('materials')}
        className="group relative w-full text-right rounded-[22px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800 dark:via-slate-800 dark:to-slate-800/90 border border-[var(--hb-soft-border)] px-3.5 py-3 flex flex-col gap-2.5 overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_24px_-8px_rgba(15,23,42,0.1)] hover:border-[var(--hb-soft-ring)] active:scale-[0.988] transition-all cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-8 h-[2px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/40 to-transparent"
        />
        {/* Decorative book-page fan contour art */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-3 -top-3 w-40 h-28 opacity-[0.09] dark:opacity-[0.14]"
        >
          <path d="M12 88 C32 72 56 72 78 86 L78 24 C56 12 32 14 12 28 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.8" />
          <path d="M24 96 C44 80 68 80 90 94 L90 32 C68 20 44 22 24 36 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.4" />
          <path d="M108 18 L152 40 M108 32 L144 50 M108 46 L136 60" stroke="var(--hb-primary)" strokeWidth="1.4" strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Bespoke layered book emblem badge */}
            <div className="relative w-[56px] h-[56px] rounded-[17px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_8px_18px_-4px_rgba(15,23,42,0.24)] ring-1 ring-inset ring-white/25 overflow-hidden">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 -right-4 w-12 h-12 rounded-full bg-white/22 blur-[6px]"
              />
              <svg viewBox="0 0 48 48" className="relative z-10 w-10 h-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]" aria-hidden="true">
                {/* Back pages silhouette */}
                <path
                  d="M9 32 C14 29 19 29.5 24 33 C29 29.5 34 29 39 32 L39 16 C34 13.5 29 14 24 17.5 C19 14 14 13.5 9 16 Z"
                  fill="rgba(255,255,255,0.22)"
                />
                {/* Crisp open book */}
                <path
                  d="M11 33 C15.5 30.2 19.8 30.6 24 33.8 C28.2 30.6 32.5 30.2 37 33 L37 18.5 C32.5 16 28.2 16.5 24 19.6 C19.8 16.5 15.5 16 11 18.5 Z"
                  fill="#ffffff"
                  fillOpacity="0.96"
                />
                {/* Spine line */}
                <path d="M24 19.6 L24 33.8" stroke="var(--hb-primary-dark)" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
                {/* Subtle text lines */}
                <path d="M14.5 23 L21 24 M14.5 26.8 L21 27.8" stroke="var(--hb-primary-dark)" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                <path d="M27 24 L33.5 23 M27 27.8 L33.5 26.8" stroke="var(--hb-primary-dark)" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                {/* Gold bookmark badge */}
                <path d="M31 11 L36 11 L36 21 L33.5 18.5 L31 21 Z" fill="#fcd34d" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[17.5px] font-extrabold text-[#0F172A] leading-snug tracking-tight">
                درس‌بان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.5] mt-0.5 line-clamp-2">
                آرشیو جزوه‌ها، پاورپوینت‌های تدریس و بانک سوالات امتحانی
              </p>
            </div>
          </div>

          <span className="w-8 h-8 rounded-full bg-[var(--hb-soft-3)] dark:bg-white/[0.08] text-[var(--hb-primary)] flex items-center justify-center shrink-0 group-hover:bg-[var(--hb-primary)] group-hover:text-white transition-colors">
            <ChevronLeft className="w-4.5 h-4.5" strokeWidth={2.5} />
          </span>
        </div>

        {/* Full-width balanced 3-tile row */}
        <div className="relative z-10 grid grid-cols-3 gap-1.5 border-t border-[var(--hb-soft-border)]/75 pt-2.5">
          <span className="inline-flex items-center justify-center gap-1 h-[29px] px-1.5 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <FileText className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(handoutsCount)} جزوه
          </span>
          <span className="inline-flex items-center justify-center gap-1 h-[29px] px-1.5 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <Presentation className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(slidesCount)} پاورپوینت
          </span>
          <span className="inline-flex items-center justify-center gap-1 h-[29px] px-1.5 rounded-[10px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <HelpCircle className="w-3 h-3 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(questionsCount)} سوال
          </span>
        </div>
      </button>

      {/* Module 3: Rotbeban */}
      <button
        type="button"
        onClick={() => onOpenModule('points')}
        className="group relative w-full text-right rounded-[22px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800 dark:via-slate-800 dark:to-slate-800/90 border border-[var(--hb-soft-border)] px-3.5 py-3 flex flex-col gap-2.5 overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_24px_-8px_rgba(15,23,42,0.1)] hover:border-[var(--hb-soft-ring)] active:scale-[0.988] transition-all cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-8 h-[2px] rounded-full bg-gradient-to-l from-transparent via-amber-400/55 to-transparent"
        />
        {/* Decorative crest sunburst & laurel arcs */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-3 -top-3 w-40 h-28 opacity-[0.1] dark:opacity-[0.16]"
        >
          <path d="M52 12 L52 46 M22 22 L40 48 M82 22 L64 48 M12 48 L36 56 M92 48 L68 56" stroke="var(--hb-primary)" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22 86 C12 72 14 54 24 44 M82 86 C92 72 90 54 80 44" fill="none" stroke="var(--hb-primary)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="52" cy="60" r="24" fill="none" stroke="var(--hb-primary)" strokeWidth="1.3" strokeDasharray="3 4" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Gold-trimmed academic shield crest badge */}
            <div className="relative w-[56px] h-[56px] rounded-[17px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_8px_18px_-4px_rgba(15,23,42,0.24)] ring-1 ring-inset ring-amber-200/35 overflow-hidden">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 -right-4 w-12 h-12 rounded-full bg-amber-200/25 blur-[6px]"
              />
              <svg viewBox="0 0 48 48" className="relative z-10 w-10 h-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]" aria-hidden="true">
                {/* Side laurel arcs */}
                <path d="M9 32 C5.5 26 6.5 19 10 15" fill="none" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
                <path d="M39 32 C42.5 26 41.5 19 38 15" fill="none" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
                {/* Shield outline */}
                <path
                  d="M24 5.5 L37.5 11.2 L36.5 25.5 C35.5 33.2 29.8 39.2 24 42.2 C18.2 39.2 12.5 33.2 11.5 25.5 L10.5 11.2 Z"
                  fill="rgba(255,255,255,0.14)"
                  stroke="#fde68a"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
                {/* Open book inside shield */}
                <path
                  d="M15.5 28 C18.5 26 21.2 26.5 24 29 C26.8 26.5 29.5 26 32.5 28 L32.5 20 C29.5 18.6 26.8 19.1 24 21.5 C21.2 19.1 18.5 18.6 15.5 20 Z"
                  fill="#ffffff"
                  fillOpacity="0.96"
                />
                {/* Golden flame / torch */}
                <path
                  d="M24 10.8 C26.4 13.7 26.4 16.6 24 19 C21.6 16.6 21.6 13.7 24 10.8 Z"
                  fill="#fcd34d"
                />
                {/* Tiny star dot at base */}
                <circle cx="24" cy="34.2" r="2" fill="#fcd34d" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[17.5px] font-extrabold text-[#0F172A] leading-snug tracking-tight">
                رتبه‌بان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.5] mt-0.5 line-clamp-2">
                امتیازات چهار ماده هیئت علمی: فرهنگی، آموزشی، پژوهشی و اجرایی
              </p>
            </div>
          </div>

          <span className="w-8 h-8 rounded-full bg-[var(--hb-soft-3)] dark:bg-white/[0.08] text-[var(--hb-primary)] flex items-center justify-center shrink-0 group-hover:bg-[var(--hb-primary)] group-hover:text-white transition-colors">
            <ChevronLeft className="w-4.5 h-4.5" strokeWidth={2.5} />
          </span>
        </div>

        {/* 4 sculpted equal tiles with subtle progress bottom bars */}
        <div className="relative z-10 grid grid-cols-4 gap-1.5 border-t border-[var(--hb-soft-border)]/75 pt-2.5">
          {FACULTY_ARTICLES.map((art) => {
            const earned = summary.totals[art.id];
            const target = pointsState.targets[art.id];
            const ratio = target > 0 ? Math.min(1, earned / target) : 0;
            return (
              <div
                key={art.id}
                className="relative flex flex-col items-center justify-center text-center pt-2 pb-2.5 px-1 rounded-[12px] bg-[var(--hb-soft-3)]/90 dark:bg-white/[0.06] border border-[var(--hb-soft-border)]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none gap-0.5 overflow-hidden"
              >
                <div className="flex items-center gap-1 text-[var(--hb-primary)]">
                  {ARTICLE_ICON[art.id]}
                  <span className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums leading-none">
                    {toPersianDigits(earned)}
                  </span>
                </div>
                <span className="text-[10.5px] font-bold text-[#0F172A]/85 dark:text-slate-200 leading-tight whitespace-nowrap">
                  {art.shortLabel}
                </span>
                {/* Subtle micro progress line at bottom of each tile */}
                <span className="absolute bottom-0 inset-x-1.5 h-[2.5px] rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-[var(--hb-primary)] origin-right transition-transform duration-300"
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                </span>
              </div>
            );
          })}
        </div>
      </button>
    </div>
  );
};
