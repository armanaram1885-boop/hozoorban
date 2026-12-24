import type { ScheduleEventItem, ScheduleEventKind } from '../types';

const SCHEDULE_STORAGE_KEY = 'ostadyar_schedule_v1';

export const SCHEDULE_EVENT_KINDS: Array<{
  id: ScheduleEventKind;
  label: string;
  colorClass: string;
}> = [
  { id: 'exam', label: 'امتحان', colorClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30' },
  { id: 'defense', label: 'دفاع پایان‌نامه', colorClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30' },
  { id: 'meeting', label: 'جلسه', colorClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30' },
  { id: 'deadline', label: 'مهلت اداری', colorClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30' },
  { id: 'other', label: 'سایر', colorClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/50 dark:text-slate-200 dark:border-slate-600' },
];

export function loadScheduleEvents(): ScheduleEventItem[] {
  try {
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScheduleEventItem =>
        Boolean(item && typeof item.id === 'number' && typeof item.title === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveScheduleEvents(events: ScheduleEventItem[]): void {
  localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(events));
}

export function nextScheduleEventId(events: ScheduleEventItem[]): number {
  return events.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;
}
