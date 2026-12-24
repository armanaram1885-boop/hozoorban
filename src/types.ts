export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';
export type AbsenceType = 'NONE' | 'EXCUSED' | 'UNEXCUSED';
export type SessionType = 'REGULAR' | 'CANCELLED' | 'MAKEUP';
export type AppThemeId =
  | 'emerald'
  | 'blue'
  | 'pink'
  | 'navy'
  | 'indigo'
  | 'plum'
  | 'amber'
  | 'gray'
  | 'dark';

export interface Course {
  id: number;
  title: string;
  description: string;
  createdAt: number;
  isActive: boolean;
  weekday: string;
  classTime: string;
  term?: string;
  maxAbsences?: number;
}

export interface Student {
  id: number;
  studentNumber: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phone: string;
  note?: string;
}

export interface CourseStudentCrossRef {
  courseId: number;
  studentId: number;
}

export interface ClassSession {
  id: number;
  courseId: number;
  sessionNumber: number;
  dateMillis: number;
  note: string;
  sessionType?: SessionType;
}

export interface AttendanceRecord {
  sessionId: number;
  studentId: number;
  status: AttendanceStatus;
  absenceType: AbsenceType;
  note: string;
  score?: number;
}

export interface StudentReport {
  studentId: number;
  fullName: string;
  studentNumber: string;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  unexcusedCount: number;
  lateCount: number;
  totalScore: number;
}

export interface HozorbanDatabaseState {
  courses: Course[];
  students: Student[];
  courseStudents: CourseStudentCrossRef[];
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
}

export interface AppSettings {
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  pinEnabled: boolean;
  pinHash?: string;
  pinSalt?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  theme?: AppThemeId;
  activeTerm?: string;
  promotionDate?: string;
}

export interface BackupPayload extends HozorbanDatabaseState {
  format: string;
  version: number;
  nameOrderVersion?: number;
  exportedAt: number;
  settings?: Partial<Pick<AppSettings, 'reminderEnabled' | 'reminderMinutesBefore' | 'theme'>>;
}

export type AppModule = 'hub' | 'hozorban' | 'materials' | 'points';

export type MaterialKind = 'handout' | 'slides' | 'reference';

export interface StoredFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface CourseMaterialItem {
  id: number;
  courseId?: number;
  kind: MaterialKind;
  title: string;
  topic?: string;
  term?: string;
  dateMillis: number;
  linkUrl?: string;
  note?: string;
  attachment?: StoredFileMeta;
  createdAt: number;
}

export type QuestionKind = 'descriptive' | 'mcq' | 'short' | 'truefalse';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionExamTag = 'midterm' | 'final' | 'quiz' | 'assignment';

export interface QuestionBankItem {
  id: number;
  courseId?: number;
  kind: QuestionKind;
  difficulty: QuestionDifficulty;
  examTag?: QuestionExamTag;
  prompt: string;
  options?: string[];
  answer?: string;
  points?: number;
  topic?: string;
  term?: string;
  createdAt: number;
}

export type FacultyArticle = 'cultural' | 'educational' | 'research' | 'executive';
export type PointEntryStatus = 'recorded' | 'pending' | 'approved';

export interface FacultyPointEntry {
  id: number;
  article: FacultyArticle;
  category: string;
  title: string;
  score: number;
  dateMillis: number;
  academicYear: string;
  status: PointEntryStatus;
  referenceCode?: string;
  note?: string;
  attachment?: StoredFileMeta;
  createdAt: number;
}

export interface FacultyArticleTargets {
  cultural: number;
  educational: number;
  research: number;
  executive: number;
}

export interface FacultyPointsState {
  entries: FacultyPointEntry[];
  targets: FacultyArticleTargets;
}

export interface MaterialsState {
  materials: CourseMaterialItem[];
  questions: QuestionBankItem[];
}

