import { migrateLegacyStudentToLastFirst } from '../data/store';
import { BackupPayload, HozorbanDatabaseState } from '../types';
import {
  getLastBackupMeta,
  LastBackupMeta,
  listAndroidBackupFiles,
  openTextFileWithSameLocation,
  readAndroidBackupText,
  saveBinaryToAndroidDocuments,
  saveBinaryWithLocationChoice,
  SavedAndroidBackupFile,
  utf8ToBytes,
} from './fileSave';
import { pad2, persianDate } from './persian';

export type { LastBackupMeta, SavedAndroidBackupFile };

const BACKUP_FORMAT = 'hozorban-backup';
const BACKUP_VERSION = 2;
const NAME_ORDER_VERSION = 2;
const BACKUP_PICKER_ID = 'hozorban-backup';

export function createBackupJson(
  state: HozorbanDatabaseState,
  settings?: BackupPayload['settings'],
): string {
  const payload: BackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    nameOrderVersion: NAME_ORDER_VERSION,
    exportedAt: Date.now(),
    courses: state.courses,
    students: state.students,
    courseStudents: state.courseStudents,
    sessions: state.sessions,
    attendance: state.attendance,
    ...(settings ? { settings } : {}),
  };
  return JSON.stringify(payload);
}

function buildBackupFilename(): string {
  const now = new Date();
  const datePart = persianDate(now.getTime()).replace(/\//g, '-');
  const timePart = `${pad2(now.getHours())}-${pad2(now.getMinutes())}`;
  return `hozorban-backup-${datePart}-${timePart}.json`;
}

export async function saveBackupWithLocationPicker(
  state: HozorbanDatabaseState,
  settings?: BackupPayload['settings'],
): Promise<{ status: 'saved' | 'cancelled'; filename: string }> {
  const filename = buildBackupFilename();
  const bytes = utf8ToBytes(createBackupJson(state, settings));
  const status = await saveBinaryWithLocationChoice({
    filename,
    bytes,
    mimeType: 'application/json;charset=utf-8',
    extension: 'json',
    description: 'فایل پشتیبان حضوربان (JSON)',
    dialogTitle: 'فایل پشتیبان را کجا ذخیره می‌کنید؟',
    pickerId: BACKUP_PICKER_ID,
    startIn: 'documents',
    trackAsBackup: true,
  });
  return { status, filename };
}

export async function saveBackupToDocumentsFolder(
  state: HozorbanDatabaseState,
  settings?: BackupPayload['settings'],
): Promise<string> {
  const filename = buildBackupFilename();
  const bytes = utf8ToBytes(createBackupJson(state, settings));
  return saveBinaryToAndroidDocuments(filename, bytes, { trackAsBackup: true });
}

export function getLastSavedBackupMeta(): LastBackupMeta | null {
  return getLastBackupMeta();
}

export async function listSavedBackupFiles(): Promise<SavedAndroidBackupFile[]> {
  return listAndroidBackupFiles();
}

export async function readSavedBackupFileText(
  file: Pick<SavedAndroidBackupFile, 'path' | 'directory'>,
): Promise<string> {
  return readAndroidBackupText(file);
}

export async function openBackupFileFromSameLocation() {
  return openTextFileWithSameLocation({
    pickerId: BACKUP_PICKER_ID,
    startIn: 'documents',
    extension: 'json',
    mimeType: 'application/json',
    description: 'فایل پشتیبان حضوربان (JSON)',
  });
}

export function parseBackupFileText(text: string): {
  state: HozorbanDatabaseState;
  summary: string;
  settings?: BackupPayload['settings'];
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
    ...(c.term ? { term: String(c.term) } : {}),
    ...(typeof c.maxAbsences === 'number' && Number.isFinite(c.maxAbsences)
      ? { maxAbsences: Math.max(0, Math.floor(c.maxAbsences)) }
      : {}),
  }));

  const hasLastFirstOrder =
    typeof root.nameOrderVersion === 'number' && root.nameOrderVersion >= NAME_ORDER_VERSION;

  const students = (root.students ?? []).map((s) => {
    const base = {
      id: Number(s.id),
      studentNumber: String(s.studentNumber),
      ...(s.firstName ? { firstName: String(s.firstName) } : {}),
      ...(s.lastName ? { lastName: String(s.lastName) } : {}),
      fullName: String(s.fullName),
      phone: String(s.phone ?? ''),
      ...(s.note ? { note: String(s.note) } : {}),
    };
    return hasLastFirstOrder ? base : migrateLegacyStudentToLastFirst(base);
  });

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
    sessionType: (se.sessionType === 'CANCELLED' || se.sessionType === 'MAKEUP'
      ? se.sessionType
      : 'REGULAR') as 'REGULAR' | 'CANCELLED' | 'MAKEUP',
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
    ...(typeof a.score === 'number' && Number.isFinite(a.score) && a.score !== 0
      ? { score: a.score }
      : {}),
  }));

  return {
    state: { courses, students, courseStudents, sessions, attendance },
    settings: root.settings,
    summary: `بازیابی انجام شد: ${courses.length} کلاس، ${students.length} دانشجو، ${sessions.length} جلسه.`,
  };
}
