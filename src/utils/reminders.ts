import { Course } from '../types';
import { normalizeDigits, normalizePersianText } from './persian';

const JS_DAY_TO_PERSIAN: Record<number, string> = {
  0: 'یکشنبه',
  1: 'دوشنبه',
  2: 'سه‌شنبه',
  3: 'چهارشنبه',
  4: 'پنجشنبه',
  5: 'جمعه',
  6: 'شنبه',
};

function normalizeWeekdayToken(raw: string): string {
  return normalizePersianText(raw)
    .replace(/\u200c/g, '')
    .replace(/\s+/g, '');
}

function parseTimeToMinutes(raw: string): number | null {
  const cleaned = normalizeDigits(raw).trim();
  const match = cleaned.match(/(\d{1,2})\s*[:：.]\s*(\d{1,2})/);
  if (!match) return null;
  const hour = Number.parseInt(match[1], 10);
  const minute = Number.parseInt(match[2], 10);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

export interface UpcomingClassInfo {
  course: Course;
  minutesUntil: number; // negative means started recently (within 30m)
  isOngoingSoon: boolean;
}

export function getUpcomingClassToday(
  courses: Course[],
  now: Date = new Date(),
  minutesBefore = 15,
): UpcomingClassInfo | null {
  const todayToken = normalizeWeekdayToken(JS_DAY_TO_PERSIAN[now.getDay()] ?? '');
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let best: UpcomingClassInfo | null = null;

  for (const course of courses) {
    if (!course.isActive) continue;
    const courseDayToken = normalizeWeekdayToken(course.weekday);
    if (!courseDayToken || !courseDayToken.includes(todayToken)) continue;
    const classMinutes = parseTimeToMinutes(course.classTime);
    if (classMinutes === null) continue;

    const diff = classMinutes - nowMinutes;
    // Show banner from max(minutesBefore, 60) mins before up to 20 mins after start
    const windowBefore = Math.max(minutesBefore, 60);
    if (diff >= -20 && diff <= windowBefore) {
      if (!best || Math.abs(diff) < Math.abs(best.minutesUntil)) {
        best = {
          course,
          minutesUntil: diff,
          isOngoingSoon: diff <= minutesBefore,
        };
      }
    }
  }

  return best;
}

export function getTodayCourses(courses: Course[], now: Date = new Date()): Course[] {
  const todayToken = normalizeWeekdayToken(JS_DAY_TO_PERSIAN[now.getDay()] ?? '');
  return courses
    .filter(
      (c) =>
        c.isActive &&
        Boolean(c.weekday.trim()) &&
        normalizeWeekdayToken(c.weekday).includes(todayToken),
    )
    .sort((a, b) => (parseTimeToMinutes(a.classTime) ?? 9999) - (parseTimeToMinutes(b.classTime) ?? 9999));
}

export async function requestReminderNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}

export function maybeNotifyUpcomingClass(
  info: UpcomingClassInfo,
  minutesBefore: number,
): void {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }
  if (info.minutesUntil > minutesBefore || info.minutesUntil < -5) return;

  const todayKey = new Date().toISOString().slice(0, 10);
  const storageKey = `hozorban_notified_${todayKey}_${info.course.id}`;
  if (localStorage.getItem(storageKey) === '1') return;

  localStorage.setItem(storageKey, '1');
  try {
    const body =
      info.minutesUntil <= 0
        ? `کلاس «${info.course.title}» در حال شروع است (${info.course.classTime}).`
        : `کلاس «${info.course.title}» تا ${info.minutesUntil} دقیقه دیگر (${info.course.classTime}) شروع می‌شود.`;
    new Notification('یادآور حضوربان', {
      body,
      icon: '/pwa-192x192.png',
      tag: `hozorban-class-${info.course.id}`,
    });
  } catch {
    // ignore if browser blocks constructor
  }
}
