import { Capacitor } from '@capacitor/core';
import { BackupPayload, HozorbanDatabaseState } from '../types';
import { persianDate } from './persian';

const BACKUP_FORMAT = 'hozorban-backup';
const BACKUP_VERSION = 1;

export function createBackupJson(state: HozorbanDatabaseState): string {
  const payload: BackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    courses: state.courses,
    students: state.students,
    courseStudents: state.courseStudents,
    sessions: state.sessions,
    attendance: state.attendance,
  };
  return JSON.stringify(payload);
}

export function downloadBackupFile(state: HozorbanDatabaseState): void {
  const json = createBackupJson(state);
  const filename = `hozorban-backup-${persianDate(Date.now()).replace(/\//g, '-')}.json`;
  const mimeType = 'application/json;charset=utf-8';

  if (Capacitor.isNativePlatform() && typeof navigator.share === 'function') {
    const file = new File([json], filename, { type: mimeType });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      void navigator.share({ files: [file], title: filename }).catch(() => {});
      return;
    }
  }

  const blob = new Blob([json], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseBackupFileText(text: string): {
  state: HozorbanDatabaseState;
  summary: string;
} {
  const clean = text.replace(/^\uFEFF/, '');
  const root = JSON.parse(clean) as Partial<BackupPayload>;
  if (root.format !== BACKUP_FORMAT) {
    throw new Error('این فایل، پشتیبان حضوربان نیست.');
  }
  const version = typeof root.version === 'number' ? root.version : 0;
  if (version < 1 || version > BACKUP_VERSION) {
    throw new Error('نسخه‌ی فایل پشتیبان پشتیبانی نمی‌شود.');
  }

  const courses = (root.courses ?? []).map((c) => ({
    id: Number(c.id),
    title: String(c.title),
    description: String(c.description ?? ''),
    createdAt: Number(c.createdAt),
    isActive: c.isActive !== undefined ? Boolean(c.isActive) : true,
    weekday: String(c.weekday ?? ''),
    classTime: String(c.classTime ?? ''),
  }));

  const students = (root.students ?? []).map((s) => ({
    id: Number(s.id),
    studentNumber: String(s.studentNumber),
    fullName: String(s.fullName),
    phone: String(s.phone ?? ''),
  }));

  const courseStudents = (root.courseStudents ?? []).map((ref) => ({
    courseId: Number(ref.courseId),
    studentId: Number(ref.studentId),
  }));

  const sessions = (root.sessions ?? []).map((se) => ({
    id: Number(se.id),
    courseId: Number(se.courseId),
    sessionNumber: Number(se.sessionNumber),
    dateMillis: Number(se.dateMillis),
    note: String(se.note ?? ''),
  }));

  const attendance = (root.attendance ?? []).map((a) => ({
    sessionId: Number(a.sessionId),
    studentId: Number(a.studentId),
    status: (a.status === 'ABSENT' || a.status === 'LATE' ? a.status : 'PRESENT') as
      | 'PRESENT'
      | 'ABSENT'
      | 'LATE',
    absenceType: (a.absenceType === 'EXCUSED' || a.absenceType === 'UNEXCUSED'
      ? a.absenceType
      : 'NONE') as 'NONE' | 'EXCUSED' | 'UNEXCUSED',
    note: String(a.note ?? ''),
  }));

  return {
    state: { courses, students, courseStudents, sessions, attendance },
    summary: `بازیابی انجام شد: ${courses.length} درس، ${students.length} دانشجو، ${sessions.length} جلسه.`,
  };
}
