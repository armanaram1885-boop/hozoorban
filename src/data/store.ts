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

const STORAGE_KEY = 'hozorban_db_v1';

const emptyState = (): HozorbanDatabaseState => ({
  courses: [],
  students: [],
  courseStudents: [],
  sessions: [],
  attendance: [],
});

export function loadDatabase(): HozorbanDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<HozorbanDatabaseState>;
    return {
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      courseStudents: Array.isArray(parsed.courseStudents) ? parsed.courseStudents : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
    };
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
  input: { title: string; description: string; weekday: string; classTime: string },
): { state: HozorbanDatabaseState; course: Course } {
  const course: Course = {
    id: nextId(state.courses),
    title: input.title,
    description: input.description,
    createdAt: Date.now(),
    isActive: true,
    weekday: input.weekday,
    classTime: input.classTime,
  };
  return {
    course,
    state: {
      ...state,
      courses: [course, ...state.courses],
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
  input: { studentNumber: string; fullName: string; phone: string },
): { state: HozorbanDatabaseState; isNewStudent: boolean } {
  let students = state.students;
  let student = students.find((s) => s.studentNumber === input.studentNumber);
  let isNewStudent = false;

  if (!student) {
    isNewStudent = true;
    student = {
      id: nextId(students),
      studentNumber: input.studentNumber,
      fullName: input.fullName,
      phone: input.phone,
    };
    students = [...students, student];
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
  }>,
): HozorbanDatabaseState {
  let sessions = state.sessions;
  let targetSessionId = sessionInput.id;

  if (targetSessionId === 0) {
    const courseSessions = sessions.filter((s) => s.courseId === sessionInput.courseId);
    const maxNum = courseSessions.reduce((acc, s) => Math.max(acc, s.sessionNumber), 0);
    targetSessionId = nextId(sessions);
    const created: ClassSession = {
      ...sessionInput,
      id: targetSessionId,
      sessionNumber: maxNum + 1,
    };
    sessions = [...sessions, created];
  }

  const remainingAttendance = state.attendance.filter((a) => a.sessionId !== targetSessionId);
  const newAttendance: AttendanceRecord[] = records.map((r) => ({
    sessionId: targetSessionId,
    studentId: r.studentId,
    status: r.status,
    absenceType: r.status === 'ABSENT' ? r.absenceType : 'NONE',
    note: r.note,
  }));

  return {
    ...state,
    sessions,
    attendance: [...remainingAttendance, ...newAttendance],
  };
}

export function getCoursesSorted(state: HozorbanDatabaseState): Course[] {
  return [...state.courses].sort((a, b) => b.createdAt - a.createdAt);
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
  const sessionIds = new Set(state.sessions.filter((s) => s.courseId === courseId).map((s) => s.id));
  const courseAttendance = state.attendance.filter((a) => sessionIds.has(a.sessionId));

  return students.map((student) => {
    const records = courseAttendance.filter((a) => a.studentId === student.id);
    let presentCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let unexcusedCount = 0;
    let lateCount = 0;

    for (const rec of records) {
      if (rec.status === 'PRESENT') presentCount++;
      else if (rec.status === 'ABSENT') {
        absentCount++;
        if (rec.absenceType === 'EXCUSED') excusedCount++;
        else if (rec.absenceType === 'UNEXCUSED') unexcusedCount++;
      } else if (rec.status === 'LATE') {
        lateCount++;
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
    };
  });
}

export function getReportsForAllCourses(state: HozorbanDatabaseState): StudentReport[] {
  return [...state.students]
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'))
    .map((student) => {
      const records = state.attendance.filter((a) => a.studentId === student.id);
      let presentCount = 0;
      let absentCount = 0;
      let excusedCount = 0;
      let unexcusedCount = 0;
      let lateCount = 0;

      for (const rec of records) {
        if (rec.status === 'PRESENT') presentCount++;
        else if (rec.status === 'ABSENT') {
          absentCount++;
          if (rec.absenceType === 'EXCUSED') excusedCount++;
          else if (rec.absenceType === 'UNEXCUSED') unexcusedCount++;
        } else if (rec.status === 'LATE') {
          lateCount++;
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

