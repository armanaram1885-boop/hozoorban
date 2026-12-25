import React from 'react';
import {
  Calendar,
  CalendarClock,
  ChevronLeft,
  FileText,
  HelpCircle,
  Presentation,
  Users,
} from 'lucide-react';
import type { AppModule, Course, FacultyPointsState, MaterialsState } from '../types';
import {
  computePointsSummary,
  FACULTY_ARTICLES,
  formatShortJalali,
  getPromotionWindow,
} from '../data/pointsStore';
import { formatCourseSchedule, toPersianDigits } from '../utils/persian';

interface EstadyarHubScreenProps {
  activeTerm?: string;
  promotionDate?: string;
  academicRank?: string;
  coursesCount: number;
  studentsCount: number;
  extraEducationalScore?: number;
  upcomingCourse: Course | null;
  upcomingLabel?: string;
  materialsState: MaterialsState;
  pointsState: FacultyPointsState;
  onOpenModule: (module: AppModule) => void;
}

export const EstadyarHubScreen: React.FC<EstadyarHubScreenProps> = ({
  activeTerm,
  promotionDate,
  academicRank,
  coursesCount,
  studentsCount,
  extraEducationalScore = 0,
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
    extraEducationalScore,
    currentRank: academicRank,
  });

  const articleScores = FACULTY_ARTICLES.map((art) => ({
    ...art,
    earned: summary.totals[art.id],
  }));
  const maxArticleScore = Math.max(0, ...articleScores.map((a) => a.earned));

  return (
    <div className="relative flex-1 flex flex-col px-3.5 pt-3.5 pb-3 gap-3.5 overflow-x-clip">
      {/* Ambient soft radial depth glow behind cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-6 h-[520px] opacity-60 dark:opacity-25 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 85% 36% at 50% 18%, var(--hb-soft-2) 0%, transparent 72%), radial-gradient(ellipse 75% 32% at 25% 76%, var(--hb-soft) 0%, transparent 72%)',
        }}
      />

      {/* Module 1: Hozorban — primary tactile hero card */}
      <button
        type="button"
        onClick={() => onOpenModule('hozorban')}
        className="group relative w-full text-right rounded-[26px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800/95 dark:via-slate-800 dark:to-slate-900 border-[1.5px] border-white/95 dark:border-slate-700/80 ring-1 ring-[var(--hb-soft-border)] px-4 py-3.5 flex flex-col gap-3 overflow-hidden shadow-[0_20px_38px_-18px_rgba(6,78,67,0.28),0_8px_18px_-10px_rgba(15,23,42,0.12),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-3px_0_rgba(15,118,110,0.06)] dark:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] hover:-translate-y-[1px] active:scale-[0.986] active:translate-y-0 transition-all duration-200 cursor-pointer"
      >
        {/* Top specular bevel line */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-[2.5px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/45 to-transparent"
        />
        {/* Decorative geometric contour art */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-5 -top-4 w-44 h-32 opacity-[0.14] dark:opacity-[0.18]"
        >
          <circle cx="44" cy="40" r="24" fill="none" stroke="var(--hb-primary)" strokeWidth="1.6" />
          <circle cx="44" cy="40" r="42" fill="none" stroke="var(--hb-primary)" strokeWidth="1.4" />
          <circle cx="44" cy="40" r="62" fill="none" stroke="var(--hb-primary)" strokeWidth="1.1" />
          <path
            d="M8 94 Q50 66 95 88 T176 72"
            fill="none"
            stroke="var(--hb-primary)"
            strokeWidth="1.6"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* 3D sculpted glossy icon badge */}
            <div className="relative w-[62px] h-[62px] rounded-[20px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 p-2.5 shadow-[0_14px_26px_-8px_rgba(6,78,67,0.48),0_4px_8px_-2px_rgba(15,23,42,0.18),inset_0_2px_2px_rgba(255,255,255,0.34),inset_0_-4px_8px_rgba(0,0,0,0.22)] ring-1 ring-inset ring-white/25 overflow-hidden group-hover:scale-[1.03] transition-transform duration-200">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-5 -right-5 w-14 h-14 rounded-full bg-white/28 blur-[6px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 inset-x-0 h-5 bg-gradient-to-t from-black/18 to-transparent"
              />
              <img
                src="/hozorban-logo.png"
                alt="حضوربان"
                className="relative z-10 w-full h-full object-contain brightness-0 invert drop-shadow-[0_2px_4px_rgba(0,0,0,0.24)]"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[18.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug tracking-tight">
                حضوربان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.55] mt-0.5 line-clamp-2">
                مدیریت کلاس‌ها، ثبت حضور و غیاب، لیست دانشجویان و گزارش‌ها
              </p>
            </div>
          </div>

          {/* Elevated glowing primary chevron disc */}
          <span className="w-[42px] h-[42px] rounded-full bg-gradient-to-br from-emerald-400 via-[var(--hb-primary)] to-[var(--hb-primary-dark)] text-white flex items-center justify-center shrink-0 ring-[4px] ring-[var(--hb-soft)]/95 dark:ring-[var(--hb-primary)]/25 shadow-[0_10px_20px_-6px_rgba(16,185,129,0.52),inset_0_1.5px_1px_rgba(255,255,255,0.4)] group-hover:scale-105 transition-transform duration-200">
            <ChevronLeft className="w-5 h-5" strokeWidth={2.7} />
          </span>
        </div>

        {/* Sculpted stat pill row */}
        <div className="relative z-10 flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex flex-auto items-center justify-center gap-1 h-[33px] px-2 rounded-[12px] bg-gradient-to-b from-[var(--hb-soft-4)] to-[var(--hb-soft-3)] dark:from-white/[0.08] dark:to-white/[0.04] border border-[var(--hb-soft-border)] shadow-[0_4px_10px_-5px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <Presentation className="w-3.5 h-3.5 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(coursesCount)} کلاس
          </span>
          <span className="inline-flex flex-auto items-center justify-center gap-1 h-[33px] px-2 rounded-[12px] bg-gradient-to-b from-[var(--hb-soft-4)] to-[var(--hb-soft-3)] dark:from-white/[0.08] dark:to-white/[0.04] border border-[var(--hb-soft-border)] shadow-[0_4px_10px_-5px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <Users className="w-3.5 h-3.5 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(studentsCount)} دانشجو
          </span>
          {activeTerm && (
            <span className="inline-flex flex-auto items-center justify-center gap-1 h-[33px] px-2.5 rounded-[12px] bg-gradient-to-b from-[var(--hb-soft-4)] to-[var(--hb-soft-3)] dark:from-white/[0.08] dark:to-white/[0.04] border border-[var(--hb-soft-border)] shadow-[0_4px_10px_-5px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-[var(--hb-primary)] shrink-0" />
              <span>{toPersianDigits(activeTerm)}</span>
            </span>
          )}
        </div>

        {/* Inline upcoming class line only if a class is coming up today */}
        {upcomingCourse && (
          <div className="relative z-10 flex items-center gap-1.5 text-[11px] text-[var(--hb-primary-text)] font-semibold min-w-0">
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
        className="group relative w-full text-right rounded-[26px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800/95 dark:via-slate-800 dark:to-slate-900 border-[1.5px] border-white/95 dark:border-slate-700/80 ring-1 ring-[var(--hb-soft-border)] px-4 py-3.5 flex flex-col gap-3 overflow-hidden shadow-[0_18px_34px_-18px_rgba(6,78,67,0.24),0_8px_18px_-10px_rgba(15,23,42,0.11),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-3px_0_rgba(15,118,110,0.05)] dark:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] hover:-translate-y-[1px] active:scale-[0.986] active:translate-y-0 transition-all duration-200 cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-[2.5px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/40 to-transparent"
        />
        {/* Decorative book-page fan contour art */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-3 -top-3 w-44 h-32 opacity-[0.13] dark:opacity-[0.17]"
        >
          <path d="M12 88 C32 72 56 72 78 86 L78 24 C56 12 32 14 12 28 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.8" />
          <path d="M24 96 C44 80 68 80 90 94 L90 32 C68 20 44 22 24 36 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.4" />
          <path d="M108 18 L152 40 M108 32 L144 50 M108 46 L136 60" stroke="var(--hb-primary)" strokeWidth="1.4" strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* 3D glossy open-book badge */}
            <div className="relative w-[62px] h-[62px] rounded-[20px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_14px_26px_-8px_rgba(6,78,67,0.48),0_4px_8px_-2px_rgba(15,23,42,0.18),inset_0_2px_2px_rgba(255,255,255,0.34),inset_0_-4px_8px_rgba(0,0,0,0.22)] ring-1 ring-inset ring-white/25 overflow-hidden group-hover:scale-[1.03] transition-transform duration-200">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-5 -right-5 w-14 h-14 rounded-full bg-white/28 blur-[6px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 inset-x-0 h-5 bg-gradient-to-t from-black/18 to-transparent"
              />
              <svg viewBox="0 0 48 48" className="relative z-10 w-10 h-10 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]" aria-hidden="true">
                <path
                  d="M9 32 C14 29 19 29.5 24 33 C29 29.5 34 29 39 32 L39 16 C34 13.5 29 14 24 17.5 C19 14 14 13.5 9 16 Z"
                  fill="rgba(255,255,255,0.24)"
                />
                <path
                  d="M11 33 C15.5 30.2 19.8 30.6 24 33.8 C28.2 30.6 32.5 30.2 37 33 L37 18.5 C32.5 16 28.2 16.5 24 19.6 C19.8 16.5 15.5 16 11 18.5 Z"
                  fill="#ffffff"
                  fillOpacity="0.97"
                />
                <path d="M24 19.6 L24 33.8" stroke="var(--hb-primary-dark)" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
                <path d="M14.5 23 L21 24 M14.5 26.8 L21 27.8" stroke="var(--hb-primary-dark)" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                <path d="M27 24 L33.5 23 M27 27.8 L33.5 26.8" stroke="var(--hb-primary-dark)" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                <path d="M31 11 L36 11 L36 21 L33.5 18.5 L31 21 Z" fill="#fcd34d" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[18.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug tracking-tight">
                درس‌بان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.55] mt-0.5 line-clamp-2">
                آرشیو جزوه‌ها، پاورپوینت‌های تدریس و بانک سوالات امتحانی
              </p>
            </div>
          </div>

          {/* Sculpted ceramic chevron disc */}
          <span className="w-[42px] h-[42px] rounded-full bg-white dark:bg-slate-700/90 border border-slate-200/90 dark:border-slate-600 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0 shadow-[0_8px_16px_-6px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-[0_6px_14px_-4px_rgba(0,0,0,0.4)] group-hover:bg-[var(--hb-primary)] group-hover:border-[var(--hb-primary)] group-hover:text-white transition-all duration-200">
            <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
          </span>
        </div>

        {/* Sculpted 3-tile row with warm center focal tile */}
        <div className="relative z-10 grid grid-cols-3 gap-2 pt-0.5">
          <span className="inline-flex items-center justify-center gap-1.5 h-[33px] px-1.5 rounded-[12px] bg-gradient-to-b from-[var(--hb-soft-4)] to-[var(--hb-soft-3)] dark:from-white/[0.08] dark:to-white/[0.04] border border-[var(--hb-soft-border)] shadow-[0_4px_10px_-5px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <FileText className="w-3.5 h-3.5 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(handoutsCount)} جزوه
          </span>
          <span className="inline-flex items-center justify-center gap-1.5 h-[33px] px-1.5 rounded-[12px] bg-gradient-to-b from-[#FFF5F0] to-[#FCE8DF] dark:from-orange-500/20 dark:to-amber-500/10 border border-[#F5CBB8] dark:border-orange-400/35 shadow-[0_5px_12px_-5px_rgba(194,65,12,0.18),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none text-[11px] font-bold text-[#7C2D12] dark:text-orange-200 tabular-nums whitespace-nowrap">
            <Presentation className="w-3.5 h-3.5 text-[#EA580C] dark:text-orange-300 shrink-0" />
            {toPersianDigits(slidesCount)} پاورپوینت
          </span>
          <span className="inline-flex items-center justify-center gap-1.5 h-[33px] px-1.5 rounded-[12px] bg-gradient-to-b from-[var(--hb-soft-4)] to-[var(--hb-soft-3)] dark:from-white/[0.08] dark:to-white/[0.04] border border-[var(--hb-soft-border)] shadow-[0_4px_10px_-5px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none text-[11px] font-bold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
            <HelpCircle className="w-3.5 h-3.5 text-[var(--hb-primary)] shrink-0" />
            {toPersianDigits(questionsCount)} سوال
          </span>
        </div>
      </button>

      {/* Module 3: Rotbeban */}
      <button
        type="button"
        onClick={() => onOpenModule('points')}
        className="group relative w-full text-right rounded-[26px] bg-gradient-to-bl from-white via-white to-[var(--hb-soft-4)] dark:from-slate-800/95 dark:via-slate-800 dark:to-slate-900 border-[1.5px] border-white/95 dark:border-slate-700/80 ring-1 ring-[var(--hb-soft-border)] px-4 py-3.5 flex flex-col gap-3 overflow-hidden shadow-[0_18px_34px_-18px_rgba(6,78,67,0.24),0_8px_18px_-10px_rgba(15,23,42,0.11),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-3px_0_rgba(15,118,110,0.05)] dark:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] hover:-translate-y-[1px] active:scale-[0.986] active:translate-y-0 transition-all duration-200 cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-[2.5px] rounded-full bg-gradient-to-l from-transparent via-amber-400/65 to-transparent"
        />
        {/* Decorative crest sunburst & laurel arcs */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 120"
          className="pointer-events-none select-none absolute -left-3 -top-3 w-44 h-32 opacity-[0.14] dark:opacity-[0.18]"
        >
          <path d="M52 12 L52 46 M22 22 L40 48 M82 22 L64 48 M12 48 L36 56 M92 48 L68 56" stroke="var(--hb-primary)" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22 86 C12 72 14 54 24 44 M82 86 C92 72 90 54 80 44" fill="none" stroke="var(--hb-primary)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="52" cy="60" r="24" fill="none" stroke="var(--hb-primary)" strokeWidth="1.3" strokeDasharray="3 4" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* 3D glossy gold-trimmed shield badge */}
            <div className="relative w-[62px] h-[62px] rounded-[20px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_14px_26px_-8px_rgba(6,78,67,0.48),0_4px_8px_-2px_rgba(15,23,42,0.18),inset_0_2px_2px_rgba(255,255,255,0.34),inset_0_-4px_8px_rgba(0,0,0,0.22)] ring-1 ring-inset ring-amber-200/45 overflow-hidden group-hover:scale-[1.03] transition-transform duration-200">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-5 -right-5 w-14 h-14 rounded-full bg-amber-200/32 blur-[6px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 inset-x-0 h-5 bg-gradient-to-t from-black/18 to-transparent"
              />
              <svg viewBox="0 0 48 48" className="relative z-10 w-10 h-10 drop-shadow-[0_2px_4px_rgba(0,0,0,0.24)]" aria-hidden="true">
                <path d="M9 32 C5.5 26 6.5 19 10 15" fill="none" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" opacity="0.88" />
                <path d="M39 32 C42.5 26 41.5 19 38 15" fill="none" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" opacity="0.88" />
                <path
                  d="M24 5.5 L37.5 11.2 L36.5 25.5 C35.5 33.2 29.8 39.2 24 42.2 C18.2 39.2 12.5 33.2 11.5 25.5 L10.5 11.2 Z"
                  fill="rgba(255,255,255,0.16)"
                  stroke="#fde68a"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M15.5 28 C18.5 26 21.2 26.5 24 29 C26.8 26.5 29.5 26 32.5 28 L32.5 20 C29.5 18.6 26.8 19.1 24 21.5 C21.2 19.1 18.5 18.6 15.5 20 Z"
                  fill="#ffffff"
                  fillOpacity="0.97"
                />
                <path
                  d="M24 10.8 C26.4 13.7 26.4 16.6 24 19 C21.6 16.6 21.6 13.7 24 10.8 Z"
                  fill="#fcd34d"
                />
                <circle cx="24" cy="34.2" r="2" fill="#fcd34d" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[18.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug tracking-tight">
                رتبه‌بان
              </h2>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-[1.55] mt-0.5 line-clamp-2">
                امتیازات چهار ماده هیئت علمی: فرهنگی، آموزشی، پژوهشی و اجرایی
              </p>
            </div>
          </div>

          {/* Sculpted ceramic chevron disc */}
          <span className="w-[42px] h-[42px] rounded-full bg-white dark:bg-slate-700/90 border border-slate-200/90 dark:border-slate-600 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0 shadow-[0_8px_16px_-6px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-[0_6px_14px_-4px_rgba(0,0,0,0.4)] group-hover:bg-[var(--hb-primary)] group-hover:border-[var(--hb-primary)] group-hover:text-white transition-all duration-200">
            <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
          </span>
        </div>

        {/* 4 elevated ceramic score tiles (no icons — highest score softly pops forward in 3D!) */}
        <div className="relative z-10 grid grid-cols-4 gap-2 pt-0.5">
          {articleScores.map((art) => {
            const isTop = maxArticleScore > 0 && art.earned === maxArticleScore;
            return (
              <div
                key={art.id}
                className={
                  isTop
                    ? 'flex flex-col items-center justify-center text-center py-2.5 px-1 rounded-[14px] bg-gradient-to-b from-[#ECFDF5] to-[#D1FAE5]/90 dark:from-emerald-500/25 dark:to-emerald-600/15 border-[1.5px] border-emerald-400/75 dark:border-emerald-400/50 shadow-[0_10px_20px_-8px_rgba(16,185,129,0.4),inset_0_1.5px_0_rgba(255,255,255,0.95)] dark:shadow-none -translate-y-[2px] gap-1'
                    : 'flex flex-col items-center justify-center text-center py-2.5 px-1 rounded-[14px] bg-gradient-to-b from-slate-50 to-slate-100/80 dark:from-white/[0.08] dark:to-white/[0.04] border border-slate-200/85 dark:border-slate-700/80 shadow-[0_4px_10px_-6px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-none gap-1'
                }
              >
                <span
                  className={
                    isTop
                      ? 'text-[16px] font-extrabold text-[var(--hb-primary-text)] dark:text-emerald-200 tabular-nums leading-none'
                      : 'text-[15px] font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums leading-none'
                  }
                >
                  {toPersianDigits(art.earned)}
                </span>
                <span
                  className={
                    isTop
                      ? 'text-[11px] font-extrabold text-[var(--hb-primary-dark)] dark:text-emerald-100 leading-tight whitespace-nowrap'
                      : 'text-[11px] font-bold text-[#0F172A]/85 dark:text-slate-200 leading-tight whitespace-nowrap'
                  }
                >
                  {art.shortLabel}
                </span>
              </div>
            );
          })}
        </div>

        {/* Warm recessed golden-amber deadline strip matching the reference image */}
        {promotionWindow && (
          <div
            dir="rtl"
            className="relative z-10 flex items-center justify-center gap-1.5 rounded-[13px] bg-gradient-to-l from-[#FEF3C7]/95 via-[#FFFBEB] to-[#FDE68A]/75 dark:from-amber-500/20 dark:via-amber-500/12 dark:to-amber-600/20 border border-[#F6CA65]/80 dark:border-amber-400/35 px-3 py-2 text-[12px] font-bold text-[#78350F] dark:text-amber-200 shadow-[0_4px_10px_-6px_rgba(180,83,9,0.22),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none tabular-nums"
          >
            <Calendar className="w-4 h-4 text-[#B45309] dark:text-amber-300 shrink-0" />
            <span className="truncate">
              موعد ترفیع: {formatShortJalali(promotionWindow.endDate)}
            </span>
          </div>
        )}
      </button>

      {/* Subtle thin graphic accent anchored beneath the Home cards (no footer) */}
      <div
        aria-hidden="true"
        className="mt-auto pt-2 pb-1.5 flex items-center justify-center gap-2.5 select-none pointer-events-none"
      >
        <svg viewBox="0 0 360 18" className="w-full h-[18px] opacity-85" preserveAspectRatio="none">
          <defs>
            <linearGradient id="hb-home-line-r" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--hb-primary)" stopOpacity="0" />
              <stop offset="65%" stopColor="var(--hb-primary)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--hb-primary)" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="hb-home-line-l" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--hb-primary)" stopOpacity="0.65" />
              <stop offset="35%" stopColor="var(--hb-primary)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--hb-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M8 9 H158" stroke="url(#hb-home-line-r)" strokeWidth="1.25" strokeLinecap="round" />
          <path d="M202 9 H352" stroke="url(#hb-home-line-l)" strokeWidth="1.25" strokeLinecap="round" />
          <path d="M168 9 L174 4 L180 9 L174 14 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.15" strokeOpacity="0.5" />
          <circle cx="180" cy="9" r="3.2" fill="var(--hb-primary)" fillOpacity="0.78" />
          <path d="M180 9 L186 4 L192 9 L186 14 Z" fill="none" stroke="var(--hb-primary)" strokeWidth="1.15" strokeOpacity="0.5" />
        </svg>
      </div>
    </div>
  );
};
