import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertTriangle,
  Award,
  BarChart2,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderDown,
  FolderOpen,
  GraduationCap,
  RefreshCw,
  Share2,
  ShieldCheck,
  StickyNote,
  User,
} from 'lucide-react';
import {
  AttendanceRecord,
  ClassSession,
  Course,
  Student,
  StudentReport,
} from '../types';
import { ExportActionMode, SaveActionResult } from '../utils/fileSave';
import {
  exportCourseSummaryPdf,
  exportCourseSummaryXlsx,
  exportSessionReportPdf,
  exportSessionReportXlsx,
  exportTimelineReportPdf,
  exportTimelineReportXlsx,
} from '../utils/reportExport';
import { shareStudentStatus } from '../utils/shareStudent';
import {
  formatCourseSchedule,
  formatCourseWithSchedule,
  persianDate,
  toPersianDigits,
} from '../utils/persian';
import { CircularProgress, EmptyState, ModalDialog } from './CommonUI';

interface ReportsScreenProps {
  courses: Course[];
  selectedCourse: Course | null;
  onSelectCourse: (courseId: number) => void;
  students: Student[];
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
  reports: StudentReport[];
  onNotify?: (msg: string) => void;
  onUpdateMaxAbsences?: (courseId: number, maxAbsences: number) => void;
}

function formatPercent(value: number): string {
  return toPersianDigits(Math.round(value));
}

