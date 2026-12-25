import {
  AbsenceType,
  AttendanceRecord,
  AttendanceStatus,
  ClassSession,
  Course,
  HozorbanDatabaseState,
  Student,
  StudentReport,
} from '../types';
import { normalizePersianText } from '../utils/persian';

const STORAGE_KEY = 'hozorban_db_v1';
const NAME_ORDER_MIGRATED_KEY = 'hozorban_lastfirst_migrated_v1';

const emptyState = (): HozorbanDatabaseState => ({
  courses: [],
  students: [],
  courseStudents: [],
  sessions: [],
  attendance: [],
});

export function migrateLegacyStudentToLastFirst(student: Student): Student {
  if (student.firstName && student.lastName) {
    return {
      ...student,
      fullName: normalizePersianText(`${student.lastName} ${student.firstName}`),
    };
  }
  if (student.firstName || student.lastName) {
    return student;
  }
  const words = normalizePersianText(student.fullName).split(/\s+/).filter(Boolean);
  if (words.length < 2) return student;
  const firstName = words[0];
  const lastName = words.slice(1).join(' ');
  return {
    ...student,
    firstName,
    lastName,
    fullName: normalizePersianText(`${lastName} ${firstName}`),
  };
}

export function loadDatabase(): HozorbanDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(NAME_ORDER_MIGRATED_KEY, '1');
      return emptyState();
    }
    const parsed = JSON.parse(raw) as Partial<HozorbanDatabaseState>;
    const rawStudents = Array.isArray(parsed.students) ? parsed.students : [];
    const alreadyMigrated = localStorage.getItem(NAME_ORDER_MIGRATED_KEY) === '1';

    let changed = false;
    const students = rawStudents.map((s) => {
      if (s.firstName && s.lastName) {
        const expected = normalizePersianText(`${s.lastName} ${s.firstName}`);
        if (s.fullName !== expected) {
          changed = true;
          return { ...s, fullName: expected };
        }
        return s;
      }
      if (!alreadyMigrated) {
        const migrated = migrateLegacyStudentToLastFirst(s);
        if (migrated !== s) changed = true;
        return migrated;
      }
      return s;
    });

    const state: HozorbanDatabaseState = {
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      students,
      courseStudents: Array.isArray(parsed.courseStudents) ? parsed.courseStudents : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
    };

    if (!alreadyMigrated) {
      localStorage.setItem(NAME_ORDER_MIGRATED_KEY, '1');
      if (changed) {
        saveDatabase(state);
      }
    }

    return state;
  } catch {
    return emptyState();
  }
}

