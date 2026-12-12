import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import {
  JALALI_MONTHS,
  jalaliDaysInMonth,
  jalaliLabel,
  pad2,
  pad4,
  parseJalali,
  persianDate,
  toPersianDigits,
} from '../utils/persian';

interface DateFieldProps {
  label: string;
  value: string;
  onClick: () => void;
}

export const DateField: React.FC<DateFieldProps> = ({ label, value, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full h-[60px] px-3.5 rounded-[14px] border border-gray-300 bg-white hover:bg-[#F8FBF9] flex items-center gap-2.5 text-right transition-colors cursor-pointer"
  >
    <Calendar className="w-5 h-5 text-[#238653] shrink-0" />
    <div className="flex flex-col flex-1">
      <span className="text-[11px] text-gray-500">{label}</span>
      <span className="text-[16px] font-bold text-[#20252B]">{jalaliLabel(value)}</span>
    </div>
  </button>
);

interface DateWheelColumnProps {
  values: number[];
  selected: number;
  onSelect: (val: number) => void;
  formatLabel?: (val: number) => string;
}

const DateWheelColumn: React.FC<DateWheelColumnProps> = ({
  values,
  selected,
  onSelect,
  formatLabel,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const idx = Math.max(0, values.indexOf(selected));
    const itemHeight = 58;
    el.scrollTop = Math.max(0, (idx - 1) * itemHeight);
  }, []);

  return (
    <div
      ref={listRef}
      className="flex-1 h-[250px] overflow-y-auto flex flex-col gap-1.5 pl-0.5 pr-0.5"
    >
      {values.map((v) => {
        const isSelected = v === selected;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onSelect(v)}
            className={`w-full h-[52px] shrink-0 rounded-[12px] flex items-center justify-center text-[16px] transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[#CDE9D8] font-bold text-[#176B45]'
                : 'bg-[#F8FBF9] font-normal text-[#20252B] hover:bg-[#E1F2EB]'
            }`}
          >
            {formatLabel ? formatLabel(v) : toPersianDigits(v)}
          </button>
        );
      })}
    </div>
  );
};

interface JalaliDatePickerDialogProps {
  open: boolean;
  initial: string;
  onDismiss: () => void;
  onConfirm: (formatted: string) => void;
}

export const JalaliDatePickerDialog: React.FC<JalaliDatePickerDialogProps> = ({
  open,
  initial,
  onDismiss,
  onConfirm,
}) => {
  const today = useMemo(
    () => parseJalali(persianDate(Date.now())) ?? ([1405, 1, 1] as [number, number, number]),
    [],
  );
  const start = useMemo(() => parseJalali(initial) ?? today, [initial, today]);

  const [year, setYear] = useState(start[0]);
  const [month, setMonth] = useState(start[1]);
  const [day, setDay] = useState(start[2]);

  useEffect(() => {
    if (open) {
      const s = parseJalali(initial) ?? today;
      setYear(s[0]);
      setMonth(s[1]);
      setDay(s[2]);
    }
  }, [open, initial, today]);

  const years = useMemo(() => {
    const minY = Math.min(today[0] - 5, start[0]);
    const maxY = Math.max(today[0] + 10, start[0]);
    const arr: number[] = [];
    for (let y = minY; y <= maxY; y++) arr.push(y);
    return arr;
  }, [today, start]);

  const maxDay = useMemo(() => jalaliDaysInMonth(year, month), [year, month]);
  const days = useMemo(() => Array.from({ length: maxDay }, (_, i) => i + 1), [maxDay]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);

  useEffect(() => {
    if (day > maxDay) setDay(maxDay);
  }, [day, maxDay]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[380px] rounded-[28px] bg-[#EAF3EE] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center mb-4">
          <h3 className="text-[22px] font-bold text-[#20252B]">انتخاب تاریخ</h3>
          <p className="text-[14px] font-semibold text-[#238653] mt-0.5">
            {jalaliLabel(`${year}/${month}/${day}`)}
          </p>
        </div>

        <div className="flex gap-2 w-full">
          <DateWheelColumn values={years} selected={year} onSelect={setYear} />
          <DateWheelColumn
            values={months}
            selected={month}
            onSelect={setMonth}
            formatLabel={(m) => `${toPersianDigits(m)} · ${JALALI_MONTHS[m - 1]}`}
          />
          <DateWheelColumn values={days} selected={day} onSelect={setDay} />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2 rounded-xl text-[14px] font-medium text-[#176B45] hover:bg-black/5 cursor-pointer"
          >
            لغو
          </button>
          <button
            type="button"
            onClick={() => onConfirm(`${pad4(year)}/${pad2(month)}/${pad2(day)}`)}
            className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#238653] hover:bg-[#238653]/10 cursor-pointer"
          >
            تایید
          </button>
        </div>
      </div>
    </div>
  );
};
