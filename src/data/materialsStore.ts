import type { CourseMaterialItem, MaterialsState, QuestionBankItem } from '../types';

const MATERIALS_STORAGE_KEY = 'ostadyar_materials_v1';

const EMPTY_STATE: MaterialsState = {
  materials: [],
  questions: [],
};

export function loadMaterialsState(): MaterialsState {
  if (typeof localStorage === 'undefined') return EMPTY_STATE;
  try {
    const raw = localStorage.getItem(MATERIALS_STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<MaterialsState>;
    return {
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      examHeaderDataUrl:
        typeof parsed.examHeaderDataUrl === 'string' && parsed.examHeaderDataUrl.startsWith('data:image/')
          ? parsed.examHeaderDataUrl
          : undefined,
      examHeaderName:
        typeof parsed.examHeaderName === 'string' ? parsed.examHeaderName : undefined,
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function saveMaterialsState(state: MaterialsState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function nextMaterialId(items: Array<{ id: number }>): number {
  let max = 0;
  for (const item of items) {
    if (item.id > max) max = item.id;
  }
  return max + 1;
}

export function upsertMaterial(
  state: MaterialsState,
  item: Omit<CourseMaterialItem, 'id' | 'createdAt'> & { id?: number; createdAt?: number },
): MaterialsState {
  if (item.id && state.materials.some((m) => m.id === item.id)) {
    return {
      ...state,
      materials: state.materials.map((m) =>
        m.id === item.id ? { ...m, ...item, id: m.id, createdAt: m.createdAt } : m,
      ),
    };
  }
  const created: CourseMaterialItem = {
    ...item,
    id: nextMaterialId(state.materials),
    createdAt: Date.now(),
  };
  return {
    ...state,
    materials: [created, ...state.materials],
  };
}

export function deleteMaterial(state: MaterialsState, id: number): MaterialsState {
  return {
    ...state,
    materials: state.materials.filter((m) => m.id !== id),
  };
}

export function upsertQuestion(
  state: MaterialsState,
  item: Omit<QuestionBankItem, 'id' | 'createdAt'> & { id?: number; createdAt?: number },
): MaterialsState {
  if (item.id && state.questions.some((q) => q.id === item.id)) {
    return {
      ...state,
      questions: state.questions.map((q) =>
        q.id === item.id ? { ...q, ...item, id: q.id, createdAt: q.createdAt } : q,
      ),
    };
  }
  const created: QuestionBankItem = {
    ...item,
    id: nextMaterialId(state.questions),
    createdAt: Date.now(),
  };
  return {
    ...state,
    questions: [created, ...state.questions],
  };
}

export function deleteQuestion(state: MaterialsState, id: number): MaterialsState {
  return {
    ...state,
    questions: state.questions.filter((q) => q.id !== id),
  };
}

export type ExamScoringMode = 'equal' | 'perQuestion' | 'bank';

export interface DrawnExamQuestion {
  question: QuestionBankItem;
  points: number;
}

function roundToTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function distributeEqualPoints(count: number, total: number): number[] {
  if (count <= 0) return [];
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  if (safeTotal === 0) return Array(count).fill(0);

  // Try clean quarter-point distribution first when possible
  const rawEach = safeTotal / count;
  const quarterEach = Math.floor(rawEach * 4) / 4;
  const remainderQuarter = Math.round((safeTotal - quarterEach * count) * 4);
  if (
    quarterEach > 0 &&
    Math.abs(safeTotal * 4 - Math.round(safeTotal * 4)) < 1e-6 &&
    remainderQuarter >= 0 &&
    remainderQuarter <= count
  ) {
    return Array.from({ length: count }, (_, idx) =>
      roundToTwo(idx >= count - remainderQuarter ? quarterEach + 0.25 : quarterEach),
    );
  }

  // Fallback to exact 2-decimal split with rounding adjustment on the final item
  const base = roundToTwo(Math.floor((safeTotal / count) * 100) / 100);
  const result = Array<number>(count).fill(base);
  const used = roundToTwo(base * (count - 1));
  result[count - 1] = Math.max(0, roundToTwo(safeTotal - used));
  return result;
}

export function pickRandomExamQuestions(
  pool: QuestionBankItem[],
  count: number,
  options: {
    scoringMode: ExamScoringMode;
    totalPoints: number;
    perQuestionPoints: number;
  },
): DrawnExamQuestion[] {
  const safeCount = Math.max(0, Math.min(count, pool.length));
  if (safeCount === 0) return [];
  const picked = shuffleArray(pool).slice(0, safeCount);
  const equalShares =
    options.scoringMode === 'equal'
      ? distributeEqualPoints(safeCount, options.totalPoints)
      : [];

  return picked.map((question, idx) => {
    let pts = 0;
    if (options.scoringMode === 'equal') {
      pts = equalShares[idx] ?? 0;
    } else if (options.scoringMode === 'perQuestion') {
      pts =
        Number.isFinite(options.perQuestionPoints) && options.perQuestionPoints >= 0
          ? roundToTwo(options.perQuestionPoints)
          : 0;
    } else {
      pts =
        typeof question.points === 'number' && Number.isFinite(question.points) && question.points >= 0
          ? roundToTwo(question.points)
          : 0;
    }
    return { question, points: pts };
  });
}

export function pickReplacementQuestion(
  pool: QuestionBankItem[],
  usedIds: Set<number>,
): QuestionBankItem | null {
  const candidates = pool.filter((q) => !usedIds.has(q.id));
  if (candidates.length === 0) return null;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? null;
}
