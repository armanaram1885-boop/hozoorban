import React, { useMemo, useState } from 'react';
import {
  Download,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClassSession,
  Course,
  CourseStudentCrossRef,
  GradesState,
  GradeWeights,
  Student,
} from '../types';
import { computeWeightedGrade, getCourseGradebook } from '../data/gradesStore';
import { toPersianDigits } from '../utils/persian';
import { ModalDialog } from './CommonUI';

interface GradesScreenProps {
  courses: Course[];
  students: Student[];
  courseStudents: CourseStudentCrossRef[];
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
  state: GradesState;
  onChange: (next: GradesState) => void;
  onNotify: (msg: string) => void;
}

export const GradesScreen: React.FC<GradesScreenProps> = ({
  courses,
  students,
  courseStudents,
  sessions,
  attendance,
  state,
  onChange,
  onNotify,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<number>(
    courses[0]?.id ?? 0,
  );
  const [showWeights, setShowWeights] = useState(false);

  const activeCourseId =
    courses.some((c) => c.id === selectedCourseId)
      ? selectedCourseId
      : (courses[0]?.id ?? 0);

  const selectedCourse = courses.find((c) => c.id === activeCourseId) ?? null;
  const gradebook = getCourseGradebook(state, activeCourseId);

  const [draftWeights, setDraftWeights] = useState<GradeWeights>(gradebook.weights);

  const enrolledStudents = useMemo(() => {
    const ids = new Set(
      courseStudents
        .filter((cs) => cs.courseId === activeCourseId)
        .map((cs) => cs.studentId),
    );
    return students
      .filter((s) => ids.has(s.id))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
  }, [activeCourseId, courseStudents, students]);

  const activeSessions = useMemo(
    () =>
      sessions.filter(
        (s) => s.courseId === activeCourseId && s.sessionType !== 'CANCELLED',
      ),
    [activeCourseId, sessions],
  );

  const rowsData = useMemo(() => {
    const sessionIds = new Set(activeSessions.map((s) => s.id));
    return enrolledStudents.map((student) => {
      const records = attendance.filter(
        (a) => a.studentId === student.id && sessionIds.has(a.sessionId),
      );
      const presentEquivalent = records.reduce((acc, r) => {
        if (r.status === 'PRESENT') return acc + 1;
        if (r.status === 'LATE') return acc + 0.75;
        if (r.absenceType === 'EXCUSED') return acc + 0.5;
        return acc;
      }, 0);
      const attendanceRatio =
        activeSessions.length > 0 ? presentEquivalent / activeSessions.length : 1;

      const entry = gradebook.rows[student.id] ?? {};
      const computed = computeWeightedGrade({
        attendanceRatio,
        weights: gradebook.weights,
        assignment: entry.assignment,
        midterm: entry.midterm,
        final: entry.final,
        bonus: entry.bonus,
      });

      return {
        student,
        entry,
        attendanceRatio,
        ...computed,
      };
    });
  }, [activeSessions, attendance, enrolledStudents, gradebook]);

  const averageScore = useMemo(() => {
    if (rowsData.length === 0) return 0;
    const sum = rowsData.reduce((acc, r) => acc + r.total, 0);
    return Math.round((sum / rowsData.length) * 100) / 100;
  }, [rowsData]);

  const updateCell = (
    studentId: number,
    field: 'assignment' | 'midterm' | 'final' | 'bonus',
    raw: string,
  ) => {
    const parsed = raw.trim() === '' ? undefined : Number(raw.replace(',', '.'));
    if (raw.trim() !== '' && !Number.isFinite(parsed)) return;

    const currentBook = getCourseGradebook(state, activeCourseId);
    const prevRow = currentBook.rows[studentId] ?? {};
    onChange({
      ...state,
      courses: {
        ...state.courses,
        [activeCourseId]: {
          ...currentBook,
          rows: {
            ...currentBook.rows,
            [studentId]: {
              ...prevRow,
              [field]: parsed,
            },
          },
        },
      },
    });
  };

  const saveWeights = () => {
    const currentBook = getCourseGradebook(state, activeCourseId);
    onChange({
      ...state,
      courses: {
        ...state.courses,
        [activeCourseId]: {
          ...currentBook,
          weights: {
            attendance: Math.max(0, Number(draftWeights.attendance) || 0),
            assignment: Math.max(0, Number(draftWeights.assignment) || 0),
            midterm: Math.max(0, Number(draftWeights.midterm) || 0),
            final: Math.max(0, Number(draftWeights.final) || 0),
          },
        },
      },
    });
    setShowWeights(false);
    onNotify('بارم‌بندی درس ذخیره شد.');
  };

  const exportCsv = () => {
    if (!selectedCourse || rowsData.length === 0) {
      onNotify('دانشجویی برای خروجی گرفتن وجود ندارد.');
      return;
    }
    const header = [
      'شماره دانشجویی',
      'نام و نام خانوادگی',
      `حضور و غیاب (${gradebook.weights.attendance})`,
      `تکلیف (${gradebook.weights.assignment})`,
      `میان‌ترم (${gradebook.weights.midterm})`,
      `پایان‌ترم (${gradebook.weights.final})`,
      'ارفاق',
      'نمره نهایی',
    ];
    const lines = rowsData.map((r) =>
      [
        r.student.studentNumber || '',
        r.student.fullName,
        r.attendanceScore,
        r.entry.assignment ?? '',
        r.entry.midterm ?? '',
        r.entry.final ?? '',
        r.entry.bonus ?? '',
        r.total,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = `\uFEFF${[header.join(','), ...lines].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nomreban-${selectedCourse.title.replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onNotify('فایل اکسل/CSV نمرات آماده شد.');
  };

  return (
    <div className="flex-1 flex flex-col px-3.5 pt-2 pb-28 gap-3">
      {/* Course selector & actions */}
      <div className="rounded-[20px] bg-white dark:bg-slate-800 border border-[var(--hb-soft-border)] p-3.5 flex flex-col gap-3 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
        <select
          value={String(activeCourseId)}
          onChange={(e) => setSelectedCourseId(Number(e.target.value))}
          className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-[13.5px] font-bold outline-none focus:border-[var(--hb-primary)] truncate"
        >
          {courses.length === 0 ? (
            <option value="0">هنوز کلاسی تعریف نشده است</option>
          ) : (
            courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.title} {c.term ? `(${c.term})` : ''}
              </option>
            ))
          )}
        </select>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11.5px] text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              دانشجو: <strong className="text-[#0F172A]">{toPersianDigits(rowsData.length)}</strong>
            </span>
            <span>
              میانگین: <strong className="text-[var(--hb-primary-text)]">{toPersianDigits(averageScore)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDraftWeights(gradebook.weights);
                setShowWeights(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--hb-soft-3)] text-[var(--hb-primary-text)] text-[11.5px] font-bold cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              بارم‌بندی
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--hb-primary)] text-white text-[11.5px] font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی اکسل
            </button>
          </div>
        </div>
      </div>

      {/* Student grades list */}
      {rowsData.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-slate-800 border border-[var(--hb-soft-border)] p-8 text-center text-[13px] text-slate-500 dark:text-slate-400">
          در این درس هنوز دانشجویی ثبت نشده است.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {rowsData.map((row) => (
            <div
              key={row.student.id}
              className="rounded-[18px] bg-white dark:bg-slate-800 border border-[var(--hb-soft-border)] p-3 flex flex-col gap-2.5 shadow-[0_3px_12px_rgba(15,23,42,0.03)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-extrabold text-[#0F172A] truncate">
                    {row.student.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {row.student.studentNumber || 'بدون شماره دانشجویی'} · حضور:{' '}
                    {toPersianDigits(Math.round(row.attendanceRatio * 100))}٪ ({toPersianDigits(row.attendanceScore)})
                  </p>
                </div>
                <div
                  className={`shrink-0 rounded-[12px] px-2.5 py-1 text-center min-w-[56px] tabular-nums ${
                    row.total >= 10
                      ? 'bg-[var(--hb-soft-3)] text-[var(--hb-primary-text)]'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                  }`}
                >
                  <span className="block text-[15px] font-extrabold leading-none">
                    {toPersianDigits(row.total)}
                  </span>
                  <span className="block text-[9.5px] font-semibold mt-0.5 leading-none">
                    از {toPersianDigits(row.maxPossible)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 text-center">
                    تکلیف ({toPersianDigits(gradebook.weights.assignment)})
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    inputMode="decimal"
                    value={row.entry.assignment ?? ''}
                    onChange={(e) => updateCell(row.student.id, 'assignment', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-center text-[12.5px] font-bold tabular-nums outline-none focus:border-[var(--hb-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 text-center">
                    میان‌ترم ({toPersianDigits(gradebook.weights.midterm)})
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    inputMode="decimal"
                    value={row.entry.midterm ?? ''}
                    onChange={(e) => updateCell(row.student.id, 'midterm', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-center text-[12.5px] font-bold tabular-nums outline-none focus:border-[var(--hb-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 text-center">
                    پایان‌ترم ({toPersianDigits(gradebook.weights.final)})
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    inputMode="decimal"
                    value={row.entry.final ?? ''}
                    onChange={(e) => updateCell(row.student.id, 'final', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-center text-[12.5px] font-bold tabular-nums outline-none focus:border-[var(--hb-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 text-center">
                    ارفاق
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    inputMode="decimal"
                    value={row.entry.bonus ?? ''}
                    onChange={(e) => updateCell(row.student.id, 'bonus', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-center text-[12.5px] font-bold tabular-nums outline-none focus:border-[var(--hb-primary)]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Weights Modal */}
      <ModalDialog
        open={showWeights}
        onClose={() => setShowWeights(false)}
        title="تنظیم بارم‌بندی نمرات"
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowWeights(false)}
              className="px-4 py-2 rounded-xl text-[13.5px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveWeights}
              className="px-5 py-2 rounded-xl text-[13.5px] font-bold bg-[var(--hb-primary)] text-white hover:bg-[var(--hb-primary-dark)] cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['attendance', 'حضور و غیاب'],
              ['assignment', 'تکلیف / کلاسی'],
              ['midterm', 'میان‌ترم'],
              ['final', 'پایان‌ترم'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1">
              <span className="text-[12px] font-bold text-slate-700 dark:text-slate-200">
                {label}
              </span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={draftWeights[key]}
                onChange={(e) =>
                  setDraftWeights((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value) || 0,
                  }))
                }
                className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-center font-bold tabular-nums outline-none focus:border-[var(--hb-primary)]"
              />
            </label>
          ))}
        </div>
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 text-center mt-3 tabular-nums">
          مجموع بارم:{' '}
          <strong>
            {toPersianDigits(
              draftWeights.attendance +
                draftWeights.assignment +
                draftWeights.midterm +
                draftWeights.final,
            )}
          </strong>{' '}
          نمره
        </p>
      </ModalDialog>
    </div>
  );
};
