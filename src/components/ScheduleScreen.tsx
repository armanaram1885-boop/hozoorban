import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Clock,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Course, ScheduleEventItem, ScheduleEventKind } from '../types';
import { getPromotionWindow } from '../data/pointsStore';
import { nextScheduleEventId, SCHEDULE_EVENT_KINDS } from '../data/scheduleStore';
import { jalaliLabel, jalaliToMillis, persianDate, toPersianDigits } from '../utils/persian';
import { ModalDialog } from './CommonUI';
import { JalaliDatePickerDialog } from './JalaliDatePicker';

interface ScheduleScreenProps {
  courses: Course[];
  events: ScheduleEventItem[];
  promotionDate?: string;
  onChangeEvents: (next: ScheduleEventItem[]) => void;
  onOpenCourse: (courseId: number) => void;
  onNotify: (msg: string) => void;
}

const WEEKDAYS_ORDER = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

export const ScheduleScreen: React.FC<ScheduleScreenProps> = ({
  courses,
  events,
  promotionDate,
  onChangeEvents,
  onOpenCourse,
  onNotify,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [kind, setKind] = useState<ScheduleEventKind>('exam');
  const [title, setTitle] = useState('');
  const [dateMillis, setDateMillis] = useState(() => Date.now());
  const [time, setTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [courseId, setCourseId] = useState<string>('');
  const [note, setNote] = useState('');

  const promotionWindow = getPromotionWindow(promotionDate);
  const daysToPromotionEnd = useMemo(() => {
    if (!promotionWindow) return null;
    const endMs = jalaliToMillis(promotionWindow.endDate);
    if (endMs === null) return null;
    const diff = Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000));
    return diff;
  }, [promotionWindow]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isActive),
    [courses],
  );

  const groupedByDay = useMemo(() => {
    const map = new Map<string, Course[]>();
    for (const day of WEEKDAYS_ORDER) map.set(day, []);
    for (const c of activeCourses) {
      const normalized = (c.weekday || '').replace('ي', 'ی').replace('سه شنبه', 'سه‌شنبه').trim();
      const matched = WEEKDAYS_ORDER.find((d) => normalized.includes(d)) ?? 'شنبه';
      map.get(matched)?.push(c);
    }
    return WEEKDAYS_ORDER.map((day) => ({
      day,
      courses: (map.get(day) ?? []).sort((a, b) => (a.classTime || '').localeCompare(b.classTime || '')),
    })).filter((g) => g.courses.length > 0);
  }, [activeCourses]);

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.dateMillis - b.dateMillis),
    [events],
  );

  const saveEvent = () => {
    if (!title.trim()) {
      onNotify('لطفاً عنوان رویداد را وارد کنید.');
      return;
    }
    const newItem: ScheduleEventItem = {
      id: nextScheduleEventId(events),
      kind,
      title: title.trim(),
      dateMillis,
      time: time.trim() || undefined,
      location: location.trim() || undefined,
      courseId: courseId ? Number(courseId) : undefined,
      note: note.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeEvents([newItem, ...events]);
    setShowAdd(false);
    setTitle('');
    setLocation('');
    setNote('');
    setCourseId('');
    onNotify('رویداد در برنامه ثبت شد.');
  };

  const deleteEvent = (id: number) => {
    onChangeEvents(events.filter((e) => e.id !== id));
    onNotify('رویداد حذف شد.');
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-2 pb-28 gap-3.5">
      {/* Promotion Year Countdown */}
      {promotionWindow && daysToPromotionEnd !== null && (
        <div className="rounded-[20px] bg-gradient-to-bl from-[var(--hb-primary)] to-[var(--hb-hero-bg)] text-white p-4 shadow-[0_10px_24px_-8px_rgba(15,23,42,0.2)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11.5px] text-white/80 font-medium">
              شمارش معکوس پایان سال ترفیع جاری
            </p>
            <p className="text-[14px] font-bold mt-0.5 truncate">
              {promotionWindow.startLabel} تا {promotionWindow.endLabel}
            </p>
          </div>
          <div className="shrink-0 text-center bg-white/15 border border-white/20 rounded-[14px] px-3 py-1.5 min-w-[74px]">
            <span className="block text-[20px] font-extrabold leading-none tabular-nums">
              {daysToPromotionEnd >= 0 ? toPersianDigits(daysToPromotionEnd) : '۰'}
            </span>
            <span className="block text-[10px] text-white/80 mt-1 leading-none">
              {daysToPromotionEnd >= 0 ? 'روز مانده' : 'پایان‌یافته'}
            </span>
          </div>
        </div>
      )}

      {/* Weekly Timetable from active courses */}
      <section className="rounded-[22px] bg-white dark:bg-slate-800 border border-[var(--hb-soft-border)] p-3.5 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15px] font-extrabold text-[#0F172A] flex items-center gap-2">
            <CalendarClock className="w-4.5 h-4.5 text-[var(--hb-primary)]" />
            برنامه هفتگی تدریس
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {toPersianDigits(activeCourses.length)} کلاس فعال
          </span>
        </div>

        {groupedByDay.length === 0 ? (
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400 text-center py-5">
            هنوز کلاس فعالی در حضوربان ثبت نشده است.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {groupedByDay.map((group) => (
              <div key={group.day} className="rounded-[14px] bg-[var(--hb-soft-4)] dark:bg-slate-900/50 border border-[var(--hb-soft-border)]/70 p-2.5">
                <p className="text-[12px] font-extrabold text-[var(--hb-primary-text)] mb-1.5">
                  {group.day}
                </p>
                <div className="flex flex-col gap-1.5">
                  {group.courses.map((course) => (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => onOpenCourse(course.id)}
                      className="w-full text-right flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 hover:border-[var(--hb-soft-ring)] transition cursor-pointer"
                    >
                      <span className="text-[13px] font-bold text-[#0F172A] truncate">
                        {course.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--hb-primary-text)] tabular-nums shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        {course.classTime ? toPersianDigits(course.classTime) : 'نامشخص'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Custom Events / Exams / Defenses */}
      <section className="rounded-[22px] bg-white dark:bg-slate-800 border border-[var(--hb-soft-border)] p-3.5 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15px] font-extrabold text-[#0F172A] flex items-center gap-2">
            <Calendar className="w-4.5 h-4.5 text-[var(--hb-primary)]" />
            امتحانات، دفاع‌ها و یادآورها
          </h2>
          <button
            type="button"
            onClick={() => {
              setDateMillis(Date.now());
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] bg-[var(--hb-primary)] text-white text-[11.5px] font-bold cursor-pointer hover:bg-[var(--hb-primary-dark)] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            رویداد جدید
          </button>
        </div>

        {sortedEvents.length === 0 ? (
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400 text-center py-5">
            رویدادی ثبت نشده است. تاریخ امتحانات، جلسات دفاع یا مهلت‌های مهم را اضافه کنید.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {sortedEvents.map((ev) => {
              const meta = SCHEDULE_EVENT_KINDS.find((k) => k.id === ev.kind) ?? SCHEDULE_EVENT_KINDS[4];
              const diffDays = Math.ceil((ev.dateMillis - Date.now()) / (24 * 60 * 60 * 1000));
              const relLabel =
                diffDays === 0
                  ? 'امروز'
                  : diffDays > 0
                    ? `${toPersianDigits(diffDays)} روز دیگر`
                    : 'گذشته';
              return (
                <div
                  key={ev.id}
                  className="rounded-[14px] border border-slate-100 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/50 p-3 flex items-start justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border ${meta.colorClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {jalaliLabel(persianDate(ev.dateMillis))} · {relLabel}
                      </span>
                    </div>
                    <p className="text-[13.5px] font-bold text-[#0F172A] mt-1">
                      {ev.title}
                    </p>
                    <div className="flex items-center gap-3 text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 flex-wrap tabular-nums">
                      {ev.time && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {toPersianDigits(ev.time)}
                        </span>
                      )}
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {ev.location}
                        </span>
                      )}
                    </div>
                    {ev.note && (
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">
                        {ev.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="حذف رویداد"
                    onClick={() => deleteEvent(ev.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ModalDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="ثبت رویداد جدید"
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-xl text-[13.5px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveEvent}
              className="px-5 py-2 rounded-xl text-[13.5px] font-bold bg-[var(--hb-primary)] text-white hover:bg-[var(--hb-primary-dark)] cursor-pointer"
            >
              ذخیره
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-1.5">
            {SCHEDULE_EVENT_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id)}
                className={`py-2 px-1 rounded-xl text-[11.5px] font-bold border transition cursor-pointer ${
                  kind === k.id
                    ? 'bg-[var(--hb-primary)] text-white border-[var(--hb-primary)]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان (مثلاً: امتحان پایان‌ترم اخلاق اسلامی)"
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-[13.5px] outline-none focus:border-[var(--hb-primary)]"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowDatePicker(true)}
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-right flex items-center justify-between text-[13px] font-semibold cursor-pointer"
            >
              <span className="truncate tabular-nums">{jalaliLabel(persianDate(dateMillis))}</span>
              <Calendar className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
            </button>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-[13px] tabular-nums outline-none focus:border-[var(--hb-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="مکان / کلاس (اختیاری)"
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-[13px] outline-none focus:border-[var(--hb-primary)]"
            />
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-[13px] outline-none focus:border-[var(--hb-primary)] truncate"
            >
              <option value="">ارتباط با درس (اختیاری)</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات تکمیلی (اختیاری)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-[13px] outline-none focus:border-[var(--hb-primary)] resize-none"
          />
        </div>
      </ModalDialog>

      <JalaliDatePickerDialog
        open={showDatePicker}
        initial={persianDate(dateMillis)}
        onDismiss={() => setShowDatePicker(false)}
        onConfirm={(jalali) => {
          const ms = jalaliToMillis(jalali);
          if (ms !== null) setDateMillis(ms);
          setShowDatePicker(false);
        }}
      />
    </div>
  );
};
