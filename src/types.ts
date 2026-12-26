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

export type DegreeLevel = 'associate' | 'bachelor' | 'master' | 'phd';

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
  credits?: number;
  degreeLevel?: DegreeLevel;
  teachingLocation?: string;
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
  professorName?: string;
  faculty?: string;
  department?: string;
  employmentType?: string;
  academicRank?: string;
  currentGrade?: string;
  lastPromotionDate?: string;
  requestedGrade?: string;
  universityName?: string;
  universityLogoDataUrl?: string;
}

export interface EmbeddedAttachmentRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64: string;
  createdAt?: number;
}

export interface BackupPayload extends HozorbanDatabaseState {
  format: string;
  version: number;
  nameOrderVersion?: number;
  exportedAt: number;
  settings?: Partial<
    Pick<
      AppSettings,
      | 'reminderEnabled'
      | 'reminderMinutesBefore'
      | 'theme'
      | 'activeTerm'
      | 'promotionDate'
      | 'professorName'
      | 'faculty'
      | 'department'
      | 'employmentType'
      | 'academicRank'
      | 'currentGrade'
      | 'lastPromotionDate'
      | 'requestedGrade'
      | 'universityName'
      | 'universityLogoDataUrl'
    >
  >;
  materialsState?: MaterialsState;
  pointsState?: FacultyPointsState;
  scheduleEvents?: ScheduleEventItem[];
  gradesState?: GradesState;
  attachments?: EmbeddedAttachmentRecord[];
}

export type AppModule = 'hub' | 'hozorban' | 'materials' | 'points' | 'schedule' | 'grades';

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

export type ResearchSubType =
  | 'book_author'
  | 'book_reprint'
  | 'book_review'
  | 'book_critical'
  | 'book_translation'
  | 'journal_isc'
  | 'journal_promo'
  | 'journal_review'
  | 'journal_thesis'
  | 'conf_full'
  | 'conf_abstract'
  | 'thesis_supervision'
  | 'scientific_report'
  | 'peer_review'
  | 'artistic_work'
  | 'patent'
  | 'other';

export type ExecutiveSubType =
  | 'conf_secretary'
  | 'scientific_pole'
  | 'editorial_board'
  | 'workshop_exhibition'
  | 'website_design'
  | 'univ_ministry_exec'
  | 'msrt_committee'
  | 'park_council'
  | 'other';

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
  // Article 1 (cultural) & shared
  academicRank?: string;
  approver?: string;
  collaborators?: string;
  // Article 2 (educational)
  teachingLocation?: string;
  degreeLevel?: DegreeLevel;
  credits?: number;
  semesterHalf?: 'first' | 'second';
  studentCount?: number;
  // Article 3 (research / technology)
  researchKind?: 'research' | 'technology';
  researchSubType?: ResearchSubType;
  trackingCode?: string;
  // Article 4 (executive)
  executiveSubType?: ExecutiveSubType;
  location?: string;
  orderNumber?: string;
  orderDate?: string;
  endDate?: string;
  durationMonths?: number;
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
  reservedResearch2YearsAgo?: number;
  reservedResearch1YearAgo?: number;
  reservedResearchCurrentYear?: number;
}

export interface MaterialsState {
  materials: CourseMaterialItem[];
  questions: QuestionBankItem[];
  examHeaderDataUrl?: string;
  examHeaderName?: string;
}

export type ScheduleEventKind = 'exam' | 'defense' | 'meeting' | 'deadline' | 'other';

export interface ScheduleEventItem {
  id: number;
  kind: ScheduleEventKind;
  title: string;
  dateMillis: number;
  time?: string;
  location?: string;
  courseId?: number;
  note?: string;
  createdAt: number;
}

export interface GradeWeights {
  attendance: number;
  assignment: number;
  midterm: number;
  final: number;
}

export interface StudentGradeEntry {
  assignment?: number;
  midterm?: number;
  final?: number;
  bonus?: number;
  note?: string;
}

export interface CourseGradebook {
  weights: GradeWeights;
  rows: Record<number, StudentGradeEntry>; // key: studentId
}

export interface GradesState {
  courses: Record<number, CourseGradebook>; // key: courseId
}

