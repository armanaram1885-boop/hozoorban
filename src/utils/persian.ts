export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

/** ارقام فارسی و عربی را به ارقام لاتین تبدیل می‌کند. */
export function normalizeDigits(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x06f0 && code <= 0x06f9) {
      out += String.fromCharCode(0x0030 + (code - 0x06f0));
    } else if (code >= 0x0660 && code <= 0x0669) {
      out += String.fromCharCode(0x0030 + (code - 0x0660));
    } else {
      out += value[i];
    }
  }
  return out;
}

/** ارقام لاتین را به ارقام فارسی تبدیل می‌کند. */
export function toPersianDigits(value: string | number): string {
  const str = String(value);
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch >= '0' && ch <= '9') {
      out += String.fromCharCode(0x06f0 + (ch.charCodeAt(0) - 0x0030));
    } else {
      out += ch;
    }
  }
  return out;
}

/** یکسان‌سازی «ي/ك» عربی، حذف نویسه‌های جهت‌نما و فاصله‌های اضافه. */
export function normalizePersianText(value: string): string {
  return value
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200F/g, '')
    .replace(/\u200E/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return [jy, jm, jd];
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const jy2 = jy + 1595;
  let days =
    -355668 +
    365 * jy2 +
    Math.floor(jy2 / 33) * 8 +
    Math.floor(((jy2 % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  while (gm < 13 && gd > salA[gm]) {
    gd -= salA[gm];
    gm++;
  }
  return [gy, gm, gd];
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function persianDate(millis: number): string {
  const d = new Date(millis);
  const [jy, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${pad4(jy)}/${pad2(jm)}/${pad2(jd)}`;
}

export function parseJalali(value: string): [number, number, number] | null {
  const parts = normalizeDigits(value)
    .trim()
    .split(/[\/\-.]/)
    .map((p) => Number.parseInt(p.trim(), 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return [y, m, d];
}

export function jalaliDaysInMonth(year: number, month: number): number {
  if (month >= 1 && month <= 6) return 31;
  if (month >= 7 && month <= 11) return 30;
  if (month === 12) {
    const [gy, gm, gd] = jalaliToGregorian(year, 12, 30);
    const [ry, rm, rd] = gregorianToJalali(gy, gm, gd);
    return ry === year && rm === 12 && rd === 30 ? 30 : 29;
  }
  return 30;
}

/** تاریخ شمسی را به میلی‌ثانیه تبدیل می‌کند؛ تاریخ‌های ناموجود null برمی‌گردانند. */
export function jalaliToMillis(value: string): number | null {
  const parsed = parseJalali(value);
  if (!parsed) return null;
  const [y, m, d] = parsed;
  if (y < 1300 || y > 1500) return null;
  if (d > jalaliDaysInMonth(y, m)) return null;
  const [gy, gm, gd] = jalaliToGregorian(y, m, d);
  const date = new Date(gy, gm - 1, gd, 12, 0, 0, 0);
  const [ry, rm, rd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  if (ry !== y || rm !== m || rd !== d) return null;
  return date.getTime();
}

/** مثلاً «۲۰ آذر ۱۴۰۵» */
export function jalaliLabel(value: string): string {
  const parsed = parseJalali(value);
  if (!parsed) return value;
  const [y, m, d] = parsed;
  return `${toPersianDigits(d)} ${JALALI_MONTHS[m - 1]} ${toPersianDigits(y)}`;
}

const PERSIAN_WEEKDAYS = [
  'یک‌شنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
] as const;

export function persianFullDate(millis: number): string {
  const d = new Date(millis);
  const weekday = PERSIAN_WEEKDAYS[d.getDay()];
  const [jy, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${weekday}، ${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
}

export function persianDayMonth(millis: number): { day: string; month: string } {
  const d = new Date(millis);
  const [, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return {
    day: toPersianDigits(jd),
    month: JALALI_MONTHS[jm - 1],
  };
}

export function formatCourseSchedule(
  course: { weekday?: string; classTime?: string } | null | undefined,
): string {
  if (!course) return '';
  const day = normalizePersianText(course.weekday ?? '');
  const time = normalizePersianText(course.classTime ?? '');
  if (day && time) {
    return `${day} ساعت ${toPersianDigits(time)}`;
  }
  if (time) {
    return `ساعت ${toPersianDigits(time)}`;
  }
  return day;
}

export function formatCourseWithSchedule(
  course: { title: string; weekday?: string; classTime?: string } | null | undefined,
): string {
  if (!course) return 'حضوربان';
  const sched = formatCourseSchedule(course);
  return sched ? `${course.title} (${sched})` : course.title;
}