const ExportButtons: React.FC<{
  disabled?: boolean;
  busy?: boolean;
  onExcel: () => void;
  onPdf: () => void;
}> = ({ disabled, busy, onExcel, onPdf }) => (
  <div className="flex items-center gap-1.5 shrink-0">
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onExcel}
      className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] text-[12px] font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
    >
      <FileSpreadsheet className="w-3.5 h-3.5" />
      <span>اکسل</span>
    </button>
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onPdf}
      className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FFE4E6] hover:bg-[#fecdd3] text-[#BE123C] text-[12px] font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
    >
      <FileText className="w-3.5 h-3.5" />
      <span>PDF</span>
    </button>
  </div>
);

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  courses,
  selectedCourse,
  onSelectCourse,
  students,
  sessions,
  attendance,
  reports,
  onNotify,
  onUpdateMaxAbsences,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [refreshBanner, setRefreshBanner] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);
  const [pendingExport, setPendingExport] = useState<{
    label: string;
    run: (mode: ExportActionMode) => Promise<SaveActionResult>;
  } | null>(null);
  const [courseMenuOpen, setCourseMenuOpen] = useState<boolean>(false);
  const coursePickerRef = useRef<HTMLDivElement>(null);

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
      if (pendingExport) {
        e.preventDefault();
        setPendingExport(null);
      } else if (courseMenuOpen) {
        e.preventDefault();
        setCourseMenuOpen(false);
      }
    };
    window.addEventListener('hozorban-close-modal', onCloseModal);
    return () => window.removeEventListener('hozorban-close-modal', onCloseModal);
  }, [pendingExport, courseMenuOpen]);

  const runExport = async (mode: ExportActionMode) => {
    if (exporting || !pendingExport) return;
    const { run, label } = pendingExport;
    setPendingExport(null);
    setExporting(true);
    try {
      const result = await run(mode);
      if (result.status === 'saved') {
        if (mode === 'share') {
          onNotify?.(`${label} آماده اشتراک‌گذاری شد.`);
        } else if (result.locationLabel) {
          onNotify?.(`${label} در «${result.locationLabel}» ذخیره شد.`);
        } else {
          onNotify?.(`${label} با موفقیت ذخیره شد.`);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      onNotify?.(`تولید ${label} ناموفق بود${msg ? `: ${msg}` : '.'}`);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (sessions.length === 0) {
      setSelectedSessionId(0);
    } else if (!sessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const studentById = useMemo(() => {
    const map = new Map<number, Student>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.sessionType !== 'CANCELLED'),
    [sessions],
  );
  const cancelledSessionsCount = sessions.length - activeSessions.length;
  const maxAbsences =
    selectedCourse && typeof selectedCourse.maxAbsences === 'number'
      ? selectedCourse.maxAbsences
      : 3;

  const activeSessionIds = useMemo(() => new Set(activeSessions.map((s) => s.id)), [activeSessions]);
  const courseAttendance = useMemo(
    () => attendance.filter((a) => activeSessionIds.has(a.sessionId)),
    [attendance, activeSessionIds],
  );

  // Per-student rate (present + late) / total records
  const studentRates = useMemo(() => {
    return reports.map((r) => {
      const total = r.presentCount + r.absentCount + r.lateCount;
      const rate = total === 0 ? 100 : ((r.presentCount + r.lateCount) * 100) / total;
      return { report: r, total, rate };
    });
  }, [reports]);

  // Overall record metrics
  const metrics = useMemo(() => {
    const totalRecords = courseAttendance.length;
    const presentOrLate = courseAttendance.filter(
      (a) => a.status === 'PRESENT' || a.status === 'LATE',
    ).length;
    const totalAbsences = courseAttendance.filter((a) => a.status === 'ABSENT').length;

    const overallRate = totalRecords === 0 ? 0 : (presentOrLate * 100) / totalRecords;
    const studentsWithRecords = studentRates.filter((s) => s.total > 0);
    const avgStudentRate =
      studentsWithRecords.length === 0
        ? 0
        : studentsWithRecords.reduce((sum, s) => sum + s.rate, 0) / studentsWithRecords.length;

    const sortedByRate = [...studentsWithRecords].sort((a, b) => b.rate - a.rate);
    const highest = sortedByRate[0] ?? null;
    const lowest = sortedByRate[sortedByRate.length - 1] ?? null;

    // University standard: more than maxAbsences unexcused absences bars the student from the exam;
    // exactly maxAbsences means they are at the borderline (one absence away from being barred).
    const bannedStudents =
      maxAbsences > 0 ? reports.filter((r) => r.unexcusedCount > maxAbsences) : [];
    const borderlineStudents =
      maxAbsences > 0 ? reports.filter((r) => r.unexcusedCount === maxAbsences) : [];
    const perfectAttendanceStudents = studentsWithRecords
      .filter((s) => s.report.absentCount === 0)
      .map((s) => s.report)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
    const topScored = [...reports]
      .filter((r) => r.totalScore !== 0)
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 5);

    return {
      totalRecords,
      presentOrLate,
      totalAbsences,
      overallRate,
      avgStudentRate,
      highest,
      lowest,
      perfectAttendanceStudents,
      bannedStudents,
      borderlineStudents,
      topScored,
    };
  }, [courseAttendance, studentRates, reports, maxAbsences]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId],
  );

  const selectedSessionData = useMemo(() => {
    if (!selectedSession) return null;
    const records = attendance.filter((a) => a.sessionId === selectedSession.id);
    const absentees = records
      .filter((r) => r.status === 'ABSENT')
      .map((r) => ({
        record: r,
        student: studentById.get(r.studentId),
      }))
      .filter((x): x is { record: AttendanceRecord; student: Student } => Boolean(x.student));
    const presentCount = records.filter((r) => r.status === 'PRESENT').length;
    const lateCount = records.filter((r) => r.status === 'LATE').length;
    const rowsForCsv = students.map((student) => {
      const rec = records.find((r) => r.studentId === student.id);
      const status = rec?.status ?? 'PRESENT';
      const statusLabel = status === 'PRESENT' ? 'حاضر' : status === 'ABSENT' ? 'غایب' : 'تأخیر';
      const absenceLabel =
        status === 'ABSENT'
          ? rec?.absenceType === 'EXCUSED'
            ? 'موجه'
            : 'غیرموجه'
          : '-';
      return {
        student,
        statusLabel,
        absenceLabel,
        note: rec?.note ?? '',
        score: rec?.score ?? 0,
      };
    });
    return { absentees, presentCount, lateCount, rowsForCsv };
  }, [selectedSession, attendance, studentById, students]);

  // Chronological & Supplementary Report
  const monthlyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of activeSessions) {
      const ym = persianDate(s.dateMillis).slice(0, 7); // YYYY/MM
      map.set(ym, (map.get(ym) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([monthKey, count]) => ({ monthKey, count }));
  }, [activeSessions]);

  const sessionsWithMostAbsences = useMemo(() => {
    return sessions
      .map((session) => {
        const recs =
          session.sessionType === 'CANCELLED'
            ? []
            : attendance.filter((a) => a.sessionId === session.id && a.status === 'ABSENT');
        const absentStudents = recs
          .map((r) => studentById.get(r.studentId))
          .filter((s): s is Student => Boolean(s));
        return { session, absentStudents };
      })
      .sort((a, b) => {
        const aCancel = a.session.sessionType === 'CANCELLED' ? 1 : 0;
        const bCancel = b.session.sessionType === 'CANCELLED' ? 1 : 0;
        if (aCancel !== bCancel) return aCancel - bCancel;
        if (b.absentStudents.length !== a.absentStudents.length) {
          return b.absentStudents.length - a.absentStudents.length;
        }
        return b.session.dateMillis - a.session.dateMillis;
      });
  }, [sessions, attendance, studentById]);

  const statusBadge = useMemo(() => {
    if (metrics.totalRecords === 0) {
      return { label: 'بدون داده', bg: '#F1F5F9', color: '#64748B' };
    }
    if (metrics.bannedStudents.length > 0) {
      return {
        label: `${toPersianDigits(metrics.bannedStudents.length)} محروم از امتحان`,
        bg: '#FFE4E6',
        color: '#BE123C',
      };
    }
    if (metrics.borderlineStudents.length > 0) {
      return {
        label: `${toPersianDigits(metrics.borderlineStudents.length)} در مرز محرومیت`,
        bg: '#FEF3C7',
        color: '#B45309',
      };
    }
    return { label: 'وضعیت مجاز', bg: '#DCF5EC', color: '#0F6A52' };
  }, [metrics.bannedStudents.length, metrics.borderlineStudents.length, metrics.totalRecords]);

  if (courses.length === 0) {
    return (
      <div className="p-4 pb-24">
        <div className="rounded-[24px] bg-white p-6">
          <EmptyState
            title="هنوز کلاسی ثبت نشده است"
            subtitle="برای مشاهده‌ی گزارش‌ها، ابتدا از بخش کلاس‌ها یک کلاس ایجاد کنید."
          />
        </div>
      </div>
    );
  }

  const courseDisplayName = formatCourseWithSchedule(selectedCourse);

  return (
    <div key={refreshTick} className="flex flex-col p-4 pb-28 gap-4">
      {/* Card 1: انتخاب کلاس فعال */}
      <section className="relative z-20 rounded-[24px] bg-white p-4 shadow-[0_3px_16px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3.5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-[14px] bg-[#E8F8F2] text-[#0F6A52] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex flex-col">
            <span className="text-[12.5px] text-slate-500">کلاس و ساعت برگزاری</span>
            <h2 className="text-[18px] font-extrabold text-[#0F172A] leading-snug">
              انتخاب کلاس فعال
            </h2>
          </div>
        </div>

        {/* Custom themed graphical course picker */}
        <div ref={coursePickerRef} className="relative w-full">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={courseMenuOpen}
            onClick={() => setCourseMenuOpen((open) => !open)}
            className={`w-full min-h-[52px] rounded-[16px] border px-3.5 py-2 flex items-center justify-between gap-2.5 text-right transition cursor-pointer ${
              courseMenuOpen
                ? 'bg-[#E8F8F2] border-[#0F766E] shadow-[0_0_0_3px_rgba(15,118,110,0.08)]'
                : 'bg-[#F0FDFA] border-[#D4EFE4] hover:border-[#0F766E]/50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <CalendarDays className="w-5 h-5 text-[#0F6A52] shrink-0" />
              {selectedCourse ? (
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="text-[15px] font-extrabold text-[#0F172A] truncate">
                    {selectedCourse.title}
                  </span>
                  {formatCourseSchedule(selectedCourse) && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#DCF5EC] text-[#0F6A52] text-[12px] font-semibold whitespace-nowrap shrink-0 tabular-nums">
                      {formatCourseSchedule(selectedCourse)}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[15px] font-bold text-[#0F172A]">
                  انتخاب کلاس مورد نظر...
                </span>
              )}
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#0F6A52] shrink-0 transition-transform duration-200 ${
                courseMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {courseMenuOpen && (
            <div
              role="listbox"
              aria-label="فهرست کلاس‌ها"
              className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 rounded-[20px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.16)] p-2 flex flex-col gap-1 max-h-[300px] overflow-y-auto"
            >
              {courses.map((c, idx) => {
                const isSelected = selectedCourse?.id === c.id;
                const schedule = formatCourseSchedule(c);
                const prevSelected = idx > 0 && selectedCourse?.id === courses[idx - 1].id;
                const showDivider = idx > 0 && !isSelected && !prevSelected;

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

        {selectedCourse && (
          <button
            type="button"
            onClick={() => {
              setRefreshTick((t) => t + 1);
              setRefreshBanner('گزارش با آخرین داده‌های ثبت‌شده به‌روزرسانی شد.');
              setTimeout(() => setRefreshBanner(''), 2500);
            }}
            className="no-print w-full h-[46px] rounded-full bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] font-bold text-[14px] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>به‌روزرسانی و واکشی گزارش</span>
          </button>
        )}

        {refreshBanner && (
          <p className="text-[12px] text-[#0F6A52] text-center font-semibold">{refreshBanner}</p>
        )}
      </section>

      {!selectedCourse ? (
        <section className="rounded-[26px] bg-gradient-to-b from-[#EDF9F4] to-[#FFFFFF] border border-[#D4EFE4] px-6 py-10 shadow-[0_4px_20px_rgba(15,118,110,0.06)] flex flex-col items-center justify-center text-center gap-5">
          <div className="w-20 h-20 rounded-full bg-white shadow-[0_8px_24px_rgba(15,118,110,0.14)] p-1.5 flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-gradient-to-br from-[#D1FAE5] to-[#99F6E4] flex items-center justify-center">
              <BarChart2 className="w-8 h-8 text-[#0F6A52]" strokeWidth={2.4} />
            </div>
          </div>

          <p className="text-[16.5px] font-extrabold text-[#0F172A] leading-relaxed max-w-[290px]">
            لطفاً برای مشاهده گزارش، کلاس مورد نظر را انتخاب نمایید.
          </p>

          <div className="flex flex-col items-center justify-center gap-2.5 w-full max-w-[180px] pt-1">
            <button
              type="button"
              onClick={() => {
                setCourseMenuOpen(true);
                onNotify?.('کلاس مورد نظر را از فهرست بالا انتخاب کنید.');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] text-[13.5px] font-bold cursor-pointer transition"
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>گزارش جلسات</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCourseMenuOpen(true);
                onNotify?.('برای دریافت خروجی اکسل، ابتدا کلاس را انتخاب کنید.');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E8F8F2] hover:bg-[#DCF5EC] text-[#0F6A52] text-[13.5px] font-bold cursor-pointer transition"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>خروجی اکسل</span>
            </button>
          </div>
        </section>
      ) : (
        <>

      {/* Card 2: شاخص کلی انضباط و حضور */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                شاخص کلی انضباط و حضور
              </h3>
              <p className="text-[12px] text-slate-500 leading-relaxed">
                کلاس: {courseDisplayName}
              </p>
            </div>
          </div>
          <span
            className="px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0"
            style={{ backgroundColor: statusBadge.bg, color: statusBadge.color }}
          >
            {statusBadge.label}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex flex-col gap-1">
            <span className="text-[21px] font-extrabold text-[#0F172A] tabular-nums">
              {formatPercent(metrics.overallRate)}٪ حاضر
            </span>
            <span className="text-[13px] text-slate-500">
              {metrics.totalAbsences === 0
                ? 'بدون غیبت ثبت‌شده در کلاس'
                : `${toPersianDigits(metrics.totalAbsences)} غیبت ثبت‌شده در کلاس`}
            </span>
          </div>
          <CircularProgress
            percent={Math.round(metrics.overallRate)}
            size={84}
            strokeWidth={7}
            color={
              metrics.bannedStudents.length > 0
                ? '#E11D48'
                : metrics.borderlineStudents.length > 0
                  ? '#D97706'
                  : '#059669'
            }
            trackColor="#E2E8F0"
            labelColor="#0F172A"
            labelSizeClass="text-[16px]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[16px] bg-[#F4F9F7] border border-slate-100 p-3 flex flex-col gap-1">
            <span className="text-[12px] text-slate-500">محروم / در مرز امتحان</span>
            <span className="text-[15.5px] font-extrabold text-[#0F172A] tabular-nums">
              {maxAbsences === 0
                ? 'غیرفعال'
                : metrics.bannedStudents.length === 0 && metrics.borderlineStudents.length === 0
                  ? '۰ دانشجو'
                  : `${toPersianDigits(metrics.bannedStudents.length)} محروم · ${toPersianDigits(metrics.borderlineStudents.length)} مرز`}
            </span>
          </div>
          <div className="rounded-[16px] bg-[#F4F9F7] border border-slate-100 p-3 flex flex-col gap-1">
            <span className="text-[12px] text-slate-500">تعداد جلسات دایر</span>
            <span className="text-[16px] font-extrabold text-[#0F6A52] tabular-nums">
              {toPersianDigits(activeSessions.length)} جلسه
              {cancelledSessionsCount > 0 && (
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  ({toPersianDigits(cancelledSessionsCount)} تعطیل)
                </span>
              )}
            </span>
          </div>
        </div>
      </section>

      {/* Card 3: گزارش وضعیت کل کلاس */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                گزارش وضعیت کل کلاس
              </h3>
              <p className="text-[12px] text-slate-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={reports.length === 0}
            busy={exporting}
            onExcel={() =>
              setPendingExport({
                label: 'فایل اکسل گزارش کل کلاس',
                run: (mode) =>
                  exportCourseSummaryXlsx(
                    courseDisplayName,
                    reports,
                    sessions,
                    courseAttendance,
                    maxAbsences,
                    mode,
                  ),
              })
            }
            onPdf={() =>
              setPendingExport({
                label: 'فایل PDF گزارش کل کلاس',
                run: (mode) =>
                  exportCourseSummaryPdf(
                    courseDisplayName,
                    reports,
                    sessions,
                    courseAttendance,
                    maxAbsences,
                    mode,
                  ),
              })
            }
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="rounded-[14px] bg-[#F5F6F8] px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-[13.5px] text-gray-600">میانگین حضور کل کلاس</span>
            <span className="text-[14.5px] font-bold text-[#1D2228]">
              {formatPercent(metrics.overallRate)}٪
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[14px] bg-[#F5F6F8] p-3 flex flex-col gap-1">
            <span className="text-[12px] text-gray-500">بیشترین حضور</span>
            {metrics.highest ? (
              <>
                <span className="text-[14px] font-bold text-[#1D2228] truncate">
                  {metrics.highest.report.fullName}
                </span>
                <span className="text-[12.5px] text-[#1E7E52] font-semibold">
                  نرخ: {formatPercent(metrics.highest.rate)}٪
                </span>
              </>
            ) : (
              <span className="text-[13px] text-gray-400">داده‌ای ثبت نشده</span>
            )}
          </div>

          <div className="rounded-[14px] bg-[#F5F6F8] p-3 flex flex-col gap-1">
            <span className="text-[12px] text-gray-500">کمترین حضور</span>
            {metrics.lowest ? (
              <>
                <span className="text-[14px] font-bold text-[#1D2228] truncate">
                  {metrics.lowest.report.fullName}
                </span>
                <span className="text-[12.5px] text-[#C23B58] font-semibold">
                  نرخ: {formatPercent(metrics.lowest.rate)}٪
                </span>
              </>
            ) : (
              <span className="text-[13px] text-gray-400">داده‌ای ثبت نشده</span>
            )}
          </div>
        </div>

        {/* University standard max unexcused absence limit control */}
        <div className="rounded-[16px] bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#C23B58] shrink-0 mt-0.5" />
            <div className="flex flex-col">
              <span className="text-[13.5px] font-bold text-[#0F172A]">
                حداکثر غیبت غیرموجه مجاز
              </span>
              <span className="text-[11.5px] text-slate-500">
                بیش از این تعداد = منع از شرکت در امتحان (استاندارد: ۳ جلسه)
              </span>
            </div>
          </div>
          <input
            type="number"
            min={0}
            max={30}
            value={maxAbsences}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value || '0', 10);
              const next = Math.max(0, Math.min(30, Number.isNaN(v) ? 0 : v));
              onUpdateMaxAbsences?.(selectedCourse.id, next);
            }}
            className="w-16 shrink-0 rounded-xl border border-gray-300 bg-white px-2.5 py-1.5 text-center font-bold text-[15px] focus:outline-none focus:border-[#0F766E] tabular-nums"
          />
        </div>

        {/* Emerald List: students with 100% attendance */}
        <div className="rounded-[16px] bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[#065F46] font-bold text-[13.5px]">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>دانشجویان با حضور صددرصدی:</span>
            </div>
            {metrics.perfectAttendanceStudents.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold tabular-nums shrink-0">
                {toPersianDigits(metrics.perfectAttendanceStudents.length)} نفر
              </span>
            )}
          </div>

          {metrics.totalRecords === 0 ? (
            <p className="text-[12.5px] text-[#065F46]/75">
              هنوز رکورد حضور و غیابی برای این کلاس ثبت نشده است.
            </p>
          ) : metrics.perfectAttendanceStudents.length === 0 ? (
            <p className="text-[12.5px] text-[#065F46]/75">
              در حال حاضر دانشجویی با حضور صددرصدی ثبت نشده است.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {metrics.perfectAttendanceStudents.map((r) => (
                <div
                  key={r.studentId}
                  className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 border border-[#A7F3D0]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="font-semibold text-[13px] text-[#065F46] truncate">
                      {r.fullName} ({toPersianDigits(r.studentNumber)})
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#059669] text-white text-[11.5px] font-bold tabular-nums shrink-0">
                    {r.lateCount > 0 ? `۱۰۰٪ (${toPersianDigits(r.lateCount)} تأخیر)` : '۱۰۰٪'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Red Alert: barred from exam (> maxAbsences unexcused absences) */}
        {maxAbsences > 0 && (
          <div className="rounded-[16px] bg-[#FFF1F2] border border-[#FECDD3] p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-[#BE123C] font-bold text-[13.5px]">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  محروم از امتحان (بیش از {toPersianDigits(maxAbsences)} جلسه غیبت غیرموجه):
                </span>
              </div>
              {metrics.bannedStudents.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[11px] font-bold tabular-nums shrink-0">
                  {toPersianDigits(metrics.bannedStudents.length)} نفر
                </span>
              )}
            </div>

            {metrics.bannedStudents.length === 0 ? (
              <p className="text-[12.5px] text-[#9F1239]/80">
                در حال حاضر هیچ دانشجویی بیش از {toPersianDigits(maxAbsences)} غیبت غیرموجه ندارد.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {metrics.bannedStudents.map((r) => {
                  const studentObj = studentById.get(r.studentId);
                  return (
                    <div
                      key={r.studentId}
                      className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 border border-[#FECDD3]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <User className="w-4 h-4 text-[#BE123C] shrink-0" />
                        <span className="font-semibold text-[13px] text-[#BE123C] truncate">
                          {r.fullName} ({toPersianDigits(r.studentNumber)})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {studentObj && (
                          <button
                            type="button"
                            aria-label="اشتراک‌گذاری وضعیت"
                            onClick={async () => {
                              try {
                                const res = await shareStudentStatus({
                                  student: studentObj,
                                  report: r,
                                  courseTitle: courseDisplayName,
                                  maxAbsences,
                                });
                                if (res === 'copied') {
                                  onNotify?.(`گزارش وضعیت «${r.fullName}» کپی شد.`);
                                }
                              } catch {
                                onNotify?.('اشتراک‌گذاری ناموفق بود.');
                              }
                            }}
                            className="p-1 rounded-full hover:bg-[#DCF5EC] text-[#0F6A52] cursor-pointer transition"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E11D48] text-white text-[11.5px] font-bold tabular-nums">
                          {toPersianDigits(r.unexcusedCount)} غیرموجه
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Amber Warning: exactly at the limit (borderline) */}
        {maxAbsences > 0 && metrics.borderlineStudents.length > 0 && (
          <div className="rounded-[16px] bg-[#FFFBEB] border border-[#FDE68A] p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[#B45309] font-bold text-[13.5px]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                در آستانه محرومیت ({toPersianDigits(maxAbsences)} غیبت غیرموجه — با غیبت بعدی محروم می‌شوند):
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              {metrics.borderlineStudents.map((r) => {
                const studentObj = studentById.get(r.studentId);
                return (
                  <div
                    key={r.studentId}
                    className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 border border-[#FDE68A]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <User className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span className="font-semibold text-[13px] text-[#92400E] truncate">
                        {r.fullName} ({toPersianDigits(r.studentNumber)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {studentObj && (
                        <button
                          type="button"
                          aria-label="اشتراک‌گذاری وضعیت"
                          onClick={async () => {
                            try {
                              const res = await shareStudentStatus({
                                student: studentObj,
                                report: r,
                                courseTitle: courseDisplayName,
                                maxAbsences,
                              });
                              if (res === 'copied') {
                                onNotify?.(`گزارش وضعیت «${r.fullName}» کپی شد.`);
                              }
                            } catch {
                              onNotify?.('اشتراک‌گذاری ناموفق بود.');
                            }
                          }}
                          className="p-1 rounded-full hover:bg-[#DCF5EC] text-[#0F6A52] cursor-pointer transition"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11.5px] font-bold tabular-nums">
                        {toPersianDigits(r.unexcusedCount)} غیرموجه
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Activity Scores Summary */}
        {metrics.topScored.length > 0 && (
          <div className="rounded-[16px] bg-[#F4F9F7] border border-[#D4EFE4] p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[#0F6A52] font-bold text-[13.5px]">
              <Award className="w-4 h-4 shrink-0" />
              <span>امتیاز فعالیت کلاسی دانشجویان:</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {metrics.topScored.map((r) => (
                <div
                  key={r.studentId}
                  className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 border border-slate-100"
                >
                  <span className="text-[13px] font-semibold text-[#0F172A] truncate">
                    {r.fullName}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[12px] font-extrabold tabular-nums shrink-0 ${
                      r.totalScore > 0
                        ? 'bg-[#DCF5EC] text-[#0F6A52]'
                        : 'bg-[#FFE4E6] text-[#BE123C]'
                    }`}
                  >
                    {r.totalScore > 0
                      ? `+${toPersianDigits(r.totalScore)}`
                      : toPersianDigits(r.totalScore)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Card 4: گزارش جلسات خاص */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                گزارش جلسات خاص
              </h3>
              <p className="text-[12px] text-slate-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={!selectedSession || !selectedSessionData}
            busy={exporting}
            onExcel={() => {
              if (selectedSession && selectedSessionData) {
                setPendingExport({
                  label: 'فایل اکسل جلسه',
                  run: (mode) =>
                    exportSessionReportXlsx(
                      courseDisplayName,
                      selectedSession,
                      selectedSessionData.rowsForCsv,
                      mode,
                    ),
                });
              }
            }}
            onPdf={() => {
              if (selectedSession && selectedSessionData) {
                setPendingExport({
                  label: 'فایل PDF جلسه',
                  run: (mode) =>
                    exportSessionReportPdf(
                      courseDisplayName,
                      selectedSession,
                      selectedSessionData.rowsForCsv,
                      mode,
                    ),
                });
              }
            }}
          />
        </div>

        {sessions.length === 0 ? (
          <p className="text-[13px] text-slate-500 py-2">
            هنوز جلسه‌ای برای این کلاس ثبت نشده است.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13.5px] font-medium text-[#0F172A]">
                جلسه کلاس {courseDisplayName}:
              </span>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[14px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F766E] cursor-pointer"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    جلسه {toPersianDigits(s.sessionNumber)}
                    {s.sessionType === 'CANCELLED'
                      ? ' [تعطیل]'
                      : s.sessionType === 'MAKEUP'
                        ? ' [جبرانی]'
                        : ''}{' '}
                    ({toPersianDigits(persianDate(s.dateMillis))})
                  </option>
                ))}
              </select>
            </div>

            {selectedSession?.note?.trim() && (
              <div className="rounded-[14px] bg-[#F4F9F7] border border-[#D4EFE4] px-3 py-2 flex items-start gap-2 text-[12.5px] text-slate-700 leading-relaxed">
                <StickyNote className="w-4 h-4 text-[#0F6A52] shrink-0 mt-0.5" />
                <span className="whitespace-pre-wrap break-words">{selectedSession.note}</span>
              </div>
            )}

            {selectedSession?.sessionType === 'CANCELLED' ? (
              <div className="rounded-[16px] bg-[#FEF3C7] border border-[#FDE68A] p-3.5 flex items-center gap-2.5 text-[#92400E]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span className="text-[13.5px] font-semibold">
                  این جلسه تعطیل/کنسل ثبت شده و در درصد حضور محاسبه نمی‌شود.
                </span>
              </div>
            ) : (
              selectedSessionData &&
              (selectedSessionData.absentees.length === 0 ? (
                <div className="rounded-[16px] bg-[#DCF5EC] p-3.5 flex items-center gap-2.5 text-[#0F6A52]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-[13.5px] font-semibold">
                    غایبین جلسه انتخاب‌شده: غایبی ثبت نشده
                  </span>
                </div>
              ) : (
                <div className="rounded-[16px] bg-[#FFF1F2] border border-[#FECDD3] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[#BE123C] font-bold text-[13.5px]">
                    <span>
                      غایبین جلسه ({toPersianDigits(selectedSessionData.absentees.length)} نفر):
                    </span>
                    <span className="text-[12px] font-medium text-slate-600">
                      حاضر: {toPersianDigits(selectedSessionData.presentCount)} · تأخیر:{' '}
                      {toPersianDigits(selectedSessionData.lateCount)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {selectedSessionData.absentees.map(({ record, student }) => (
                      <div
                        key={student.id}
                        className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                            {student.fullName} ({toPersianDigits(student.studentNumber)})
                          </p>
                          {record.note && (
                            <p className="text-[11.5px] text-slate-500 truncate">{record.note}</p>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[11.5px] font-semibold shrink-0">
                          {record.absenceType === 'EXCUSED' ? 'موجه' : 'غیرموجه'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </section>

      {/* Card 5: گزارش زمانی و تکمیلی */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#0F172A] leading-snug">
                گزارش زمانی و تکمیلی
              </h3>
              <p className="text-[12px] text-slate-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={sessions.length === 0}
            busy={exporting}
            onExcel={() =>
              setPendingExport({
                label: 'فایل اکسل گزارش زمانی',
                run: (mode) =>
                  exportTimelineReportXlsx(
                    courseDisplayName,
                    monthlyCounts,
                    sessionsWithMostAbsences,
                    mode,
                  ),
              })
            }
            onPdf={() =>
              setPendingExport({
                label: 'فایل PDF گزارش زمانی',
                run: (mode) =>
                  exportTimelineReportPdf(
                    courseDisplayName,
                    monthlyCounts,
                    sessionsWithMostAbsences,
                    mode,
                  ),
              })
            }
          />
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-[14px] font-bold text-[#1D2228]">
            تعداد جلسات برگزار شده در ماه:
          </h4>
          {monthlyCounts.length === 0 ? (
            <p className="text-[13px] text-gray-500">جلسه‌ای ثبت نشده است.</p>
          ) : (
            monthlyCounts.map((m) => (
              <div
                key={m.monthKey}
                className="rounded-[14px] bg-[#F5F6F8] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-[13.5px] text-[#1D2228]">
                  دوره زمانی: {toPersianDigits(m.monthKey)}
                </span>
                <span className="px-3 py-1 rounded-full bg-[#DCF5EC] text-[#0F6A52] text-[12.5px] font-bold">
                  {toPersianDigits(m.count)} جلسه
                </span>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-[14px] font-bold text-[#0F172A]">جلسات با بیشترین غیبت:</h4>
          {sessionsWithMostAbsences.length === 0 ? (
            <p className="text-[13px] text-slate-500">جلسه‌ای ثبت نشده است.</p>
          ) : (
            sessionsWithMostAbsences.map(({ session, absentStudents }) => {
              const isCancel = session.sessionType === 'CANCELLED';
              const isMake = session.sessionType === 'MAKEUP';
              return (
                <div
                  key={session.id}
                  className="rounded-[14px] bg-[#F4F9F7] border border-slate-100 p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-[#0F172A] flex items-center gap-1.5 flex-wrap">
                      <span>
                        جلسه {toPersianDigits(session.sessionNumber)} · {courseDisplayName} (
                        {toPersianDigits(persianDate(session.dateMillis))})
                      </span>
                      {isMake && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E0E7FF] text-[#3730A3] text-[10.5px] font-bold">
                          جبرانی
                        </span>
                      )}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-[12px] font-bold shrink-0 ${
                        isCancel
                          ? 'bg-slate-200 text-slate-700'
                          : absentStudents.length > 0
                            ? 'bg-[#FFE4E6] text-[#BE123C]'
                            : 'bg-[#DCF5EC] text-[#0F6A52]'
                      }`}
                    >
                      {isCancel ? 'تعطیل' : `${toPersianDigits(absentStudents.length)} غایب`}
                    </span>
                  </div>

                  {!isCancel && absentStudents.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                    {absentStudents.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl bg-white px-3 py-2 flex items-center gap-2 text-[13px] text-[#1D2228]"
                      >
                        <User className="w-3.5 h-3.5 text-gray-600 shrink-0" />
                        <span>
                          {s.fullName} ({toPersianDigits(s.studentNumber)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              );
            })
          )}
        </div>
      </section>
        </>
      )}

      <ModalDialog
        open={pendingExport !== null}
        onClose={() => setPendingExport(null)}
        title="ذخیره یا اشتراک‌گذاری گزارش"
        actions={
          <button
            type="button"
            onClick={() => setPendingExport(null)}
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            انصراف
          </button>
        }
      >
        <div className="flex flex-col gap-2.5">
          <p className="text-[13px] text-slate-600 leading-relaxed mb-1">
            روش دریافت <span className="font-bold text-[#0F172A]">{pendingExport?.label}</span> را
            انتخاب کنید:
          </p>

          <button
            type="button"
            onClick={() => void runExport('picker')}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-right transition cursor-pointer shadow-sm"
          >
            <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </span>
            <span className="flex flex-col min-w-0">
              <span className="text-[14px] font-extrabold">انتخاب محل ذخیره در حافظه گوشی</span>
              <span className="text-[11.5px] text-white/85">
                انتخاب پوشه دلخواه روی دستگاه برای ذخیره فایل
              </span>
            </span>
          </button>

          {Capacitor.isNativePlatform() && (
            <button
              type="button"
              onClick={() => void runExport('documents')}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] text-right transition cursor-pointer"
            >
              <span className="w-10 h-10 rounded-xl bg-white/75 flex items-center justify-center shrink-0">
                <FolderDown className="w-5 h-5" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="text-[14px] font-extrabold">ذخیره مستقیم در Documents/Hozorban</span>
                <span className="text-[11.5px] text-[#0F6A52]/80">
                  ذخیره سریع در پوشه اختصاصی برنامه در اسناد
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void runExport('share')}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-[#0F172A] text-right transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-slate-100 text-[#0F6A52] flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="flex flex-col min-w-0">
              <span className="text-[14px] font-extrabold">اشتراک‌گذاری فایل</span>
              <span className="text-[11.5px] text-slate-500">
                ارسال از طریق پیام‌رسان‌ها، ایمیل یا برنامه‌های دیگر
              </span>
            </span>
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
