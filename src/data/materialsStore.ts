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
