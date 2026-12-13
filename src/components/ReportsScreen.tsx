import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  AttendanceRecord,
  ClassSession,
  Course,
  Student,
  StudentReport,
} from '../types';
import {
  exportCourseSummaryPdf,
  exportCourseSummaryXlsx,
  exportSessionReportPdf,
  exportSessionReportXlsx,
  exportTimelineReportPdf,
  exportTimelineReportXlsx,
} from '../utils/reportExport';
import { formatCourseWithSchedule, persianDate, toPersianDigits } from '../utils/persian';
import { CircularProgress, EmptyState } from './CommonUI';

interface ReportsScreenProps {
  courses: Course[];
  selectedCourse: Course | null;
  onSelectCourse: (courseId: number) => void;
  students: Student[];
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
  reports: StudentReport[];
  onNotify?: (msg: string) => void;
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
      className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EAF7F0] hover:bg-[#d7f0e2] text-[#1E7E52] text-[12px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
    >
      <FileSpreadsheet className="w-3.5 h-3.5" />
      <span>اکسل</span>
    </button>
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onPdf}
      className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FDE8EC] hover:bg-[#fad3db] text-[#C23B58] text-[12px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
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
}) => {
  const [minAllowedPercent, setMinAllowedPercent] = useState<number>(70);
  const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [refreshBanner, setRefreshBanner] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);

  const runExport = async (task: () => Promise<'saved' | 'cancelled'>, label: string) => {
    if (exporting) return;
    setExporting(true);
    try {
      const status = await task();
      if (status === 'saved') {
        onNotify?.(`${label} با موفقیت آماده و ذخیره شد.`);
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

  const courseSessionIds = useMemo(() => new Set(sessions.map((s) => s.id)), [sessions]);
  const courseAttendance = useMemo(
    () => attendance.filter((a) => courseSessionIds.has(a.sessionId)),
    [attendance, courseSessionIds],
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

    // Students with >= 4 absences (بیش از ۳ جلسه غیبت)
    const fourPlusAbsent = reports.filter((r) => r.absentCount >= 4);
    // Students in borderline (>= 3 absences OR below threshold)
    const borderlineCount = studentRates.filter(
      (s) => s.report.absentCount >= 3 || (s.total > 0 && s.rate < minAllowedPercent),
    ).length;
    const belowThreshold = studentRates.filter((s) => s.total > 0 && s.rate < minAllowedPercent);

    return {
      totalRecords,
      presentOrLate,
      totalAbsences,
      overallRate,
      avgStudentRate,
      highest,
      lowest,
      fourPlusAbsent,
      borderlineCount,
      belowThreshold,
    };
  }, [courseAttendance, studentRates, reports, minAllowedPercent]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId],
  );

  const selectedSessionData = useMemo(() => {
    if (!selectedSession) return null;
    const records = courseAttendance.filter((a) => a.sessionId === selectedSession.id);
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
      };
    });
    return { absentees, presentCount, lateCount, rowsForCsv };
  }, [selectedSession, courseAttendance, studentById, students]);

  // Chronological & Supplementary Report
  const monthlyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      const ym = persianDate(s.dateMillis).slice(0, 7); // YYYY/MM
      map.set(ym, (map.get(ym) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([monthKey, count]) => ({ monthKey, count }));
  }, [sessions]);

  const sessionsWithMostAbsences = useMemo(() => {
    return sessions
      .map((session) => {
        const recs = courseAttendance.filter(
          (a) => a.sessionId === session.id && a.status === 'ABSENT',
        );
        const absentStudents = recs
          .map((r) => studentById.get(r.studentId))
          .filter((s): s is Student => Boolean(s));
        return { session, absentStudents };
      })
      .sort((a, b) => {
        if (b.absentStudents.length !== a.absentStudents.length) {
          return b.absentStudents.length - a.absentStudents.length;
        }
        return b.session.dateMillis - a.session.dateMillis;
      });
  }, [sessions, courseAttendance, studentById]);

  const statusBadge = useMemo(() => {
    if (metrics.totalRecords === 0) {
      return { label: 'بدون داده', bg: '#EFEFF3', color: '#6B7280' };
    }
    if (metrics.overallRate >= 75) {
      return { label: 'وضعیت عالی', bg: '#DCF3E7', color: '#1E7E52' };
    }
    if (metrics.overallRate >= 50) {
      return { label: 'وضعیت متوسط', bg: '#FDF0DD', color: '#B8741E' };
    }
    return { label: 'نیاز به توجه', bg: '#FDE8EC', color: '#C23B58' };
  }, [metrics.overallRate, metrics.totalRecords]);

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
    <div key={refreshTick} className="flex flex-col p-4 pb-24 gap-3.5">
      {/* Card 1: انتخاب کلاس فعال */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#E8EEFF] text-[#3955B2] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-[12px] text-gray-500">کلاس و ساعت برگزاری</span>
            <h2 className="text-[17px] font-bold text-[#1D2228]">انتخاب کلاس فعال</h2>
          </div>
        </div>

        <select
          value={selectedCourse?.id ?? 0}
          onChange={(e) => onSelectCourse(Number(e.target.value))}
          className="w-full rounded-[14px] border border-gray-300 bg-white px-3.5 py-2.5 text-[15px] font-semibold text-[#1D2228] focus:outline-none focus:border-[#3955B2] cursor-pointer"
        >
          <option value={0}>انتخاب کلاس مورد نظر...</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCourseWithSchedule(c)}
            </option>
          ))}
        </select>

        {selectedCourse && (
          <button
            type="button"
            onClick={() => {
              setRefreshTick((t) => t + 1);
              setRefreshBanner('گزارش با آخرین داده‌های ثبت‌شده به‌روزرسانی شد.');
              setTimeout(() => setRefreshBanner(''), 2500);
            }}
            className="no-print w-full h-[46px] rounded-[14px] bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] font-semibold text-[14px] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>به‌روزرسانی و واکشی گزارش</span>
          </button>
        )}

        {refreshBanner && (
          <p className="text-[12px] text-[#1E7E52] text-center font-medium">{refreshBanner}</p>
        )}
      </section>

      {!selectedCourse ? (
        <section className="flex-1 min-h-[280px] rounded-[24px] bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col items-center justify-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#EEF2FF] text-[#3955B2] flex items-center justify-center">
            <BarChart2 className="w-8 h-8" />
          </div>
          <p className="text-[16px] font-semibold text-[#1D2228] leading-relaxed max-w-[300px]">
            لطفاً برای مشاهده گزارش، کلاس مورد نظر را انتخاب نمایید.
          </p>
        </section>
      ) : (
        <>

      {/* Card 2: شاخص کلی انضباط و حضور */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#DCF3E7] text-[#1E7E52] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#1D2228] leading-snug">
                شاخص کلی انضباط و حضور
              </h3>
              <p className="text-[12px] text-gray-500 leading-relaxed">
                کلاس: {courseDisplayName}
              </p>
            </div>
          </div>
          <span
            className="px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0"
            style={{ backgroundColor: statusBadge.bg, color: statusBadge.color }}
          >
            {statusBadge.label}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex flex-col gap-1">
            <span className="text-[21px] font-bold text-[#1D2228]">
              {formatPercent(metrics.overallRate)}٪ حاضر
            </span>
            <span className="text-[13px] text-gray-500">
              {metrics.totalAbsences === 0
                ? 'بدون غیبت ثبت‌شده در کلاس'
                : `${toPersianDigits(metrics.totalAbsences)} غیبت ثبت‌شده در کلاس`}
            </span>
          </div>
          <CircularProgress
            percent={Math.round(metrics.overallRate)}
            size={84}
            strokeWidth={7}
            color="#2FA06A"
            trackColor="#E5E7EB"
            labelSizeClass="text-[16px]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[16px] bg-[#F5F6F8] p-3 flex flex-col gap-1">
            <span className="text-[12px] text-gray-500">دانشجویان در مرز غیبت</span>
            <span className="text-[16px] font-bold text-[#1D2228]">
              {toPersianDigits(metrics.borderlineCount)} دانشجو
            </span>
          </div>
          <div className="rounded-[16px] bg-[#F5F6F8] p-3 flex flex-col gap-1">
            <span className="text-[12px] text-gray-500">تعداد جلسات دایر</span>
            <span className="text-[16px] font-bold text-[#1E7E52]">
              {toPersianDigits(sessions.length)} جلسه
            </span>
          </div>
        </div>
      </section>

      {/* Card 3: گزارش وضعیت کل کلاس */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#E8EEFF] text-[#3955B2] flex items-center justify-center shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#1D2228] leading-snug">
                گزارش وضعیت کل کلاس
              </h3>
              <p className="text-[12px] text-gray-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={reports.length === 0}
            busy={exporting}
            onExcel={() =>
              void runExport(
                () =>
                  exportCourseSummaryXlsx(courseDisplayName, reports, sessions, courseAttendance),
                'فایل اکسل گزارش کل کلاس',
              )
            }
            onPdf={() =>
              void runExport(
                () =>
                  exportCourseSummaryPdf(courseDisplayName, reports, sessions, courseAttendance),
                'فایل PDF گزارش کل کلاس',
              )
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

          <div className="rounded-[14px] bg-[#F5F6F8] px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-[13.5px] text-gray-600">
              میانگین درصد حضور دانشجویان (همه جلسات)
            </span>
            <span className="text-[14.5px] font-bold text-[#1D2228]">
              {formatPercent(metrics.avgStudentRate)}٪
            </span>
          </div>

          <div className="rounded-[14px] bg-[#F5F6F8] px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-[13.5px] text-gray-600">نسبت حضورها به کل رکوردها</span>
            <div className="flex flex-col items-end">
              <span className="text-[14.5px] font-bold text-[#1D2228]">
                {formatPercent(metrics.overallRate)}٪
              </span>
              <span className="text-[11px] font-semibold text-[#1E7E52]">موفق</span>
            </div>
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

        {/* Red Alert: 4 or more absences (بیش از ۳ جلسه غیبت) */}
        <div className="rounded-[16px] bg-[#FDE8EC] border border-[#E5738A]/70 p-3.5 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[#C23B58] font-bold text-[13.5px]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>دانشجویان با بیش از ۳ جلسه غیبت (۴ جلسه و بیشتر):</span>
          </div>

          {metrics.fourPlusAbsent.length === 0 ? (
            <p className="text-[12.5px] text-[#9B2C44]/80">
              در حال حاضر هیچ دانشجویی ۴ جلسه یا بیشتر غیبت نداشته است.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {metrics.fourPlusAbsent.map((r) => (
                <div
                  key={r.studentId}
                  className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 border border-[#F5B8C4]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-4 h-4 text-[#C23B58] shrink-0" />
                    <span className="font-semibold text-[13.5px] text-[#C23B58] truncate">
                      {r.fullName} ({toPersianDigits(r.studentNumber)})
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C23B58] text-white text-[12px] font-bold shrink-0">
                    {toPersianDigits(r.absentCount)} غیبت
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Critical attendance threshold input + alert */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C23B58] shrink-0" />
            <span className="text-[13.5px] font-medium text-[#1D2228]">
              حداقل درصد حضور مجاز (آستانه بحرانی)
            </span>
          </div>
          <input
            type="number"
            min={0}
            max={100}
            value={minAllowedPercent}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value || '0', 10);
              setMinAllowedPercent(Math.max(0, Math.min(100, Number.isNaN(v) ? 0 : v)));
            }}
            className="w-20 rounded-xl border border-gray-300 px-3 py-1.5 text-center font-bold text-[15px] focus:outline-none focus:border-[#C23B58]"
          />
        </div>

        {metrics.belowThreshold.length > 0 && (
          <div className="rounded-[16px] bg-[#FDE8EC]/80 border border-[#E5738A]/50 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-[#C23B58] font-bold text-[13px]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>دانشجویان با حضور کمتر از {toPersianDigits(minAllowedPercent)}٪:</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {metrics.belowThreshold.map(({ report, rate }) => (
                <div
                  key={report.studentId}
                  className="rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="w-4 h-4 text-[#C23B58] shrink-0" />
                    <span className="font-semibold text-[13.5px] text-[#1D2228] truncate">
                      {report.fullName} ({toPersianDigits(report.studentNumber)})
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FDE8EC] text-[#C23B58] text-[12px] font-bold shrink-0">
                    {formatPercent(rate)}٪
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Card 4: گزارش جلسات خاص */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#E8EEFF] text-[#3955B2] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#1D2228] leading-snug">
                گزارش جلسات خاص
              </h3>
              <p className="text-[12px] text-gray-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={!selectedSession || !selectedSessionData}
            busy={exporting}
            onExcel={() => {
              if (selectedSession && selectedSessionData) {
                void runExport(
                  () =>
                    exportSessionReportXlsx(
                      courseDisplayName,
                      selectedSession,
                      selectedSessionData.rowsForCsv,
                    ),
                  'فایل اکسل جلسه',
                );
              }
            }}
            onPdf={() => {
              if (selectedSession && selectedSessionData) {
                void runExport(
                  () =>
                    exportSessionReportPdf(
                      courseDisplayName,
                      selectedSession,
                      selectedSessionData.rowsForCsv,
                    ),
                  'فایل PDF جلسه',
                );
              }
            }}
          />
        </div>

        {sessions.length === 0 ? (
          <p className="text-[13px] text-gray-500 py-2">
            هنوز جلسه‌ای برای این کلاس ثبت نشده است.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13.5px] font-medium text-[#1D2228]">
                جلسه کلاس {courseDisplayName}:
              </span>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-[14px] font-semibold text-[#1D2228] focus:outline-none focus:border-[#3955B2] cursor-pointer"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    جلسه {toPersianDigits(s.sessionNumber)} ({toPersianDigits(persianDate(s.dateMillis))})
                  </option>
                ))}
              </select>
            </div>

            {selectedSessionData &&
              (selectedSessionData.absentees.length === 0 ? (
                <div className="rounded-[16px] bg-[#DCF3E7] p-3.5 flex items-center gap-2.5 text-[#1E7E52]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-[13.5px] font-semibold">
                    غایبین جلسه انتخاب‌شده: غایبی ثبت نشده
                  </span>
                </div>
              ) : (
                <div className="rounded-[16px] bg-[#FDE8EC] border border-[#E5738A]/50 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[#C23B58] font-bold text-[13.5px]">
                    <span>
                      غایبین جلسه ({toPersianDigits(selectedSessionData.absentees.length)} نفر):
                    </span>
                    <span className="text-[12px] font-medium text-gray-600">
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
                          <p className="text-[13.5px] font-semibold text-[#1D2228] truncate">
                            {student.fullName} ({toPersianDigits(student.studentNumber)})
                          </p>
                          {record.note && (
                            <p className="text-[11.5px] text-gray-500 truncate">{record.note}</p>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FDE8EC] text-[#C23B58] text-[11.5px] font-semibold shrink-0">
                          {record.absenceType === 'EXCUSED' ? 'موجه' : 'غیرموجه'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </>
        )}
      </section>

      {/* Card 5: گزارش زمانی و تکمیلی */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#E8EEFF] text-[#3955B2] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-[#1D2228] leading-snug">
                گزارش زمانی و تکمیلی
              </h3>
              <p className="text-[12px] text-gray-500 leading-relaxed">{courseDisplayName}</p>
            </div>
          </div>
          <ExportButtons
            disabled={sessions.length === 0}
            busy={exporting}
            onExcel={() =>
              void runExport(
                () =>
                  exportTimelineReportXlsx(
                    courseDisplayName,
                    monthlyCounts,
                    sessionsWithMostAbsences,
                  ),
                'فایل اکسل گزارش زمانی',
              )
            }
            onPdf={() =>
              void runExport(
                () =>
                  exportTimelineReportPdf(
                    courseDisplayName,
                    monthlyCounts,
                    sessionsWithMostAbsences,
                  ),
                'فایل PDF گزارش زمانی',
              )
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
                <span className="px-3 py-1 rounded-full bg-[#DCE4FF] text-[#1D2B4F] text-[12.5px] font-semibold">
                  {toPersianDigits(m.count)} جلسه
                </span>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h4 className="text-[14px] font-bold text-[#1D2228]">جلسات با بیشترین غیبت:</h4>
          {sessionsWithMostAbsences.length === 0 ? (
            <p className="text-[13px] text-gray-500">جلسه‌ای ثبت نشده است.</p>
          ) : (
            sessionsWithMostAbsences.map(({ session, absentStudents }) => (
              <div
                key={session.id}
                className="rounded-[14px] bg-[#F5F6F8] p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[#1D2228]">
                    جلسه {toPersianDigits(session.sessionNumber)} · {courseDisplayName} (
                    {toPersianDigits(persianDate(session.dateMillis))})
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-[12px] font-semibold ${
                      absentStudents.length > 0
                        ? 'bg-[#FDE8EC] text-[#C23B58]'
                        : 'bg-[#DCF3E7] text-[#1E7E52]'
                    }`}
                  >
                    {toPersianDigits(absentStudents.length)} غایب
                  </span>
                </div>

                {absentStudents.length > 0 && (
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
            ))
          )}
        </div>
      </section>
        </>
      )}
    </div>
  );
};