export function saveDatabase(state: HozorbanDatabaseState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function nextId(items: { id: number }[]): number {
  let max = 0;
  for (const item of items) {
    if (item.id > max) max = item.id;
  }
  return max + 1;
}

export function deleteOrphanStudents(state: HozorbanDatabaseState): HozorbanDatabaseState {
  const linkedStudentIds = new Set(state.courseStudents.map((cs) => cs.studentId));
  const students = state.students.filter((s) => linkedStudentIds.has(s.id));
  const validStudentIds = new Set(students.map((s) => s.id));
  const attendance = state.attendance.filter((a) => validStudentIds.has(a.studentId));
  return { ...state, students, attendance };
}

export function addCourseToState(
  state: HozorbanDatabaseState,
  input: {
    title: string;
    description: string;
    weekday: string;
    classTime: string;
    term?: string;
    maxAbsences?: number;
    credits?: number;
    degreeLevel?: Course['degreeLevel'];
    teachingLocation?: string;
  },
): { state: HozorbanDatabaseState; course: Course } {
  const course: Course = {
    id: nextId(state.courses),
    title: input.title,
    description: input.description,
    createdAt: Date.now(),
    isActive: true,
    weekday: input.weekday,
    classTime: input.classTime,
    term: input.term?.trim() || undefined,
    maxAbsences:
      typeof input.maxAbsences === 'number' && Number.isFinite(input.maxAbsences)
        ? Math.max(0, Math.floor(input.maxAbsences))
        : 3,
    credits:
      typeof input.credits === 'number' && Number.isFinite(input.credits) && input.credits > 0
        ? Math.max(1, Math.min(12, Math.round(input.credits)))
        : 3,
    degreeLevel: input.degreeLevel || 'bachelor',
    teachingLocation: input.teachingLocation?.trim() || undefined,
  };
  return {
    course,
    state: {
      ...state,
      courses: [...state.courses, course],
    },
  };
}

export function updateCourseInState(state: HozorbanDatabaseState, updated: Course): HozorbanDatabaseState {
  return {
    ...state,
    courses: state.courses.map((c) => (c.id === updated.id ? updated : c)),
  };
}

export function deleteCourseFromState(state: HozorbanDatabaseState, courseId: number): HozorbanDatabaseState {
  const sessionIds = new Set(state.sessions.filter((s) => s.courseId === courseId).map((s) => s.id));
  const next: HozorbanDatabaseState = {
    ...state,
    courses: state.courses.filter((c) => c.id !== courseId),
    courseStudents: state.courseStudents.filter((cs) => cs.courseId !== courseId),
    sessions: state.sessions.filter((s) => s.courseId !== courseId),
    attendance: state.attendance.filter((a) => !sessionIds.has(a.sessionId)),
  };
  return deleteOrphanStudents(next);
}

export function addOrLinkStudentToCourse(
  state: HozorbanDatabaseState,
  courseId: number,
  input: {
    studentNumber: string;
    firstName?: string;
    lastName?: string;
    fullName: string;
    phone: string;
    note?: string;
  },
  options?: { updateExisting?: boolean },
): { state: HozorbanDatabaseState; isNewStudent: boolean } {
  let students = state.students;
  let student = students.find((s) => s.studentNumber === input.studentNumber);
  let isNewStudent = false;

  const formattedFullName =
    input.lastName || input.firstName
      ? normalizePersianText(`${input.lastName ?? ''} ${input.firstName ?? ''}`)
      : normalizePersianText(input.fullName);

  if (!student) {
    isNewStudent = true;
    student = {
      id: nextId(students),
      studentNumber: input.studentNumber,
      firstName: input.firstName,
      lastName: input.lastName,
      fullName: formattedFullName,
      phone: input.phone,
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    };
    students = [...students, student];
  } else if (options?.updateExisting) {
    const updatedStudent: Student = {
      ...student,
      firstName: input.firstName ?? student.firstName,
      lastName: input.lastName ?? student.lastName,
      fullName: formattedFullName || student.fullName,
      phone: input.phone || student.phone,
      ...(input.note !== undefined ? { note: input.note.trim() || undefined } : {}),
    };
    student = updatedStudent;
    students = students.map((s) => (s.id === updatedStudent.id ? updatedStudent : s));
  }

  const existsRef = state.courseStudents.some(
    (cs) => cs.courseId === courseId && cs.studentId === student!.id,
  );
  const courseStudents = existsRef
    ? state.courseStudents
    : [...state.courseStudents, { courseId, studentId: student.id }];

  return {
    isNewStudent,
    state: {
      ...state,
      students,
      courseStudents,
    },
  };
}

export function swapCourseStudentsNameOrderState(
  state: HozorbanDatabaseState,
  courseId: number,
): HozorbanDatabaseState {
  const courseStudentIds = new Set(
    state.courseStudents.filter((cs) => cs.courseId === courseId).map((cs) => cs.studentId),
  );
  const students = state.students.map((s) => {
    if (!courseStudentIds.has(s.id)) return s;
    if (s.firstName && s.lastName) {
      const nextFirst = s.lastName;
      const nextLast = s.firstName;
      return {
        ...s,
        firstName: nextFirst,
        lastName: nextLast,
        fullName: normalizePersianText(`${nextLast} ${nextFirst}`),
      };
    }
    const words = normalizePersianText(s.fullName).split(/\s+/).filter(Boolean);
    if (words.length < 2) return s;
    // Assume current legacy order is "FirstName LastName..." -> move first word to end
    const first = words[0];
    const last = words.slice(1).join(' ');
    return {
      ...s,
      firstName: first,
      lastName: last,
      fullName: normalizePersianText(`${last} ${first}`),
    };
  });
  return { ...state, students };
}

export function removeStudentFromCourseState(
  state: HozorbanDatabaseState,
  courseId: number,
  studentId: number,
): HozorbanDatabaseState {
  const courseSessionIds = new Set(state.sessions.filter((s) => s.courseId === courseId).map((s) => s.id));
  const next: HozorbanDatabaseState = {
    ...state,
    courseStudents: state.courseStudents.filter(
      (cs) => !(cs.courseId === courseId && cs.studentId === studentId),
    ),
    attendance: state.attendance.filter(
      (a) => !(a.studentId === studentId && courseSessionIds.has(a.sessionId)),
    ),
  };
  return deleteOrphanStudents(next);
}

export function updateStudentInState(
  state: HozorbanDatabaseState,
  updated: Student,
): HozorbanDatabaseState {
  return {
    ...state,
    students: state.students.map((s) => (s.id === updated.id ? updated : s)),
  };
}

export function updateSessionInState(
  state: HozorbanDatabaseState,
  updated: ClassSession,
): HozorbanDatabaseState {
  return {
    ...state,
    sessions: state.sessions.map((s) => (s.id === updated.id ? updated : s)),
  };
}

export function deleteSessionFromState(
  state: HozorbanDatabaseState,
  sessionId: number,
): HozorbanDatabaseState {
  return {
    ...state,
    sessions: state.sessions.filter((s) => s.id !== sessionId),
    attendance: state.attendance.filter((a) => a.sessionId !== sessionId),
  };
}

export function saveSessionAndAttendance(
  state: HozorbanDatabaseState,
  sessionInput: ClassSession,
  records: Array<{
    studentId: number;
    status: AttendanceStatus;
    absenceType: AbsenceType;
    note: string;
    score?: number;
  }>,
): HozorbanDatabaseState {
  let sessions = state.sessions;
  let targetSessionId = sessionInput.id;
  const sessionType = sessionInput.sessionType ?? 'REGULAR';

  if (targetSessionId === 0) {
    const courseSessions = sessions.filter((s) => s.courseId === sessionInput.courseId);
    const maxNum = courseSessions.reduce((acc, s) => Math.max(acc, s.sessionNumber), 0);
    targetSessionId = nextId(sessions);
    const created: ClassSession = {
      ...sessionInput,
      id: targetSessionId,
      sessionNumber: maxNum + 1,
      sessionType,
    };
    sessions = [...sessions, created];
  } else {
    sessions = sessions.map((s) =>
      s.id === targetSessionId
        ? {
            ...s,
            dateMillis: sessionInput.dateMillis,
            note: sessionInput.note,
            sessionType,
          }
        : s,
    );
  }

  const remainingAttendance = state.attendance.filter((a) => a.sessionId !== targetSessionId);
  const newAttendance: AttendanceRecord[] = records.map((r) => ({
    sessionId: targetSessionId,
    studentId: r.studentId,
    status: r.status,
    absenceType: r.status === 'ABSENT' || r.status === 'LATE' ? r.absenceType : 'NONE',
    note: r.note,
    ...(typeof r.score === 'number' && r.score !== 0 ? { score: r.score } : {}),
  }));

  return {
    ...state,
    sessions,
    attendance: [...remainingAttendance, ...newAttendance],
  };
}

export function getCoursesSorted(state: HozorbanDatabaseState): Course[] {
  return [...state.courses].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
}

export function getStudentsForCourse(state: HozorbanDatabaseState, courseId: number): Student[] {
  if (!courseId) return [];
  const ids = new Set(state.courseStudents.filter((cs) => cs.courseId === courseId).map((cs) => cs.studentId));
  return state.students
    .filter((s) => ids.has(s.id))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
}

export function getSessionsForCourse(state: HozorbanDatabaseState, courseId: number): ClassSession[] {
  if (!courseId) return [];
  return state.sessions
    .filter((s) => s.courseId === courseId)
    .sort((a, b) => b.sessionNumber - a.sessionNumber);
}

export function getAttendanceForSession(
  state: HozorbanDatabaseState,
  sessionId: number,
): AttendanceRecord[] {
  return state.attendance.filter((a) => a.sessionId === sessionId);
}

export function getReportsForCourse(state: HozorbanDatabaseState, courseId: number): StudentReport[] {
  if (!courseId) return [];
  const students = getStudentsForCourse(state, courseId);
  const activeSessionIds = new Set(
    state.sessions
      .filter((s) => s.courseId === courseId && s.sessionType !== 'CANCELLED')
      .map((s) => s.id),
  );
  const courseAttendance = state.attendance.filter((a) => activeSessionIds.has(a.sessionId));

  return students.map((student) => {
    const records = courseAttendance.filter((a) => a.studentId === student.id);
    let presentCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let unexcusedCount = 0;
    let lateCount = 0;
    let totalScore = 0;

    for (const rec of records) {
      if (rec.status === 'PRESENT') presentCount++;
      else if (rec.status === 'ABSENT') {
        absentCount++;
        if (rec.absenceType === 'EXCUSED') excusedCount++;
        else if (rec.absenceType === 'UNEXCUSED') unexcusedCount++;
      } else if (rec.status === 'LATE') {
        lateCount++;
      }
      if (typeof rec.score === 'number' && Number.isFinite(rec.score)) {
        totalScore += rec.score;
      }
    }

    return {
      studentId: student.id,
      fullName: student.fullName,
      studentNumber: student.studentNumber,
      presentCount,
      absentCount,
      excusedCount,
      unexcusedCount,
      lateCount,
      totalScore,
    };
  });
}

export function getReportsForAllCourses(state: HozorbanDatabaseState): StudentReport[] {
  const activeSessionIds = new Set(
    state.sessions.filter((s) => s.sessionType !== 'CANCELLED').map((s) => s.id),
  );
  return [...state.students]
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'))
    .map((student) => {
      const records = state.attendance.filter(
        (a) => a.studentId === student.id && activeSessionIds.has(a.sessionId),
      );
      let presentCount = 0;
      let absentCount = 0;
      let excusedCount = 0;
      let unexcusedCount = 0;
      let lateCount = 0;
      let totalScore = 0;

      for (const rec of records) {
        if (rec.status === 'PRESENT') presentCount++;
        else if (rec.status === 'ABSENT') {
          absentCount++;
          if (rec.absenceType === 'EXCUSED') excusedCount++;
          else if (rec.absenceType === 'UNEXCUSED') unexcusedCount++;
        } else if (rec.status === 'LATE') {
          lateCount++;
        }
        if (typeof rec.score === 'number' && Number.isFinite(rec.score)) {
          totalScore += rec.score;
        }
      }

      return {
        studentId: student.id,
        fullName: student.fullName,
        studentNumber: student.studentNumber,
        presentCount,
        absentCount,
        excusedCount,
        unexcusedCount,
        lateCount,
        totalScore,
      };
    });
}

export function deleteStudentCompletelyState(
  state: HozorbanDatabaseState,
  studentId: number,
): HozorbanDatabaseState {
  return {
    ...state,
    students: state.students.filter((s) => s.id !== studentId),
    courseStudents: state.courseStudents.filter((cs) => cs.studentId !== studentId),
    attendance: state.attendance.filter((a) => a.studentId !== studentId),
  };
}

