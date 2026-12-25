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

const BACKUP_FORMAT = 'ostadyar-backup';
const LEGACY_BACKUP_FORMAT = 'hozorban-backup';
const BACKUP_VERSION = 3;
const NAME_ORDER_VERSION = 2;
const BACKUP_PICKER_ID = 'hozorban-backup';

export interface EstadyarBackupExtras {
  materialsState?: BackupPayload['materialsState'];
  pointsState?: BackupPayload['pointsState'];
  scheduleEvents?: BackupPayload['scheduleEvents'];
  gradesState?: BackupPayload['gradesState'];
  attachments?: BackupPayload['attachments'];
}

export function createBackupJson(
  state: HozorbanDatabaseState,
  settings?: BackupPayload['settings'],
  extras?: EstadyarBackupExtras,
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
    ...(extras?.materialsState ? { materialsState: extras.materialsState } : {}),
    ...(extras?.pointsState ? { pointsState: extras.pointsState } : {}),
    ...(extras?.scheduleEvents ? { scheduleEvents: extras.scheduleEvents } : {}),
    ...(extras?.gradesState ? { gradesState: extras.gradesState } : {}),
    ...(extras?.attachments ? { attachments: extras.attachments } : {}),
  };
  return JSON.stringify(payload);
}

function buildBackupFilename(): string {
  const now = new Date();
  const datePart = persianDate(now.getTime()).replace(/\//g, '-');
  const timePart = `${pad2(now.getHours())}-${pad2(now.getMinutes())}`;
  return `ostadyar-backup-${datePart}-${timePart}.json`;
}

export async function saveBackupWithLocationPicker(
  state: HozorbanDatabaseState,
  settings?: BackupPayload['settings'],
  extras?: EstadyarBackupExtras,
): Promise<{ status: 'saved' | 'cancelled'; filename: string }> {
  const filename = buildBackupFilename();
  const bytes = utf8ToBytes(createBackupJson(state, settings, extras));
  const status = await saveBinaryWithLocationChoice({
    filename,
    bytes,
    mimeType: 'application/json;charset=utf-8',
    extension: 'json',
    description: 'فایل پشتیبان استادیار (JSON)',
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
  extras?: EstadyarBackupExtras,
): Promise<string> {
  const filename = buildBackupFilename();
  const bytes = utf8ToBytes(createBackupJson(state, settings, extras));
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
    description: 'فایل پشتیبان استادیار (JSON)',
  });
}

export function parseBackupFileText(text: string): {
  state: HozorbanDatabaseState;
  summary: string;
  settings?: BackupPayload['settings'];
  extras: EstadyarBackupExtras;
} {
  const clean = text.replace(/^\uFEFF/, '');
  const root = JSON.parse(clean) as Partial<BackupPayload>;
  if (root.format !== BACKUP_FORMAT && root.format !== LEGACY_BACKUP_FORMAT) {
    throw new Error('این فایل، پشتیبان استادیار یا حضوربان نیست.');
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
    ...(typeof c.credits === 'number' && Number.isFinite(c.credits) && c.credits > 0
      ? { credits: Math.max(1, Math.min(12, Math.round(c.credits))) }
      : {}),
    ...(c.degreeLevel === 'associate' ||
    c.degreeLevel === 'bachelor' ||
    c.degreeLevel === 'master' ||
    c.degreeLevel === 'phd'
      ? { degreeLevel: c.degreeLevel }
      : {}),
    ...(c.teachingLocation ? { teachingLocation: String(c.teachingLocation) } : {}),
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

  const extras: EstadyarBackupExtras = {
    ...(root.materialsState &&
    Array.isArray(root.materialsState.materials) &&
    Array.isArray(root.materialsState.questions)
      ? { materialsState: root.materialsState }
      : {}),
    ...(root.pointsState && Array.isArray(root.pointsState.entries) && root.pointsState.targets
      ? { pointsState: root.pointsState }
      : {}),
    ...(Array.isArray(root.scheduleEvents) ? { scheduleEvents: root.scheduleEvents } : {}),
    ...(root.gradesState && typeof root.gradesState.courses === 'object' && root.gradesState.courses
      ? { gradesState: root.gradesState }
      : {}),
    ...(Array.isArray(root.attachments) ? { attachments: root.attachments } : {}),
  };

  const parts = [
    `${courses.length} کلاس`,
    `${students.length} دانشجو`,
    `${sessions.length} جلسه`,
  ];
  if (extras.materialsState) {
    parts.push(`${extras.materialsState.materials.length} منبع`);
    parts.push(`${extras.materialsState.questions.length} سوال`);
  }
  if (extras.pointsState) {
    parts.push(`${extras.pointsState.entries.length} امتیاز رتبه‌بان`);
  }
  if (extras.scheduleEvents && extras.scheduleEvents.length > 0) {
    parts.push(`${extras.scheduleEvents.length} رویداد`);
  }
  if (extras.attachments && extras.attachments.length > 0) {
    parts.push(`${extras.attachments.length} فایل پیوست`);
  }

  return {
    state: { courses, students, courseStudents, sessions, attendance },
    settings: root.settings,
    extras,
    summary: `بازیابی انجام شد: ${parts.join('، ')}.`,
  };
}
