export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';
export type AbsenceType = 'NONE' | 'EXCUSED' | 'UNEXCUSED';

export interface Course {
  id: number;
  title: string;
  description: string;
  createdAt: number;
  isActive: boolean;
  weekday: string;
  classTime: string;
}

export interface Student {
  id: number;
  studentNumber: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phone: string;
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
}

export interface AttendanceRecord {
  sessionId: number;
  studentId: number;
  status: AttendanceStatus;
  absenceType: AbsenceType;
  note: string;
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
}

export interface HozorbanDatabaseState {
  courses: Course[];
  students: Student[];
  courseStudents: CourseStudentCrossRef[];
  sessions: ClassSession[];
  attendance: AttendanceRecord[];
}

export interface BackupPayload extends HozorbanDatabaseState {
  format: string;
  version: number;
  nameOrderVersion?: number;
  exportedAt: number;
}
