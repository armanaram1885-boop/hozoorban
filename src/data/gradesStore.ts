import type { CourseGradebook, GradesState, GradeWeights } from '../types';

const GRADES_STORAGE_KEY = 'ostadyar_grades_v1';

export const DEFAULT_GRADE_WEIGHTS: GradeWeights = {
  attendance: 2,
  assignment: 3,
  midterm: 5,
  final: 10,
};

export function loadGradesState(): GradesState {
  try {
    const raw = localStorage.getItem(GRADES_STORAGE_KEY);
    if (!raw) return { courses: {} };
    const parsed = JSON.parse(raw) as Partial<GradesState>;
    if (!parsed || typeof parsed.courses !== 'object' || parsed.courses === null) {
      return { courses: {} };
    }
    return { courses: parsed.courses };
  } catch {
    return { courses: {} };
  }
}

export function saveGradesState(state: GradesState): void {
  localStorage.setItem(GRADES_STORAGE_KEY, JSON.stringify(state));
}

export function getCourseGradebook(state: GradesState, courseId: number): CourseGradebook {
  const existing = state.courses[courseId];
  if (existing) {
    return {
      weights: {
        attendance: Number.isFinite(existing.weights?.attendance)
          ? existing.weights.attendance
          : DEFAULT_GRADE_WEIGHTS.attendance,
        assignment: Number.isFinite(existing.weights?.assignment)
          ? existing.weights.assignment
          : DEFAULT_GRADE_WEIGHTS.assignment,
        midterm: Number.isFinite(existing.weights?.midterm)
          ? existing.weights.midterm
          : DEFAULT_GRADE_WEIGHTS.midterm,
        final: Number.isFinite(existing.weights?.final)
          ? existing.weights.final
          : DEFAULT_GRADE_WEIGHTS.final,
      },
      rows: existing.rows ?? {},
    };
  }
  return {
    weights: { ...DEFAULT_GRADE_WEIGHTS },
    rows: {},
  };
}

export function computeWeightedGrade(args: {
  attendanceRatio: number; // 0..1
  weights: GradeWeights;
  assignment?: number;
  midterm?: number;
  final?: number;
  bonus?: number;
}): {
  attendanceScore: number;
  total: number;
  maxPossible: number;
} {
  const { attendanceRatio, weights, assignment, midterm, final, bonus } = args;
  const clampedRatio = Math.max(0, Math.min(1, attendanceRatio));
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const attendanceScore = round2(clampedRatio * Math.max(0, weights.attendance));
  const assignVal = typeof assignment === 'number' && Number.isFinite(assignment) ? Math.max(0, Math.min(weights.assignment, assignment)) : 0;
  const midVal = typeof midterm === 'number' && Number.isFinite(midterm) ? Math.max(0, Math.min(weights.midterm, midterm)) : 0;
  const finVal = typeof final === 'number' && Number.isFinite(final) ? Math.max(0, Math.min(weights.final, final)) : 0;
  const bonusVal = typeof bonus === 'number' && Number.isFinite(bonus) ? bonus : 0;
  const maxPossible = round2(weights.attendance + weights.assignment + weights.midterm + weights.final);
  const rawTotal = attendanceScore + assignVal + midVal + finVal + bonusVal;
  const total = round2(Math.max(0, Math.min(Math.max(20, maxPossible), rawTotal)));
  return { attendanceScore, total, maxPossible };
}
