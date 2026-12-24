import React from 'react';
import {
  Award,
  BookOpenCheck,
  CalendarClock,
  ChevronLeft,
  FileText,
  HelpCircle,
} from 'lucide-react';
import type { AppModule, Course, FacultyPointsState, MaterialsState } from '../types';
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
  const materialsCount = materialsState.materials.length;
  const slidesCount = materialsState.materials.filter((m) => m.kind === 'slides').length;
  const handoutsCount = materialsState.materials.filter((m) => m.kind === 'handout').length;
  const questionsCount = materialsState.questions.length;

  const promotionWindow = getPromotionWindow(promotionDate);
  const summary = computePointsSummary(pointsState, {
    promotionWindow,
    period: promotionWindow ? 'current' : 'all',
  });
  const progressPct =
    summary.totalTarget > 0
      ? Math.min(100, Math.round((summary.totalEarned / summary.totalTarget) * 100))
      : 0;

  return (
    <div className="flex-1 flex flex-col px-4 pt-3 pb-8 gap-5">
      {/* Compact Welcome Hero */}
      <section className="rounded-[24px] bg-[var(--hb-hero-bg)] text-white p-5 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -left-10 -bottom-12 w-40 h-40 rounded-full opacity-15 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="absolute -right-8 -top-10 w-32 h-32 rounded-full opacity-10 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }}
        />

        <div className="relative z-10 flex flex-col gap-1.5">
          <h2 className="text-[22px] font-extrabold tracking-tight leading-snug">
            میز کار استاد
          </h2>
          <p className="text-[13px] text-white/85 leading-relaxed">
            {activeTerm
              ? `همه ابزارهای تدریس و ارزیابی در یک جا · ${activeTerm}`
              : 'حضوربان، درس‌بان و رتبه‌بان در یک کلان‌برنامه'}
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-white/15">
          <div className="flex flex-col">
            <span className="text-[19px] font-extrabold tabular-nums leading-tight">
              {toPersianDigits(coursesCount)}
            </span>
            <span className="text-[11.5px] text-white/80 mt-0.5">کلاس فعال</span>
          </div>
          <div className="flex flex-col border-r border-white/15 pr-2.5">
            <span className="text-[19px] font-extrabold tabular-nums leading-tight">
              {toPersianDigits(materialsCount + questionsCount)}
            </span>
            <span className="text-[11.5px] text-white/80 mt-0.5">منبع و سوال</span>
          </div>
          <div className="flex flex-col border-r border-white/15 pr-2.5">
            <span className="text-[19px] font-extrabold tabular-nums leading-tight">
              {toPersianDigits(summary.totalEarned)}
            </span>
            <span className="text-[11.5px] text-white/80 mt-0.5">
              {promotionWindow ? 'امتیاز دوره' : 'امتیاز کل'}
            </span>
          </div>
        </div>
      </section>

      {/* Upcoming Class Notice (only if a real class is coming up today) */}
      {upcomingCourse && (
        <button
          type="button"
          onClick={() => onOpenModule('hozorban')}
          className="w-full text-right rounded-[18px] bg-[var(--hb-soft)] border border-[var(--hb-soft-border)] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[13px] bg-white/80 flex items-center justify-center shrink-0 text-[var(--hb-primary)]">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#0F172A] truncate">
                کلاس بعدی: {upcomingCourse.title}
              </p>
              <p className="text-[12px] text-[var(--hb-primary-text)] truncate tabular-nums mt-0.5">
                {upcomingLabel || formatCourseSchedule(upcomingCourse)}
              </p>
            </div>
          </div>
          <ChevronLeft className="w-5 h-5 text-[var(--hb-primary-text)] shrink-0" />
        </button>
      )}

      {/* Primary Modules */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[14.5px] font-extrabold text-[#0F172A]">بخش‌های استادیار</h3>
          <span className="text-[12px] text-slate-500 tabular-nums">
            {toPersianDigits(3)} بخش
          </span>
        </div>

        {/* Module 1: Hozorban */}
        <button
          type="button"
          onClick={() => onOpenModule('hozorban')}
          className="w-full text-right rounded-[22px] bg-white border border-slate-200/80 p-4 flex flex-col gap-3 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:border-[var(--hb-soft-ring)] active:scale-[0.99] transition-all cursor-pointer min-h-[104px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-[15px] bg-[var(--hb-soft)] flex items-center justify-center shrink-0 p-1.5">
                <img
                  src="/hozorban-logo.png"
                  alt="حضوربان"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h4 className="text-[16.5px] font-extrabold text-[#0F172A] leading-snug">
                  حضوربان
                </h4>
                <p className="text-[12.5px] text-slate-500 leading-relaxed mt-0.5">
                  مدیریت کلاس‌ها، ثبت حضور و غیاب، لیست دانشجویان و گزارش‌ها
                </p>
              </div>
            </div>
            <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
          </div>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--hb-primary-text)] border-t border-slate-100 pt-2.5 tabular-nums">
            <span>{toPersianDigits(coursesCount)} کلاس</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{toPersianDigits(studentsCount)} دانشجو</span>
            {activeTerm && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-slate-500 font-medium truncate">{activeTerm}</span>
              </>
            )}
          </div>
        </button>

        {/* Module 2: Darsban */}
        <button
          type="button"
          onClick={() => onOpenModule('materials')}
          className="w-full text-right rounded-[22px] bg-white border border-slate-200/80 p-4 flex flex-col gap-3 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:border-[var(--hb-soft-ring)] active:scale-[0.99] transition-all cursor-pointer min-h-[104px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-[15px] bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-6 h-6" strokeWidth={2.1} />
              </div>
              <div className="min-w-0">
                <h4 className="text-[16.5px] font-extrabold text-[#0F172A] leading-snug">
                  درس‌بان
                </h4>
                <p className="text-[12.5px] text-slate-500 leading-relaxed mt-0.5">
                  آرشیو جزوه‌ها، پاورپوینت‌های تدریس و بانک سوالات امتحانی
                </p>
              </div>
            </div>
            <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
          </div>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-600 border-t border-slate-100 pt-2.5 tabular-nums flex-wrap">
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              {toPersianDigits(handoutsCount)} جزوه
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{toPersianDigits(slidesCount)} پاورپوینت</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
              {toPersianDigits(questionsCount)} سوال
            </span>
          </div>
        </button>

        {/* Module 3: Rotbeban */}
        <button
          type="button"
          onClick={() => onOpenModule('points')}
          className="w-full text-right rounded-[22px] bg-white border border-slate-200/80 p-4 flex flex-col gap-3 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:border-[var(--hb-soft-ring)] active:scale-[0.99] transition-all cursor-pointer min-h-[104px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-[15px] bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" strokeWidth={2.1} />
              </div>
              <div className="min-w-0">
                <h4 className="text-[16.5px] font-extrabold text-[#0F172A] leading-snug">
                  رتبه‌بان
                </h4>
                <p className="text-[12.5px] text-slate-500 leading-relaxed mt-0.5">
                  امتیازات چهار ماده هیئت علمی: فرهنگی، آموزشی، پژوهشی و اجرایی
                </p>
              </div>
            </div>
            <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
              <span className="font-semibold text-slate-600 truncate">
                {toPersianDigits(summary.totalEarned)} از {toPersianDigits(summary.totalTarget)} امتیاز
                {promotionWindow ? ' (سال ترفیع جاری)' : ' هدف'}
              </span>
              <span className="font-bold text-[var(--hb-primary-text)] shrink-0">
                {toPersianDigits(progressPct)}٪
              </span>
            </div>
            {promotionWindow && (
              <p className="text-[11px] text-slate-500 tabular-nums -mt-1">
                بازه: {promotionWindow.startLabel} تا {promotionWindow.endLabel}
              </p>
            )}
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--hb-primary)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              {FACULTY_ARTICLES.map((art) => (
                <div
                  key={art.id}
                  className="flex flex-col items-center text-center py-1 rounded-lg bg-slate-50"
                >
                  <span className="text-[11px] font-bold text-[#0F172A] tabular-nums leading-tight">
                    {toPersianDigits(summary.totals[art.id])}
                  </span>
                  <span className="text-[10px] text-slate-500 leading-tight mt-0.5">
                    {art.shortLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
