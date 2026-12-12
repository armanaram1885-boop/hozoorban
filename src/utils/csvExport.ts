import { Capacitor } from '@capacitor/core';
import { ClassSession, Student, StudentReport } from '../types';
import { persianDate } from './persian';

/** مقدار سلول CSV را امن می‌کند: نقل‌قول‌ها دوتایی می‌شوند و مقادیری که با = + - @ شروع شوند در Excel به فرمول تبدیل نمی‌شوند. */
export function csvCell(value: string): string {
  const safe =
    value.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(value[0])
      ? `'${value}`
      : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(filename: string, lines: string[]): void {
  const csvContent = `\uFEFF${lines.join('\n')}\n`;
  const mimeType = 'text/csv;charset=utf-8';

  if (Capacitor.isNativePlatform() && typeof navigator.share === 'function') {
    const file = new File([csvContent], filename, { type: mimeType });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      void navigator.share({ files: [file], title: filename }).catch(() => {});
      return;
    }
  }

  const blob = new Blob([csvContent], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadReportsCsv(reports: StudentReport[], courseTitle = 'حضوربان'): void {
  const header = [
    'نام دانشجو',
    'شماره دانشجویی',
    'حاضر',
    'غایب',
    'غیبت موجه',
    'غیبت غیرموجه',
    'تأخیر',
    'درصد حضور (با احتساب تأخیر)',
  ]
    .map(csvCell)
    .join(',');

  const lines = reports.map((r) => {
    const total = r.presentCount + r.absentCount + r.lateCount;
    const percent = total === 0 ? 0 : Math.floor(((r.presentCount + r.lateCount) * 100) / total);
    return [
      r.fullName,
      r.studentNumber,
      String(r.presentCount),
      String(r.absentCount),
      String(r.excusedCount),
      String(r.unexcusedCount),
      String(r.lateCount),
      `${percent}٪`,
    ]
      .map(csvCell)
      .join(',');
  });

  triggerCsvDownload(`گزارش-${courseTitle}.csv`, [header, ...lines]);
}

export function downloadSessionReportCsv(
  courseTitle: string,
  session: ClassSession,
  rows: Array<{ student: Student; statusLabel: string; absenceLabel: string; note: string }>,
): void {
  const header = ['نام دانشجو', 'شماره دانشجویی', 'وضعیت', 'نوع غیبت', 'توضیحات']
    .map(csvCell)
    .join(',');

  const lines = rows.map((row) =>
    [
      row.student.fullName,
      row.student.studentNumber,
      row.statusLabel,
      row.absenceLabel,
      row.note,
    ]
      .map(csvCell)
      .join(','),
  );

  const dateStr = persianDate(session.dateMillis).replace(/\//g, '-');
  triggerCsvDownload(`گزارش-جلسه-${session.sessionNumber}-${courseTitle}-${dateStr}.csv`, [
    header,
    ...lines,
  ]);
}

export function downloadTimelineReportCsv(
  courseTitle: string,
  monthlyCounts: Array<{ monthKey: string; count: number }>,
  sessionAbsences: Array<{
    session: ClassSession;
    absentStudents: Student[];
  }>,
): void {
  const lines: string[] = [
    ['بخش', 'دوره / تاریخ', 'تعداد', 'جزئیات'].map(csvCell).join(','),
    ...monthlyCounts.map((m) =>
      ['تعداد جلسات ماهانه', m.monthKey, String(m.count), 'جلسه'].map(csvCell).join(','),
    ),
    ...sessionAbsences.map((item) =>
      [
        'غیبت‌های جلسه',
        persianDate(item.session.dateMillis),
        String(item.absentStudents.length),
        item.absentStudents.map((s) => `${s.fullName} (${s.studentNumber})`).join('، ') ||
          'بدون غایب',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];

  triggerCsvDownload(`گزارش-زمانی-${courseTitle}.csv`, lines);
}
