import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, Clock, GraduationCap } from 'lucide-react';
import { normalizeDigits, pad2, toPersianDigits } from '../utils/persian';

export const COURSE_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
] as const;

function normalizeWeekdayMatch(value: string): string {
  return value.replace(/\u200c/g, '').replace(/\s+/g, '').trim();
}

interface PickerFieldProps {
  value: string;
  placeholder: string;
  onClick: () => void;
  icon: 'weekday' | 'time' | 'term';
}

export const SchedulePickerField: React.FC<PickerFieldProps> = ({
  value,
  placeholder,
  onClick,
  icon,
}) => {
  const hasValue = value.trim().length > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-3 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-[#F8FAFC] flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2 min-w-0">
        {icon === 'weekday' ? (
          <CalendarDays className="w-4 h-4 text-[#3955B2] shrink-0" />
        ) : icon === 'term' ? (
          <GraduationCap className="w-4 h-4 text-[#3955B2] shrink-0" />
        ) : (
          <Clock className="w-4 h-4 text-[#3955B2] shrink-0" />
        )}
        <span
          className={`text-[14px] truncate ${
            hasValue ? 'font-semibold text-[#1D2228]' : 'text-gray-400'
          }`}
        >
          {hasValue ? value : placeholder}
        </span>
      </div>
      <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
    </button>
  );
};

interface WeekdayPickerDialogProps {
  open: boolean;
  selected: string;
  onSelect: (weekday: string) => void;
  onDismiss: () => void;
}

