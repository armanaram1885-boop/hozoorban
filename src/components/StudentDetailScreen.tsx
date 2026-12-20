import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  Clock,
  GraduationCap,
  Phone,
  Share2,
  StickyNote,
  User,
  X,
} from 'lucide-react';
import { AttendanceRecord, ClassSession, Course, Student, StudentReport } from '../types';
import { formatCourseWithSchedule, persianDate, toPersianDigits } from '../utils/persian';
import { shareStudentStatus } from '../utils/shareStudent';
import { CircularProgress, EmptyState } from './CommonUI';

interface StudentDetailScreenProps {
  student: Student;
  enrolledCourses: Course[];
  selectedCourseId: number;
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
  onNotify?: (msg: string) => void;
}

export const StudentDetailScreen: React.FC<StudentDetailScreenProps> = ({
  student,
  enrolledCourses,
  selectedCourseId,
  sessions,
  attendance,
  onNotify,
}) => {
  const courseById = useMemo(() => {
    const map = new Map<number, Course>();
    enrolledCourses.forEach((c) => map.set(c.id, c));
    return map;
  }, [enrolledCourses]);

  const scopedCourseIds = useMemo(() => {
    if (selectedCourseId > 0) return new Set([selectedCourseId]);
    return new Set(enrolledCourses.map((c) => c.id));
  }, [selectedCourseId, enrolledCourses]);

  const attendanceBySessionId = useMemo(() => {
    const map = new Map<number, AttendanceRecord>();
    for (const rec of attendance) {
      if (rec.studentId === student.id) {
        map.set(rec.sessionId, rec);
      }
    }
    return map;
  }, [attendance, student.id]);

  const historyRows = useMemo(() => {
    return sessions
      .filter((s) => scopedCourseIds.has(s.courseId))
      .sort((a, b) => b.dateMillis - a.dateMillis || b.sessionNumber - a.sessionNumber)
      .map((session) => ({
        session,
        course: courseById.get(session.courseId) ?? null,
        record: attendanceBySessionId.get(session.id) ?? null,
      }));
  }, [sessions, scopedCourseIds, courseById, attendanceBySessionId]);

  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    let unexcused = 0;
    let late = 0;
    let unrecorded = 0;
    let totalScore = 0;

    for (const row of historyRows) {
      if (row.session.sessionType === 'CANCELLED') continue;
      if (!row.record) {
        unrecorded++;
        continue;
      }
      if (typeof row.record.score === 'number' && Number.isFinite(row.record.score)) {
        totalScore += row.record.score;
      }
      if (row.record.status === 'PRESENT') {
        present++;
      } else if (row.record.status === 'LATE') {
        late++;
      } else if (row.record.status === 'ABSENT') {
        absent++;
        if (row.record.absenceType === 'EXCUSED') excused++;
        else unexcused++;
      }
    }

    const recordedTotal = present + absent + late;
    const rate =
      recordedTotal === 0 ? 100 : Math.round(((present + late) * 100) / recordedTotal);

    return { present, absent, excused, unexcused, late, unrecorded, recordedTotal, rate, totalScore };
  }, [historyRows]);

  const selectedCourseObj = selectedCourseId > 0 ? courseById.get(selectedCourseId) ?? null : null;
  const maxAbsences =
    selectedCourseObj && typeof selectedCourseObj.maxAbsences === 'number'
      ? selectedCourseObj.maxAbsences
      : selectedCourseObj
        ? 3
        : 0;

  // Check per-course limit even when viewing all classes so cross-course sums never false-flag
  const courseLimitAlerts = useMemo(() => {
    const banned: { title: string; unexcused: number; limit: number }[] = [];
    const borderline: { title: string; unexcused: number; limit: number }[] = [];
    const unexcusedByCourse = new Map<number, number>();
    for (const row of historyRows) {
      if (row.session.sessionType === 'CANCELLED') continue;
      if (row.record?.status === 'ABSENT' && row.record.absenceType !== 'EXCUSED') {
        unexcusedByCourse.set(
          row.session.courseId,
          (unexcusedByCourse.get(row.session.courseId) ?? 0) + 1,
        );
      }
    }
    const targetCourses = selectedCourseObj ? [selectedCourseObj] : enrolledCourses;
    for (const c of targetCourses) {
      const limit = typeof c.maxAbsences === 'number' ? c.maxAbsences : 3;
      if (limit <= 0) continue;
      const count = unexcusedByCourse.get(c.id) ?? 0;
      if (count > limit) {
        banned.push({ title: c.title, unexcused: count, limit });
      } else if (count === limit) {
        borderline.push({ title: c.title, unexcused: count, limit });
      }
    }
    return { banned, borderline };
  }, [historyRows, selectedCourseObj, enrolledCourses]);

  const isBanned = courseLimitAlerts.banned.length > 0;
  const atLimit = !isBanned && courseLimitAlerts.borderline.length > 0;

  const selectedCourseTitle = selectedCourseObj ? selectedCourseObj.title : 'همه‌ی کلاس‌ها';

  const handleShare = async () => {
    const rep: StudentReport = {
      studentId: student.id,
      fullName: student.fullName,
      studentNumber: student.studentNumber,
      presentCount: stats.present,
      absentCount: stats.absent,
      excusedCount: stats.excused,
      unexcusedCount: stats.unexcused,
      lateCount: stats.late,
      totalScore: stats.totalScore,
    };
    try {
      const res = await shareStudentStatus({
        student,
        report: rep,
        courseTitle: selectedCourseObj ? formatCourseWithSchedule(selectedCourseObj) : undefined,
        maxAbsences: maxAbsences || undefined,
      });
      if (res === 'copied') {
        onNotify?.('گزارش وضعیت دانشجو کپی شد و آماده ارسال است.');
      }
    } catch {
      onNotify?.('اشتراک‌گذاری گزارش ناموفق بود.');
    }
  };

  return (
    <div className="flex flex-col flex-1 px-4 pt-2 pb-24 gap-3.5">
      {/* Student Identity & Attendance Rate Card */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-full bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17.5px] font-extrabold text-[#0F172A] leading-snug">
                {student.fullName}
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 tabular-nums">
                کد دانشجو: {toPersianDigits(student.studentNumber)}
              </p>
              {student.phone && (
                <p className="text-[12.5px] text-slate-500 flex items-center gap-1 mt-0.5 tabular-nums">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>{toPersianDigits(student.phone)}</span>
                </p>
              )}
            </div>
          </div>

          <CircularProgress
            percent={stats.rate}
            size={78}
            strokeWidth={7}
            color={isBanned ? '#E11D48' : atLimit ? '#D97706' : '#059669'}
            trackColor="#E2E8F0"
            labelColor="#0F172A"
            labelSizeClass="text-[15px]"
          />
        </div>

        {(isBanned || atLimit) && (
          <div
            className={`rounded-xl px-3 py-2 flex items-center gap-2 text-[12.5px] font-bold ${
              isBanned
                ? 'bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3]'
                : 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isBanned
                ? selectedCourseObj
                  ? `محروم از امتحان: بیش از ${toPersianDigits(maxAbsences)} جلسه غیبت غیرموجه (${toPersianDigits(stats.unexcused)} جلسه) ثبت شده است.`
                  : `محروم از امتحان در ${courseLimitAlerts.banned.map((b) => `«${b.title}» (${toPersianDigits(b.unexcused)} غیبت)`).join('، ')}.`
                : selectedCourseObj
                  ? `در آستانه محرومیت: ${toPersianDigits(maxAbsences)} جلسه غیبت غیرموجه ثبت شده و با غیبت بعدی از امتحان منع می‌شود.`
                  : `در آستانه محرومیت در ${courseLimitAlerts.borderline.map((b) => `«${b.title}» (${toPersianDigits(b.unexcused)} غیبت)`).join('، ')}.`}
            </span>
          </div>
        )}

        {student.note?.trim() && (
          <div className="rounded-xl bg-[#F4F9F7] border border-[#D4EFE4] px-3 py-2 flex items-start gap-2 text-[12.5px] text-slate-700 leading-relaxed">
            <StickyNote className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <span className="whitespace-pre-wrap break-words">{student.note}</span>
          </div>
        )}

        {/* Enrolled classes tags */}
        {enrolledCourses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <GraduationCap className="w-4 h-4 text-[#0F6A52] shrink-0" />
            {enrolledCourses.map((c) => (
              <span
                key={c.id}
                className="px-2.5 py-1 rounded-full bg-[#DCF5EC] text-[#0F6A52] text-[11.5px] font-semibold"
              >
                {formatCourseWithSchedule(c)}
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleShare()}
          className="w-full h-[42px] rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(15,118,110,0.22)] cursor-pointer transition"
        >
          <Share2 className="w-4 h-4" />
          <span>اشتراک‌گذاری گزارش وضعیت دانشجو</span>
        </button>
      </section>

      {/* Summary Stats Table Card */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_3px_14px_rgba(15,23,42,0.05)] border border-slate-100 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15.5px] font-extrabold text-[#0F172A]">خلاصه وضعیت دانشجو</h3>
          <span className="text-[12px] text-slate-500 font-medium">{selectedCourseTitle}</span>
        </div>

        <div className="overflow-hidden rounded-[16px] border border-slate-200">
          <table className="w-full text-center border-collapse">
            <thead>
              <tr className="bg-[#F4F9F7] text-[12px] font-bold text-[#0F172A]">
                <th className="py-2.5 px-2 border-b border-l border-slate-200">حضور</th>
                <th className="py-2.5 px-2 border-b border-l border-slate-200">غیبت</th>
                <th className="py-2.5 px-2 border-b border-l border-slate-200">تأخیر</th>
                <th className="py-2.5 px-2 border-b border-slate-200">امتیاز</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white text-[14.5px] font-extrabold tabular-nums">
                <td className="py-3 px-2 border-l border-slate-200 text-[#059669]">
                  {toPersianDigits(stats.present)} جلسه
                </td>
                <td className="py-3 px-2 border-l border-slate-200 text-[#E11D48]">
                  <div>{toPersianDigits(stats.absent)} جلسه</div>
                  {stats.absent > 0 && (
                    <div className="text-[10.5px] font-medium text-slate-500 mt-0.5">
                      موجه: {toPersianDigits(stats.excused)} · غیرموجه:{' '}
                      {toPersianDigits(stats.unexcused)}
                    </div>
                  )}
                </td>
                <td className="py-3 px-2 border-l border-slate-200 text-[#D97706]">
                  {toPersianDigits(stats.late)} جلسه
                </td>
                <td
                  className={`py-3 px-2 ${
                    stats.totalScore > 0
                      ? 'text-[#059669]'
                      : stats.totalScore < 0
                        ? 'text-[#E11D48]'
                        : 'text-slate-500'
                  }`}
                >
                  {stats.totalScore > 0
                    ? `+${toPersianDigits(stats.totalScore)}`
                    : toPersianDigits(stats.totalScore)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Status Chips Row */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCF5EC] text-[#0F6A52] text-[12px] font-bold">
            <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
            <span>حاضر ({toPersianDigits(stats.present)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[12px] font-bold">
            <X className="w-3.5 h-3.5" strokeWidth={2.8} />
            <span>غیبت ({toPersianDigits(stats.absent)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-[12px] font-bold">
            <Clock className="w-3.5 h-3.5" strokeWidth={2.6} />
            <span>تأخیر ({toPersianDigits(stats.late)})</span>
          </span>
          {stats.totalScore !== 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F5EE] text-[#0F6A52] text-[12px] font-bold tabular-nums">
              <Award className="w-3.5 h-3.5" />
              <span>
                امتیاز: {stats.totalScore > 0 ? `+${toPersianDigits(stats.totalScore)}` : toPersianDigits(stats.totalScore)}
              </span>
            </span>
          )}
        </div>
      </section>

      {/* Session History List */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Calendar className="w-4.5 h-4.5 text-[#0F6A52]" />
            <h3 className="text-[16px] font-extrabold text-[#0F172A]">سوابق جلسات</h3>
          </div>
          <span className="text-[12.5px] text-slate-500 font-medium tabular-nums">
            {toPersianDigits(historyRows.length)} جلسه ثبت‌شده
          </span>
        </div>

        {historyRows.length === 0 ? (
          <div className="rounded-[22px] bg-white p-6">
            <EmptyState
              title="هنوز جلسه‌ای برای این دانشجو ثبت نشده است"
              subtitle="پس از ثبت حضور و غیاب در کلاس، سوابق جلسات اینجا نمایش داده می‌شوند."
            />
          </div>
        ) : (
          historyRows.map(({ session, course, record }) => {
            const isCancelled = session.sessionType === 'CANCELLED';
            const isMakeup = session.sessionType === 'MAKEUP';
            const badge = isCancelled
              ? { label: 'تعطیل / کنسل', bg: '#F1F5F9', color: '#475569' }
              : !record
                ? { label: 'ثبت‌نشده', bg: '#F1F5F9', color: '#64748B' }
                : record.status === 'PRESENT'
                  ? { label: 'حاضر کامل', bg: '#DCF5EC', color: '#0F6A52' }
                  : record.status === 'LATE'
                    ? { label: 'تأخیر', bg: '#FEF3C7', color: '#B45309' }
                    : record.absenceType === 'EXCUSED'
                      ? { label: 'غایب موجه', bg: '#FFE4E6', color: '#BE123C' }
                      : { label: 'غایب غیرموجه', bg: '#FFE4E6', color: '#BE123C' };

            return (
              <div
                key={session.id}
                className={`rounded-[20px] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center justify-between gap-3 ${
                  isCancelled ? 'opacity-70' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-[15px] font-bold text-[#0F172A] truncate">
                      {course ? formatCourseWithSchedule(course) : 'کلاس'}
                    </p>
                    {isMakeup && (
                      <span className="px-2 py-0.5 rounded-full bg-[#E0E7FF] text-[#3730A3] text-[10.5px] font-bold">
                        جبرانی
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-slate-500 mt-0.5 tabular-nums">
                    {toPersianDigits(persianDate(session.dateMillis))} · جلسه{' '}
                    {toPersianDigits(session.sessionNumber)}
                  </p>
                  {record?.note.trim() && (
                    <p className="text-[12px] text-slate-700 bg-[#F8FAFC] rounded-lg px-2.5 py-1 mt-1.5">
                      توضیح: {record.note}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className="px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {badge.label}
                  </span>
                  {!isCancelled && record?.score ? (
                    <span
                      className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full ${
                        record.score > 0
                          ? 'bg-[#DCF5EC] text-[#0F6A52]'
                          : 'bg-[#FFE4E6] text-[#BE123C]'
                      }`}
                    >
                      امتیاز: {record.score > 0 ? `+${toPersianDigits(record.score)}` : toPersianDigits(record.score)}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};
