import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Student, StudentReport } from '../types';
import { persianDate, toPersianDigits } from './persian';

export function buildStudentStatusMessage(options: {
  student: Student;
  report?: StudentReport | null;
  courseTitle?: string;
  maxAbsences?: number;
}): string {
  const { student, report, courseTitle, maxAbsences } = options;
  const present = report?.presentCount ?? 0;
  const absent = report?.absentCount ?? 0;
  const unexcused = report?.unexcusedCount ?? 0;
  const excused = report?.excusedCount ?? 0;
  const late = report?.lateCount ?? 0;
  const score = report?.totalScore ?? 0;
  const total = present + absent + late;
  const rate = total === 0 ? 100 : Math.round(((present + late) * 100) / total);

  const lines = [
    `گزارش حضور و غیاب حضوربان`,
    `دانشجو: ${student.fullName} (کد: ${toPersianDigits(student.studentNumber)})`,
  ];
  if (courseTitle) {
    lines.push(`کلاس: ${courseTitle}`);
  }
  lines.push(`تاریخ گزارش: ${toPersianDigits(persianDate(Date.now()))}`);
  lines.push(`• حضور: ${toPersianDigits(present)} جلسه`);
  lines.push(
    absent > 0
      ? `• غیبت: ${toPersianDigits(absent)} جلسه (موجه: ${toPersianDigits(excused)}، غیرموجه: ${toPersianDigits(unexcused)})`
      : `• غیبت: ۰ جلسه`,
  );
  lines.push(`• تأخیر: ${toPersianDigits(late)} جلسه`);
  lines.push(`• نرخ حضور: ${toPersianDigits(rate)}٪`);
  if (score !== 0) {
    const formattedScore = score > 0 ? `+${toPersianDigits(score)}` : toPersianDigits(score);
    lines.push(`• امتیاز فعالیت کلاسی: ${formattedScore}`);
  }
  if (typeof maxAbsences === 'number' && maxAbsences > 0) {
    if (unexcused > maxAbsences) {
      lines.push(
        `هشدار: دانشجو به دلیل بیش از ${toPersianDigits(maxAbsences)} جلسه غیبت غیرموجه (${toPersianDigits(unexcused)} جلسه) از شرکت در امتحان منع است.`,
      );
    } else if (unexcused === maxAbsences) {
      lines.push(
        `توجه: ${toPersianDigits(unexcused)} جلسه غیبت غیرموجه ثبت شده است؛ با غیبت بعدی دانشجو از شرکت در امتحان منع می‌شود.`,
      );
    }
  }
  if (student.note?.trim()) {
    lines.push(`یادداشت: ${student.note.trim()}`);
  }
  return lines.join('\n');
}

export async function shareStudentStatus(options: {
  student: Student;
  report?: StudentReport | null;
  courseTitle?: string;
  maxAbsences?: number;
}): Promise<'shared' | 'copied'> {
  const text = buildStudentStatusMessage(options);
  const title = `گزارش وضعیت ${options.student.fullName}`;

  if (Capacitor.isNativePlatform()) {
    await Share.share({
      title,
      text,
      dialogTitle: 'اشتراک‌گذاری گزارش دانشجو',
    });
    return 'shared';
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // fall through to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return 'copied';
  }

  // Legacy textarea fallback
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  return 'copied';
}