export const WeekdayPickerDialog: React.FC<WeekdayPickerDialogProps> = ({
  open,
  selected,
  onSelect,
  onDismiss,
}) => {
  if (!open) return null;
  const normalizedSelected = normalizeWeekdayMatch(selected);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[340px] rounded-[24px] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-[17px] font-bold text-[#1D2228] text-center mb-3.5">
          انتخاب روز برگزاری
        </h3>

        <div className="flex flex-col gap-1.5">
          {COURSE_WEEKDAYS.map((day) => {
            const isSelected = normalizeWeekdayMatch(day) === normalizedSelected;
            return (
              <button
                key={day}
                type="button"
                onClick={() => {
                  onSelect(day);
                  onDismiss();
                }}
                className={`w-full px-4 py-2.5 rounded-xl flex items-center justify-between text-[14.5px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#DCE4FF] text-[#1D2B4F] font-bold'
                    : 'bg-[#F5F6F8] text-[#1D2228] font-medium hover:bg-[#EDF0F4]'
                }`}
              >
                <span>{day}</span>
                {isSelected && <Check className="w-4 h-4 text-[#1D2B4F]" />}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          {selected.trim() ? (
            <button
              type="button"
              onClick={() => {
                onSelect('');
                onDismiss();
              }}
              className="px-3 py-2 rounded-xl text-[13.5px] font-medium text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
            >
              پاک کردن
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};

interface TimeWheelColumnProps {
  values: number[];
  selected: number;
  onSelect: (val: number) => void;
  label: string;
}

const TimeWheelColumn: React.FC<TimeWheelColumnProps> = ({
  values,
  selected,
  onSelect,
  label,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const idx = Math.max(0, values.indexOf(selected));
    const itemHeight = 50;
    el.scrollTop = Math.max(0, (idx - 1) * itemHeight);
    // Scroll to initial selection on open only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center gap-1.5">
      <span className="text-[12px] font-semibold text-gray-500">{label}</span>
      <div
        ref={listRef}
        className="w-full h-[220px] overflow-y-auto flex flex-col gap-1.5 px-1"
      >
        {values.map((v) => {
          const isSelected = v === selected;
          return (
            <button
              key={v}
              type="button"
              onClick={() => onSelect(v)}
              className={`w-full h-[44px] shrink-0 rounded-[12px] flex items-center justify-center text-[16px] transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#DCE4FF] font-bold text-[#1D2B4F]'
                  : 'bg-[#F5F6F8] font-medium text-[#1D2228] hover:bg-[#EDF0F4]'
              }`}
            >
              {toPersianDigits(pad2(v))}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const ALLOWED_MINUTES = [0, 15, 30, 45] as const;

function parseInitialTime(value: string): [number, number] {
  const norm = normalizeDigits(value).trim();
  const match = norm.match(/^(\d{1,2})\s*[:：]\s*(\d{1,2})$/);
  if (match) {
    const h = Number.parseInt(match[1], 10);
    const m = Number.parseInt(match[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const snappedMinute = m < 8 ? 0 : m < 23 ? 15 : m < 38 ? 30 : 45;
      return [h, snappedMinute];
    }
  }
  return [8, 0];
}

interface TimePickerDialogProps {
  open: boolean;
  initial: string;
  onDismiss: () => void;
  onConfirm: (formatted: string) => void;
}

export const TimePickerDialog: React.FC<TimePickerDialogProps> = ({
  open,
  initial,
  onDismiss,
  onConfirm,
}) => {
  const [hour, setHour] = useState(8);
  const [minute, setMinute] = useState<number>(15);

  useEffect(() => {
    if (open) {
      const [h, m] = parseInitialTime(initial);
      setHour(h);
      setMinute(m);
    }
  }, [open, initial]);

  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const minutes = useMemo(() => [...ALLOWED_MINUTES], []);

  if (!open) return null;

  const formattedPreview = `${toPersianDigits(pad2(hour))}:${toPersianDigits(pad2(minute))}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[340px] rounded-[26px] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center mb-4">
          <h3 className="text-[18px] font-bold text-[#1D2228]">انتخاب ساعت برگزاری</h3>
          <span
            dir="ltr"
            className="mt-1.5 px-4 py-1 rounded-full bg-[#DCE4FF] text-[#1D2B4F] text-[17px] font-bold tracking-wide"
          >
            {formattedPreview}
          </span>
        </div>

        <div dir="ltr" className="flex items-center gap-2.5 w-full">
          <TimeWheelColumn values={hours} selected={hour} onSelect={setHour} label="ساعت" />
          <span className="text-[20px] font-bold text-gray-400 pt-5">:</span>
          <TimeWheelColumn values={minutes} selected={minute} onSelect={setMinute} label="دقیقه" />
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          {initial.trim() ? (
            <button
              type="button"
              onClick={() => {
                onConfirm('');
                onDismiss();
              }}
              className="px-3 py-2 rounded-xl text-[13.5px] font-medium text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
            >
              پاک کردن
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDismiss}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              لغو
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(formattedPreview);
                onDismiss();
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
            >
              تایید
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const COURSE_SEMESTERS = ['نیمسال اول', 'نیمسال دوم'] as const;
const TERM_START_YEAR = 1405;
const TERM_END_YEAR = 1415;

function parseInitialTerm(value: string): [string, number] {
  const norm = normalizeDigits(value).trim();
  const semester = norm.includes('دوم') ? 'نیمسال دوم' : 'نیمسال اول';
  const yearMatch = norm.match(/\b(14\d{2})\b/);
  if (yearMatch) {
    const parsedYear = Number.parseInt(yearMatch[1], 10);
    if (parsedYear >= TERM_START_YEAR && parsedYear <= TERM_END_YEAR) {
      return [semester, parsedYear];
    }
  }
  return [semester, TERM_START_YEAR];
}

interface TermPickerDialogProps {
  open: boolean;
  initial: string;
  onDismiss: () => void;
  onConfirm: (formatted: string) => void;
}

export const TermPickerDialog: React.FC<TermPickerDialogProps> = ({
  open,
  initial,
  onDismiss,
  onConfirm,
}) => {
  const [semester, setSemester] = useState<string>(COURSE_SEMESTERS[0]);
  const [year, setYear] = useState<number>(TERM_START_YEAR);
  const yearListRef = useRef<HTMLDivElement>(null);

  const years = useMemo(
    () =>
      Array.from(
        { length: TERM_END_YEAR - TERM_START_YEAR + 1 },
        (_, i) => TERM_START_YEAR + i,
      ),
    [],
  );

  useEffect(() => {
    if (open) {
      const [s, y] = parseInitialTerm(initial);
      setSemester(s);
      setYear(y);
      requestAnimationFrame(() => {
        const el = yearListRef.current;
        if (!el) return;
        const idx = Math.max(0, years.indexOf(y));
        el.scrollTop = Math.max(0, (idx - 1) * 50);
      });
    }
  }, [open, initial, years]);

  if (!open) return null;

  const formattedPreview = `${semester} ${toPersianDigits(year)}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[340px] rounded-[26px] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center mb-4">
          <h3 className="text-[18px] font-bold text-[#1D2228]">انتخاب ترم تحصیلی</h3>
          <span className="mt-1.5 px-4 py-1 rounded-full bg-[#DCE4FF] text-[#1D2B4F] text-[15.5px] font-bold">
            {formattedPreview}
          </span>
        </div>

        <div dir="rtl" className="flex items-start gap-2.5 w-full">
          {/* Semester column */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <span className="text-[12px] font-semibold text-gray-500">نیمسال</span>
            <div className="w-full h-[220px] flex flex-col justify-center gap-2 px-1">
              {COURSE_SEMESTERS.map((item) => {
                const isSelected = item === semester;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSemester(item)}
                    className={`w-full h-[52px] shrink-0 rounded-[12px] flex items-center justify-center gap-1.5 text-[14.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#DCE4FF] font-bold text-[#1D2B4F]'
                        : 'bg-[#F5F6F8] font-medium text-[#1D2228] hover:bg-[#EDF0F4]'
                    }`}
                  >
                    <span>{item}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#1D2B4F] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-px h-[200px] bg-slate-200/80 self-end mb-2" />

          {/* Year column (1405 to 1415) */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <span className="text-[12px] font-semibold text-gray-500">سال تحصیلی</span>
            <div
              ref={yearListRef}
              className="w-full h-[220px] overflow-y-auto flex flex-col gap-1.5 px-1"
            >
              {years.map((y) => {
                const isSelected = y === year;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYear(y)}
                    className={`w-full h-[44px] shrink-0 rounded-[12px] flex items-center justify-center text-[15.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#DCE4FF] font-bold text-[#1D2B4F]'
                        : 'bg-[#F5F6F8] font-medium text-[#1D2228] hover:bg-[#EDF0F4]'
                    }`}
                  >
                    {toPersianDigits(y)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          {initial.trim() ? (
            <button
              type="button"
              onClick={() => {
                onConfirm('');
                onDismiss();
              }}
              className="px-3 py-2 rounded-xl text-[13.5px] font-medium text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
            >
              پاک کردن
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDismiss}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              لغو
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(formattedPreview);
                onDismiss();
              }}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
            >
              تایید
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
