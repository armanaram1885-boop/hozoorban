import React, { useMemo } from 'react';
import { Calendar, Check, Clock, GraduationCap, Phone, User, X } from 'lucide-react';
import { AttendanceRecord, ClassSession, Course, Student } from '../types';
import { formatCourseWithSchedule, persianDate, toPersianDigits } from '../utils/persian';
import { CircularProgress, EmptyState } from './CommonUI';

interface StudentDetailScreenProps {
  student: Student;
  enrolledCourses: Course[];
  selectedCourseId: number;
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
}

export const StudentDetailScreen: React.FC<StudentDetailScreenProps> = ({
  student,
  enrolledCourses,
  selectedCourseId,
  sessions,
  attendance,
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

    for (const row of historyRows) {
      if (!row.record) {
        unrecorded++;
        continue;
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

    return { present, absent, excused, unexcused, late, unrecorded, recordedTotal, rate };
  }, [historyRows]);

  const selectedCourseTitle =
    selectedCourseId > 0 ? courseById.get(selectedCourseId)?.title ?? 'کلاس انتخاب‌شده' : 'همه‌ی کلاس‌ها';

  return (
    <div className="flex flex-col flex-1 px-4 pt-2 pb-24 gap-3.5">
      {/* Student Identity & Attendance Rate Card */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-full bg-[#DCE4FF] text-[#1D2B4F] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17.5px] font-bold text-[#1D2228] leading-snug">
                {student.fullName}
              </h2>
              <p className="text-[13px] text-gray-500 mt-0.5">
                کد دانشجو: {toPersianDigits(student.studentNumber)}
              </p>
              {student.phone && (
                <p className="text-[12.5px] text-gray-500 flex items-center gap-1 mt-0.5">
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
            color={stats.rate >= 75 ? '#1E7E52' : stats.rate >= 50 ? '#B8741E' : '#C23B58'}
            trackColor="#E5E7EB"
            labelSizeClass="text-[15px]"
          />
        </div>

        {/* Enrolled classes tags */}
        {enrolledCourses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-100">
            <GraduationCap className="w-4 h-4 text-[#3955B2] shrink-0" />
            {enrolledCourses.map((c) => (
              <span
                key={c.id}
                className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#23408E] text-[11.5px] font-semibold"
              >
                {formatCourseWithSchedule(c)}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Summary Stats Table Card */}
      <section className="rounded-[24px] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15.5px] font-bold text-[#1D2228]">خلاصه وضعیت دانشجو</h3>
          <span className="text-[12px] text-gray-500 font-medium">{selectedCourseTitle}</span>
        </div>

        <div className="overflow-hidden rounded-[16px] border border-gray-200">
          <table className="w-full text-center border-collapse">
            <thead>
              <tr className="bg-[#F4F6FA] text-[12px] font-bold text-[#334155]">
                <th className="py-2.5 px-2 border-b border-l border-gray-200">حضور</th>
                <th className="py-2.5 px-2 border-b border-l border-gray-200">غیبت</th>
                <th className="py-2.5 px-2 border-b border-l border-gray-200">تأخیر</th>
                <th className="py-2.5 px-2 border-b border-gray-200">نرخ حضور</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white text-[15px] font-extrabold">
                <td className="py-3 px-2 border-l border-gray-200 text-[#1E7E52]">
                  {toPersianDigits(stats.present)} جلسه
                </td>
                <td className="py-3 px-2 border-l border-gray-200 text-[#C23B58]">
                  <div>{toPersianDigits(stats.absent)} جلسه</div>
                  {stats.absent > 0 && (
                    <div className="text-[10.5px] font-medium text-gray-500 mt-0.5">
                      موجه: {toPersianDigits(stats.excused)} · غیرموجه:{' '}
                      {toPersianDigits(stats.unexcused)}
                    </div>
                  )}
                </td>
                <td className="py-3 px-2 border-l border-gray-200 text-[#B8741E]">
                  {toPersianDigits(stats.late)} جلسه
                </td>
                <td className="py-3 px-2 text-[#1D2B4F]">{toPersianDigits(stats.rate)}٪</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Status Chips Row */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDF8F2] border border-[#B6E2CA] text-[#1E7E52] text-[12.5px] font-semibold">
            <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
            <span>حاضر ({toPersianDigits(stats.present)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF1F4] border border-[#F2C2CE] text-[#C23B58] text-[12.5px] font-semibold">
            <X className="w-3.5 h-3.5" strokeWidth={2.8} />
            <span>غیبت ({toPersianDigits(stats.absent)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF7EC] border border-[#F0D3A5] text-[#B8741E] text-[12.5px] font-semibold">
            <Clock className="w-3.5 h-3.5" strokeWidth={2.6} />
            <span>تأخیر ({toPersianDigits(stats.late)})</span>
          </span>
        </div>
      </section>

      {/* Session History List */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Calendar className="w-4.5 h-4.5 text-[#3955B2]" />
            <h3 className="text-[16px] font-bold text-[#1D2228]">سوابق جلسات</h3>
          </div>
          <span className="text-[12.5px] text-gray-500 font-medium">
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
            const badge = !record
              ? { label: 'ثبت‌نشده', bg: '#F1F5F9', color: '#64748B' }
              : record.status === 'PRESENT'
                ? { label: 'حاضر کامل', bg: '#DCF3E7', color: '#1E7E52' }
                : record.status === 'LATE'
                  ? { label: 'تأخیر', bg: '#FDF0DD', color: '#B8741E' }
                  : record.absenceType === 'EXCUSED'
                    ? { label: 'غایب موجه', bg: '#FDE8EC', color: '#C23B58' }
                    : { label: 'غایب غیرموجه', bg: '#FDE8EC', color: '#C23B58' };

            return (
              <div
                key={session.id}
                className="rounded-[20px] bg-white px-4 py-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] border border-gray-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-[#1D2228] truncate">
                    {course ? formatCourseWithSchedule(course) : 'کلاس'}
                  </p>
                  <p className="text-[12.5px] text-gray-500 mt-0.5">
                    {toPersianDigits(persianDate(session.dateMillis))} · جلسه{' '}
                    {toPersianDigits(session.sessionNumber)}
                  </p>
                  {record?.note.trim() && (
                    <p className="text-[12px] text-[#334155] bg-[#F5F6F8] rounded-lg px-2.5 py-1 mt-1.5">
                      توضیح: {record.note}
                    </p>
                  )}
                </div>

                <span
                  className="px-3 py-1 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0"
                  style={{ backgroundColor: badge.bg, color: badge.color }}
                >
                  {badge.label}
                </span>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};
