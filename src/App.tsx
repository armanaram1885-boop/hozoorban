import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart2,
  Check,
  Download,
  FileText,
  FolderDown,
  FolderOpen,
  Home,
  Info,
  MoreVertical,
  Pencil,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  addCourseToState,
  addOrLinkStudentToCourse,
  deleteCourseFromState,
  deleteSessionFromState,
  deleteStudentCompletelyState,
  getAttendanceForSession,
  getCoursesSorted,
  getReportsForAllCourses,
  getReportsForCourse,
  getSessionsForCourse,
  getStudentsForCourse,
  loadDatabase,
  removeStudentFromCourseState,
  saveDatabase,
  saveSessionAndAttendance,
  swapCourseStudentsNameOrderState,
  updateCourseInState,
  updateSessionInState,
  updateStudentInState,
} from './data/store';
import { ClassSession, Course, HozorbanDatabaseState, Student } from './types';
import {
  getLastSavedBackupMeta,
  LastBackupMeta,
  listSavedBackupFiles,
  openBackupFileFromSameLocation,
  parseBackupFileText,
  readSavedBackupFileText,
  saveBackupToDocumentsFolder,
  saveBackupWithLocationPicker,
  SavedAndroidBackupFile,
} from './utils/backup';
import { parseStudentRows, readStudentRowsFromFile } from './utils/excelImport';
import { exportStudentsTemplateExcel } from './utils/reportExport';
import {
  formatCourseWithSchedule,
  jalaliToMillis,
  normalizeDigits,
  normalizePersianText,
  pad2,
  persianDate,
  toPersianDigits,
} from './utils/persian';
import { ModalDialog } from './components/CommonUI';
import { DateField, JalaliDatePickerDialog } from './components/JalaliDatePicker';
import {
  SchedulePickerField,
  TimePickerDialog,
  WeekdayPickerDialog,
} from './components/SchedulePickers';
import { HomeScreen } from './components/HomeScreen';
import { CourseAttendanceScreen } from './components/CourseAttendanceScreen';
import { StudentsScreen } from './components/StudentsScreen';
import { StudentDetailScreen } from './components/StudentDetailScreen';
import { ReportsScreen } from './components/ReportsScreen';
import { PWAInstallButton } from './components/PWAInstallButton';

type Page = 'home' | 'course' | 'students' | 'student-detail' | 'reports';

export function App() {
  const [db, setDb] = useState<HozorbanDatabaseState>(() => loadDatabase());

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  const courses = useMemo(() => getCoursesSorted(db), [db]);

  const studentCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const ref of db.courseStudents) {
      map[ref.courseId] = (map[ref.courseId] ?? 0) + 1;
    }
    return map;
  }, [db.courseStudents]);

  const sessionCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const s of db.sessions) {
      map[s.courseId] = (map[s.courseId] ?? 0) + 1;
    }
    return map;
  }, [db.sessions]);

  const [page, setPage] = useState<Page>('home');
  const [navOrigin, setNavOrigin] = useState<'home' | 'course'>('home');
  const [selectedCourseId, setSelectedCourseId] = useState<number>(0);
  const [reportsCourseId, setReportsCourseId] = useState<number>(0);
  const [detailStudentId, setDetailStudentId] = useState<number | null>(null);
  // null = no session selected; 0 = unsaved draft session; >0 = saved session id
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [draftMillis, setDraftMillis] = useState<number>(0);
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftSeq, setDraftSeq] = useState<number>(0);
  const [attendanceDirty, setAttendanceDirty] = useState<boolean>(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkActionSignal, setBulkActionSignal] = useState<{
    type: 'PRESENT' | 'ABSENT';
    seq: number;
  } | null>(null);

  const [showCourseDialog, setShowCourseDialog] = useState(false);
  const [showEditCourseDialog, setShowEditCourseDialog] = useState(false);
  const [courseModalTarget, setCourseModalTarget] = useState<Course | null>(null);
  const [showSessionDialog, setShowSessionDialog] = useState(false);
  const [showStudentDialog, setShowStudentDialog] = useState(false);
  const [showDeleteCourse, setShowDeleteCourse] = useState(false);
  const [showDeleteDetailStudent, setShowDeleteDetailStudent] = useState(false);
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [showAboutDialog, setShowAboutDialog] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreLoadingList, setRestoreLoadingList] = useState(false);
  const [savedBackupFiles, setSavedBackupFiles] = useState<SavedAndroidBackupFile[]>([]);
  const [lastBackupMeta, setLastBackupMeta] = useState<LastBackupMeta | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showWeekdayPicker, setShowWeekdayPicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [courseName, setCourseName] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseWeekday, setCourseWeekday] = useState('');
  const [courseTime, setCourseTime] = useState('');
  const [courseActiveEdit, setCourseActiveEdit] = useState(true);

  const [sessionDate, setSessionDate] = useState(() => persianDate(Date.now()));
  const [sessionNote, setSessionNote] = useState('');

  const [studentNumber, setStudentNumber] = useState('');
  const [studentFirstName, setStudentFirstName] = useState('');
  const [studentLastName, setStudentLastName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentTargetCourseId, setStudentTargetCourseId] = useState<number>(0);
  const [showExcelCoursePick, setShowExcelCoursePick] = useState(false);

  const [editStudentTarget, setEditStudentTarget] = useState<Student | null>(null);
  const [editStudentNumber, setEditStudentNumber] = useState('');
  const [editStudentLastName, setEditStudentLastName] = useState('');
  const [editStudentFirstName, setEditStudentFirstName] = useState('');
  const [editStudentPhone, setEditStudentPhone] = useState('');

  const [message, setMessage] = useState('');
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const handleBackPressRef = useRef<(isNative: boolean) => void>(() => {});
  const webGuardPushedRef = useRef(false);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );

  const students = useMemo(
    () => getStudentsForCourse(db, selectedCourseId),
    [db, selectedCourseId],
  );

  const sessions = useMemo(
    () => getSessionsForCourse(db, selectedCourseId),
    [db, selectedCourseId],
  );

  const reports = useMemo(
    () => getReportsForCourse(db, selectedCourseId),
    [db, selectedCourseId],
  );

  const reportsCourse = useMemo(
    () => courses.find((c) => c.id === reportsCourseId) ?? null,
    [courses, reportsCourseId],
  );

  const reportsStudents = useMemo(
    () => getStudentsForCourse(db, reportsCourseId),
    [db, reportsCourseId],
  );

  const reportsSessions = useMemo(
    () => getSessionsForCourse(db, reportsCourseId),
    [db, reportsCourseId],
  );

  const reportsList = useMemo(
    () => getReportsForCourse(db, reportsCourseId),
    [db, reportsCourseId],
  );

  const activeCourseForEdit =
    courseModalTarget ?? (page === 'reports' ? reportsCourse : selectedCourse);

  const allStudentsSorted = useMemo(
    () => [...db.students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa')),
    [db.students],
  );

  const allReports = useMemo(() => getReportsForAllCourses(db), [db]);

  const studentCoursesMap = useMemo(() => {
    const courseLabelById = new Map<number, string>();
    db.courses.forEach((c) => courseLabelById.set(c.id, formatCourseWithSchedule(c)));
    const map: Record<number, string[]> = {};
    for (const ref of db.courseStudents) {
      const label = courseLabelById.get(ref.courseId);
      if (!label) continue;
      if (!map[ref.studentId]) map[ref.studentId] = [];
      map[ref.studentId].push(label);
    }
    return map;
  }, [db.courses, db.courseStudents]);

  const detailStudent = useMemo(
    () => db.students.find((s) => s.id === detailStudentId) ?? null,
    [db.students, detailStudentId],
  );

  const detailEnrolledCourses = useMemo(() => {
    if (!detailStudent) return [];
    const enrolledIds = new Set(
      db.courseStudents
        .filter((ref) => ref.studentId === detailStudent.id)
        .map((ref) => ref.courseId),
    );
    return courses.filter((c) => enrolledIds.has(c.id));
  }, [detailStudent, db.courseStudents, courses]);

  useEffect(() => {
    if (
      page !== 'home' &&
      page !== 'students' &&
      page !== 'student-detail' &&
      page !== 'reports' &&
      !selectedCourse
    ) {
      setAttendanceDirty(false);
      setNavOrigin('home');
      setPage('home');
      setSelectedCourseId(0);
      setActiveSessionId(null);
    }
  }, [page, selectedCourse]);

  useEffect(() => {
    if (page === 'student-detail' && !detailStudent) {
      setPage('students');
      setDetailStudentId(null);
    }
  }, [page, detailStudent]);

  // Clear invalid activeSessionId if the session was deleted (never auto-select when null)
  useEffect(() => {
    if (!selectedCourse) return;
    if (activeSessionId === null || activeSessionId === 0) return;
    if (!sessions.some((s) => s.id === activeSessionId)) {
      setActiveSessionId(null);
    }
  }, [selectedCourse, sessions, activeSessionId]);

  const nextSessionNumber = useMemo(
    () => sessions.reduce((max, s) => Math.max(max, s.sessionNumber), 0) + 1,
    [sessions],
  );

  const activeSession: ClassSession | null = useMemo(() => {
    if (!selectedCourse || activeSessionId === null) return null;
    if (activeSessionId === 0) {
      return {
        id: 0,
        courseId: selectedCourse.id,
        sessionNumber: nextSessionNumber,
        dateMillis: draftMillis,
        note: draftNote,
      };
    }
    return sessions.find((s) => s.id === activeSessionId) ?? null;
  }, [selectedCourse, activeSessionId, nextSessionNumber, draftMillis, draftNote, sessions]);

  const activeSessionIdVal = activeSession?.id ?? null;
  const initialAttendanceRecords = useMemo(() => {
    if (!activeSessionIdVal || activeSessionIdVal === 0) return [];
    return getAttendanceForSession(db, activeSessionIdVal);
  }, [db.attendance, activeSessionIdVal]);

  const guarded = (action: () => void) => {
    if (page === 'course' && attendanceDirty) {
      setPendingAction(() => action);
    } else {
      setAttendanceDirty(false);
      action();
    }
  };

  const requestBack = () =>
    guarded(() => {
      if (page === 'student-detail') {
        setDetailStudentId(null);
        setPage('students');
      } else if (
        (page === 'students' || page === 'reports') &&
        navOrigin === 'course' &&
        selectedCourse
      ) {
        setPage('course');
      } else {
        setNavOrigin('home');
        setPage('home');
        setSelectedCourseId(0);
        setActiveSessionId(null);
      }
    });

  const handleOpenCourse = (courseId: number) => {
    setSelectedCourseId(courseId);
    setActiveSessionId(null);
    setAttendanceDirty(false);
    setNavOrigin('course');
    setPage('course');
  };

  const openEditStudentDialog = (student: Student) => {
    setEditStudentTarget(student);
    setEditStudentNumber(student.studentNumber);
    if (student.lastName !== undefined || student.firstName !== undefined) {
      setEditStudentLastName(student.lastName ?? '');
      setEditStudentFirstName(student.firstName ?? '');
    } else {
      const parts = normalizePersianText(student.fullName).split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        setEditStudentLastName(parts[0]);
        setEditStudentFirstName(parts.slice(1).join(' '));
      } else {
        setEditStudentLastName(parts[0] ?? '');
        setEditStudentFirstName('');
      }
    }
    setEditStudentPhone(student.phone);
  };

  const hasAnyOverlay =
    showDatePicker ||
    showWeekdayPicker ||
    showTimePicker ||
    message.trim().length > 0 ||
    pendingAction !== null ||
    editStudentTarget !== null ||
    showStudentDialog ||
    showSessionDialog ||
    showEditCourseDialog ||
    showCourseDialog ||
    showDeleteCourse ||
    showDeleteDetailStudent ||
    showBackupDialog ||
    showAboutDialog ||
    showRestoreConfirm ||
    showExcelCoursePick ||
    bulkMenuOpen ||
    menuOpen;

  handleBackPressRef.current = (isNative: boolean) => {
    if (showDatePicker) {
      setShowDatePicker(false);
      return;
    }
    if (showWeekdayPicker) {
      setShowWeekdayPicker(false);
      return;
    }
    if (showTimePicker) {
      setShowTimePicker(false);
      return;
    }
    if (message.trim().length > 0) {
      setMessage('');
      return;
    }
    if (pendingAction !== null) {
      setPendingAction(null);
      return;
    }
    if (editStudentTarget !== null) {
      setEditStudentTarget(null);
      return;
    }
    if (showStudentDialog) {
      setShowStudentDialog(false);
      return;
    }
    if (showSessionDialog) {
      setShowSessionDialog(false);
      return;
    }
    if (showEditCourseDialog) {
      setShowEditCourseDialog(false);
      setCourseModalTarget(null);
      return;
    }
    if (showCourseDialog) {
      setShowCourseDialog(false);
      return;
    }
    if (showDeleteCourse) {
      setShowDeleteCourse(false);
      setCourseModalTarget(null);
      return;
    }
    if (showDeleteDetailStudent) {
      setShowDeleteDetailStudent(false);
      return;
    }
    if (showBackupDialog) {
      setShowBackupDialog(false);
      return;
    }
    if (showAboutDialog) {
      setShowAboutDialog(false);
      return;
    }
    if (showRestoreConfirm) {
      if (!restoreBusy) setShowRestoreConfirm(false);
      return;
    }
    if (showExcelCoursePick) {
      setShowExcelCoursePick(false);
      return;
    }
    if (bulkMenuOpen) {
      setBulkMenuOpen(false);
      return;
    }
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }

    const ev = new CustomEvent('hozorban-close-modal', { cancelable: true });
    window.dispatchEvent(ev);
    if (ev.defaultPrevented) {
      return;
    }

    if (page !== 'home') {
      requestBack();
      return;
    }

    if (isNative) {
      void CapacitorApp.exitApp();
    }
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;

    CapacitorApp.addListener('backButton', () => {
      handleBackPressRef.current(true);
    }).then((h) => {
      if (active) {
        handle = h;
      } else {
        void h.remove();
      }
    });

    return () => {
      active = false;
      void handle?.remove();
    };
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const onPopState = () => {
      webGuardPushedRef.current = false;
      handleBackPressRef.current(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    if ((page !== 'home' || hasAnyOverlay) && !webGuardPushedRef.current) {
      window.history.pushState({ hozorbanGuard: true }, '');
      webGuardPushedRef.current = true;
    }
  }, [page, hasAnyOverlay]);

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = selectedCourse?.id ?? studentTargetCourseId;
    const targetCourse = courses.find((c) => c.id === targetId);
    if (!file || !targetCourse) return;

    try {
      const rows = await readStudentRowsFromFile(file);
      const { parsed, skipped } = parseStudentRows(rows);
      let added = 0;
      let existing = 0;

      setDb((prev) => {
        let next = prev;
        for (const p of parsed) {
          const res = addOrLinkStudentToCourse(
            next,
            targetCourse.id,
            {
              studentNumber: p.number,
              firstName: p.firstName,
              lastName: p.lastName,
              fullName: p.name,
              phone: p.phone,
            },
            { updateExisting: true },
          );
          next = res.state;
          if (res.isNewStudent) added++;
          else existing++;
        }
        return next;
      });

      const parts = [
        `${parsed.length} دانشجو به کلاس «${targetCourse.title}» اضافه شد`,
        ` (${added} جدید، ${existing} از قبل در برنامه موجود)`,
      ];
      if (skipped > 0) {
        parts.push(`؛ ${skipped} ردیف به‌دلیل خالی بودن شماره یا نام نادیده گرفته شد`);
      }
      parts.push('.');
      setMessage(parts.join(''));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'ساختار فایل را بررسی کنید';
      setMessage(`خواندن فایل ناموفق بود: ${errMsg}`);
    }
  };

  const applyBackupText = (text: string) => {
    const { state, summary } = parseBackupFileText(text);
    setDb(state);
    setAttendanceDirty(false);
    setNavOrigin('home');
    setPage('home');
    setSelectedCourseId(0);
    setActiveSessionId(null);
    setMessage(summary);
  };

  const openRestoreDialog = async () => {
    setLastBackupMeta(getLastSavedBackupMeta());
    setShowRestoreConfirm(true);
    if (Capacitor.isNativePlatform()) {
      setRestoreLoadingList(true);
      try {
        const files = await listSavedBackupFiles();
        setSavedBackupFiles(files);
      } catch {
        setSavedBackupFiles([]);
      } finally {
        setRestoreLoadingList(false);
      }
    } else {
      setSavedBackupFiles([]);
    }
  };

  const handleRestoreFromAndroidFile = async (file: SavedAndroidBackupFile) => {
    setRestoreBusy(true);
    try {
      const text = await readSavedBackupFileText(file);
      setShowRestoreConfirm(false);
      applyBackupText(text);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      setShowRestoreConfirm(false);
      setMessage(`بازیابی ناموفق بود و داده‌های فعلی تغییری نکردند: ${errMsg}`);
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleWebOrExternalRestoreBrowse = async () => {
    if (!Capacitor.isNativePlatform()) {
      setRestoreBusy(true);
      try {
        const res = await openBackupFileFromSameLocation();
        if (res.status === 'picked') {
          setShowRestoreConfirm(false);
          applyBackupText(res.text);
          return;
        }
        if (res.status === 'cancelled') {
          return;
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : '';
        setShowRestoreConfirm(false);
        setMessage(`بازیابی ناموفق بود و داده‌های فعلی تغییری نکردند: ${errMsg}`);
        return;
      } finally {
        setRestoreBusy(false);
      }
    }
    setShowRestoreConfirm(false);
    backupInputRef.current?.click();
  };

  const handleBackupImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      applyBackupText(text);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      setMessage(`بازیابی ناموفق بود و داده‌های فعلی تغییری نکردند: ${errMsg}`);
    }
  };

  const handleDownloadExcelTemplate = async () => {
    try {
      const status = await exportStudentsTemplateExcel();
      if (status === 'saved') {
        setMessage(
          'فایل خالی اکسل استاندارد (hozorban-students-template.xlsx) با ستون‌های «کد دانشجو، نام خانوادگی، نام، شماره تماس» آماده و ذخیره شد.',
        );
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      setMessage(`ایجاد فایل نمونه اکسل ناموفق بود${errMsg ? `: ${errMsg}` : '.'}`);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#E2E8F0] flex justify-center">
      <div className="w-full max-w-[540px] min-h-screen bg-[#F8FAFC] flex flex-col shadow-lg relative">
        {/* Hidden file pickers */}
        <input
          ref={excelInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,*/*"
          className="hidden"
          onChange={handleExcelFile}
        />
        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json,*/*"
          className="hidden"
          onChange={handleBackupImportFile}
        />

        {/* Clean White TopAppBar */}
        <header className="sticky top-0 z-30 min-h-[60px] px-4 py-1.5 bg-white/95 backdrop-blur border-b border-slate-200/80 flex items-center justify-between text-[#0F172A] shrink-0">
          {page === 'home' ? (
            <>
              <div className="flex items-center gap-2.5 select-none">
                <img
                  src="/pwa-192x192.png"
                  alt="حضوربان"
                  className="w-9 h-9 rounded-[11px] object-cover shrink-0 shadow-xs border border-slate-200/80"
                />
                <h1 className="text-[22px] leading-tight font-extrabold text-black tracking-tight">
                  حضوربان
                </h1>
              </div>

              <div className="flex items-center gap-1">
                <PWAInstallButton />
                <div className="relative flex justify-end">
                  <button
                    type="button"
                    aria-label="گزینه‌ها"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                  {menuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                      <div className="absolute left-0 top-11 w-60 rounded-2xl bg-white text-[#0F172A] shadow-xl py-1.5 z-50 border border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowBackupDialog(true);
                          }}
                          className="w-full text-right px-4 py-2.5 text-[14px] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          پشتیبان‌گیری از همه داده‌ها
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            void openRestoreDialog();
                          }}
                          className="w-full text-right px-4 py-2.5 text-[14px] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          بازیابی از فایل پشتیبان
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowAboutDialog(true);
                          }}
                          className="w-full text-right px-4 py-2.5 text-[14px] text-[#0F172A] font-medium hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2"
                        >
                          <Info className="w-4 h-4 text-[#0F766E] shrink-0" />
                          <span>درباره برنامه و سازنده</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : page === 'course' && activeSession ? (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                {activeCourseForEdit && (
                  <button
                    type="button"
                    aria-label="ویرایش کلاس"
                    onClick={() => {
                      setCourseModalTarget(activeCourseForEdit);
                      setCourseName(activeCourseForEdit.title);
                      setCourseDescription(activeCourseForEdit.description);
                      setCourseWeekday(activeCourseForEdit.weekday);
                      setCourseTime(activeCourseForEdit.classTime);
                      setCourseActiveEdit(activeCourseForEdit.isActive);
                      setShowEditCourseDialog(true);
                    }}
                    className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition shrink-0"
                  >
                    <Pencil className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  </button>
                )}
                <h1 className="text-[18px] font-extrabold text-[#0F172A] truncate">
                  {selectedCourse?.title ?? 'حضوربان'}
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {students.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setBulkMenuOpen((o) => !o)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-[#F0FDFA] text-[13px] font-bold text-[#0F766E] cursor-pointer whitespace-nowrap transition"
                    >
                      <Check className="w-4 h-4" strokeWidth={2.5} />
                      <span>ثبت همه</span>
                    </button>
                    {bulkMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setBulkMenuOpen(false)}
                        />
                        <div className="absolute left-0 top-10 w-36 rounded-2xl bg-white shadow-xl py-1.5 z-50 border border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setBulkMenuOpen(false);
                              setBulkActionSignal((s) => ({
                                type: 'PRESENT',
                                seq: (s?.seq ?? 0) + 1,
                              }));
                            }}
                            className="w-full text-right px-3.5 py-2 text-[13.5px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
                          >
                            همه حاضر
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBulkMenuOpen(false);
                              setBulkActionSignal((s) => ({
                                type: 'ABSENT',
                                seq: (s?.seq ?? 0) + 1,
                              }));
                            }}
                            className="w-full text-right px-3.5 py-2 text-[13.5px] font-semibold text-[#E11D48] hover:bg-[#FFF1F2] cursor-pointer"
                          >
                            همه غایب
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  aria-label="بازگشت"
                  onClick={requestBack}
                  className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1 min-w-[40px]">
                {page === 'student-detail' && detailStudent ? (
                  <>
                    <button
                      type="button"
                      aria-label="حذف دانشجو"
                      onClick={() => setShowDeleteDetailStudent(true)}
                      className="p-2 rounded-full hover:bg-[#FFE4E6] text-[#BE123C] cursor-pointer transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="ویرایش دانشجو"
                      onClick={() => openEditStudentDialog(detailStudent)}
                      className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  activeCourseForEdit && (
                    <button
                      type="button"
                      aria-label="ویرایش کلاس"
                      onClick={() => {
                        setCourseModalTarget(activeCourseForEdit);
                        setCourseName(activeCourseForEdit.title);
                        setCourseDescription(activeCourseForEdit.description);
                        setCourseWeekday(activeCourseForEdit.weekday);
                        setCourseTime(activeCourseForEdit.classTime);
                        setCourseActiveEdit(activeCourseForEdit.isActive);
                        setShowEditCourseDialog(true);
                      }}
                      className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                    >
                      <Pencil className="w-[18px] h-[18px]" strokeWidth={1.9} />
                    </button>
                  )
                )}
              </div>

              <h1 className="text-[18px] font-extrabold text-[#0F172A] truncate px-2 text-center">
                {page === 'reports'
                  ? 'گزارشات'
                  : page === 'students'
                    ? 'لیست دانشجویان'
                    : page === 'student-detail'
                      ? 'مشخصات دانشجو'
                      : selectedCourse?.title ?? 'حضوربان'}
              </h1>

              <div className="flex items-center justify-end min-w-[40px]">
                <button
                  type="button"
                  aria-label="بازگشت"
                  onClick={requestBack}
                  className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </header>

        {/* Main Content */}
        <main className="flex-1 flex flex-col overflow-y-auto">
          {page === 'home' && (
            <HomeScreen
              courses={courses}
              totalStudentsCount={db.students.length}
              studentCounts={studentCounts}
              sessionCounts={sessionCounts}
              onAdd={() => {
                setCourseName('');
                setCourseDescription('');
                setCourseWeekday('');
                setCourseTime('');
                setShowCourseDialog(true);
              }}
              onOpen={(c) => handleOpenCourse(c.id)}
              onEdit={(c) => {
                setCourseModalTarget(c);
                setCourseName(c.title);
                setCourseDescription(c.description);
                setCourseWeekday(c.weekday);
                setCourseTime(c.classTime);
                setCourseActiveEdit(c.isActive);
                setShowEditCourseDialog(true);
              }}
              onDelete={(c) => {
                setCourseModalTarget(c);
                setShowDeleteCourse(true);
              }}
            />
          )}

          {page === 'course' && selectedCourse && (
            <CourseAttendanceScreen
              course={selectedCourse}
              students={students}
              sessions={sessions}
              activeSession={activeSession}
              draftSeq={draftSeq}
              initialRecords={initialAttendanceRecords}
              dirty={attendanceDirty}
              onSelectSession={(sessionId) =>
                guarded(() => {
                  setActiveSessionId(sessionId);
                })
              }
              onNewSessionClick={() => {
                if (!selectedCourse.isActive) {
                  setMessage('این کلاس غیرفعال است؛ ابتدا آن را از ویرایش کلاس فعال کنید.');
                  return;
                }
                if (students.length === 0) {
                  setMessage('ابتدا دانشجو به کلاس اضافه کنید.');
                  return;
                }
                setSessionDate(persianDate(Date.now()));
                setSessionNote('');
                setShowSessionDialog(true);
              }}
              onAddStudentClick={() => setShowStudentDialog(true)}
              onImportExcelClick={() => excelInputRef.current?.click()}
              onDownloadExcelTemplate={() => void handleDownloadExcelTemplate()}
              onEditStudent={openEditStudentDialog}
              onRemoveStudent={(s) =>
                setDb((prev) => removeStudentFromCourseState(prev, selectedCourse.id, s.id))
              }
              onSwapNamesOrder={() => {
                setDb((prev) => swapCourseStudentsNameOrderState(prev, selectedCourse.id));
                setMessage('ترتیب نام و نام خانوادگی دانشجویان این کلاس جابجا شد.');
              }}
              onUpdateSession={(updated) => {
                if (updated.id === 0) {
                  setDraftMillis(updated.dateMillis);
                  setDraftNote(updated.note);
                } else {
                  setDb((prev) => updateSessionInState(prev, updated));
                }
              }}
              onDeleteSession={(id) => {
                setDb((prev) => deleteSessionFromState(prev, id));
                if (activeSessionId === id) setActiveSessionId(null);
              }}
              onChanged={() => setAttendanceDirty(true)}
              onSaveAttendance={(session, records) => {
                setDb((prev) => saveSessionAndAttendance(prev, session, records));
                setAttendanceDirty(false);
                setActiveSessionId(null);
                setPage('course');
                setMessage('حضور و غیاب با موفقیت ثبت شد.');
              }}
              bulkActionSignal={bulkActionSignal}
            />
          )}

          {page === 'students' && (
            <StudentsScreen
              courses={courses}
              selectedCourseId={selectedCourseId}
              onSelectCourse={(id) => setSelectedCourseId(id)}
              studentCoursesMap={studentCoursesMap}
              students={selectedCourseId === 0 ? allStudentsSorted : students}
              reports={selectedCourseId === 0 ? allReports : reports}
              onAdd={() => {
                if (courses.length === 0) {
                  setMessage('ابتدا یک کلاس ایجاد کنید');
                  return;
                }
                setStudentTargetCourseId(selectedCourse?.id ?? courses[0].id);
                setShowStudentDialog(true);
              }}
              onImportExcel={() => {
                if (courses.length === 0) {
                  setMessage('ابتدا یک کلاس ایجاد کنید');
                  return;
                }
                if (selectedCourse) {
                  setStudentTargetCourseId(selectedCourse.id);
                  excelInputRef.current?.click();
                } else if (courses.length === 1) {
                  setStudentTargetCourseId(courses[0].id);
                  excelInputRef.current?.click();
                } else {
                  setStudentTargetCourseId(courses[0].id);
                  setShowExcelCoursePick(true);
                }
              }}
              onDownloadExcelTemplate={() => void handleDownloadExcelTemplate()}
              onSelectStudent={(s) => {
                setDetailStudentId(s.id);
                setPage('student-detail');
              }}
              onEdit={openEditStudentDialog}
              onRemove={(s) =>
                setDb((prev) =>
                  selectedCourseId === 0
                    ? deleteStudentCompletelyState(prev, s.id)
                    : removeStudentFromCourseState(prev, selectedCourseId, s.id),
                )
              }
            />
          )}

          {page === 'student-detail' && detailStudent && (
            <StudentDetailScreen
              student={detailStudent}
              enrolledCourses={detailEnrolledCourses}
              selectedCourseId={selectedCourseId}
              sessions={db.sessions}
              attendance={db.attendance}
            />
          )}

          {page === 'reports' && (
            <ReportsScreen
              courses={courses}
              selectedCourse={reportsCourse}
              onSelectCourse={(id) => setReportsCourseId(id)}
              students={reportsStudents}
              sessions={reportsSessions}
              attendance={db.attendance}
              reports={reportsList}
              onNotify={(msg) => setMessage(msg)}
            />
          )}
        </main>

        {/* Clean White Bottom NavigationBar */}
        <nav className="sticky bottom-0 z-30 h-[68px] px-2 bg-white border-t border-slate-200/80 flex items-center justify-around shrink-0">
          <button
            type="button"
            onClick={() =>
              guarded(() => {
                setNavOrigin('home');
                setDetailStudentId(null);
                setPage('home');
                setSelectedCourseId(0);
                setActiveSessionId(null);
              })
            }
            className="flex-1 flex flex-col items-center justify-center gap-1 py-1 cursor-pointer"
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                page === 'home' || page === 'course'
                  ? 'bg-[#E0E7FF]/85 text-[#0F172A]'
                  : 'text-slate-500'
              }`}
            >
              <Home className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'home' || page === 'course'
                  ? 'text-[#0F172A] font-bold'
                  : 'text-slate-500 font-medium'
              }`}
            >
              کلاس‌ها
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              guarded(() => {
                if (page !== 'reports') {
                  setReportsCourseId(0);
                }
                if (page === 'home') {
                  setNavOrigin('home');
                } else if (page === 'course') {
                  setNavOrigin('course');
                }
                setPage('reports');
              })
            }
            className="flex-1 flex flex-col items-center justify-center gap-1 py-1 cursor-pointer"
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                page === 'reports' ? 'bg-[#E0E7FF]/85 text-[#0F172A]' : 'text-slate-500'
              }`}
            >
              <BarChart2 className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'reports' ? 'text-[#0F172A] font-bold' : 'text-slate-500 font-medium'
              }`}
            >
              گزارش‌ها
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              guarded(() => {
                setDetailStudentId(null);
                if (page === 'home') {
                  setNavOrigin('home');
                  setSelectedCourseId(0);
                } else if (page === 'course') {
                  setNavOrigin('course');
                } else if (page === 'reports' && navOrigin === 'home') {
                  setSelectedCourseId(0);
                }
                setPage('students');
              })
            }
            className="flex-1 flex flex-col items-center justify-center gap-1 py-1 cursor-pointer"
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                page === 'students' || page === 'student-detail'
                  ? 'bg-[#E0E7FF]/85 text-[#0F172A]'
                  : 'text-slate-500'
              }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'students' || page === 'student-detail'
                  ? 'text-[#0F172A] font-bold'
                  : 'text-slate-500 font-medium'
              }`}
            >
              دانشجویان
            </span>
          </button>
        </nav>

        {/* Dialog: New Course */}
        <ModalDialog
          open={showCourseDialog}
          onClose={() => {
            setShowCourseDialog(false);
            setShowWeekdayPicker(false);
            setShowTimePicker(false);
          }}
          title="کلاس جدید"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowCourseDialog(false);
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!courseName.trim()) return;
                  const title = normalizePersianText(courseName);
                  const description = courseDescription.trim();
                  const weekday = courseWeekday.trim();
                  const classTime = courseTime.trim();
                  setDb((prev) =>
                    addCourseToState(prev, { title, description, weekday, classTime }).state,
                  );
                  setMessage(`کلاس «${title}» با موفقیت ثبت شد.`);
                  setCourseName('');
                  setCourseDescription('');
                  setCourseWeekday('');
                  setCourseTime('');
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setShowCourseDialog(false);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                ذخیره
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="نام کلاس"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={courseDescription}
              onChange={(e) => setCourseDescription(e.target.value)}
              placeholder="توضیحات (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <SchedulePickerField
              icon="weekday"
              value={courseWeekday}
              placeholder="روز برگزاری (انتخاب از لیست)"
              onClick={() => setShowWeekdayPicker(true)}
            />
            <SchedulePickerField
              icon="time"
              value={courseTime}
              placeholder="ساعت برگزاری (انتخاب ساعت و دقیقه)"
              onClick={() => setShowTimePicker(true)}
            />
          </div>
        </ModalDialog>

        {/* Dialog: Edit Course (includes active toggle + delete course) */}
        <ModalDialog
          open={showEditCourseDialog}
          onClose={() => {
            setShowEditCourseDialog(false);
            setShowWeekdayPicker(false);
            setShowTimePicker(false);
            setCourseModalTarget(null);
          }}
          title="ویرایش کلاس"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowEditCourseDialog(false);
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setShowDeleteCourse(true);
                }}
                className="px-3 py-2 rounded-xl text-[14px] font-medium text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer mr-auto flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف کلاس</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEditCourseDialog(false);
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setCourseModalTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeCourseForEdit || !courseName.trim()) return;
                  setDb((prev) =>
                    updateCourseInState(prev, {
                      ...activeCourseForEdit,
                      title: normalizePersianText(courseName),
                      description: courseDescription.trim(),
                      weekday: courseWeekday.trim(),
                      classTime: courseTime.trim(),
                      isActive: courseActiveEdit,
                    }),
                  );
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setShowEditCourseDialog(false);
                  setCourseModalTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                ذخیره
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="نام کلاس"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={courseDescription}
              onChange={(e) => setCourseDescription(e.target.value)}
              placeholder="توضیحات"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <SchedulePickerField
              icon="weekday"
              value={courseWeekday}
              placeholder="روز برگزاری (انتخاب از لیست)"
              onClick={() => setShowWeekdayPicker(true)}
            />
            <SchedulePickerField
              icon="time"
              value={courseTime}
              placeholder="ساعت برگزاری (انتخاب ساعت و دقیقه)"
              onClick={() => setShowTimePicker(true)}
            />
            <div className="flex items-center justify-between pt-1">
              <span className="text-[14px] text-gray-700">وضعیت کلاس</span>
              <button
                type="button"
                onClick={() => setCourseActiveEdit((a) => !a)}
                className={`px-3 py-1 rounded-full text-[13px] font-semibold cursor-pointer ${
                  courseActiveEdit
                    ? 'bg-[#DFF3EA] text-[#1E7E52]'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {courseActiveEdit ? 'فعال' : 'غیرفعال'}
              </button>
            </div>
          </div>
        </ModalDialog>

        <WeekdayPickerDialog
          open={(showCourseDialog || showEditCourseDialog) && showWeekdayPicker}
          selected={courseWeekday}
          onSelect={(w) => setCourseWeekday(w)}
          onDismiss={() => setShowWeekdayPicker(false)}
        />

        <TimePickerDialog
          open={(showCourseDialog || showEditCourseDialog) && showTimePicker}
          initial={courseTime}
          onConfirm={(t) => setCourseTime(t)}
          onDismiss={() => setShowTimePicker(false)}
        />

        {/* Dialog: New Session */}
        <ModalDialog
          open={showSessionDialog}
          onClose={() => {
            setShowSessionDialog(false);
            setShowDatePicker(false);
          }}
          title="ایجاد جلسه جدید"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowSessionDialog(false);
                  setShowDatePicker(false);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedCourse) {
                    setShowSessionDialog(false);
                    return;
                  }
                  const millis = jalaliToMillis(sessionDate);
                  if (!selectedCourse.isActive) {
                    setMessage(
                      'این کلاس غیرفعال است؛ ابتدا آن را از ویرایش کلاس فعال کنید.',
                    );
                  } else if (students.length === 0) {
                    setMessage('ابتدا دانشجو به کلاس اضافه کنید.');
                  } else if (millis === null) {
                    setMessage(
                      'تاریخ شمسی معتبر را به شکل سال/ماه/روز وارد کنید (مثلاً ۱۴۰۵/۰۹/۲۰).',
                    );
                  } else {
                    setDraftMillis(millis);
                    setDraftNote(sessionNote.trim());
                    setDraftSeq((s) => s + 1);
                    setActiveSessionId(0);
                    setAttendanceDirty(false);
                    setShowSessionDialog(false);
                    setPage('course');
                  }
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
              >
                شروع ثبت حضور
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2.5">
            <DateField
              label="تاریخ جلسه"
              value={sessionDate}
              onClick={() => setShowDatePicker(true)}
            />
            <textarea
              rows={3}
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              placeholder="توضیحات جلسه (اختیاری) — مثلاً: تا کجا درس داده شد یا چه اتفاقاتی افتاد..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[13.5px] leading-relaxed focus:outline-none focus:border-[#0F766E] resize-none"
            />
          </div>
        </ModalDialog>

        <JalaliDatePickerDialog
          open={showSessionDialog && showDatePicker}
          initial={sessionDate}
          onDismiss={() => setShowDatePicker(false)}
          onConfirm={(d) => {
            setSessionDate(d);
            setShowDatePicker(false);
          }}
        />

        {/* Dialog: Add Student */}
        <ModalDialog
          open={showStudentDialog}
          onClose={() => setShowStudentDialog(false)}
          title="افزودن دانشجو"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowStudentDialog(false);
                  if (courses.length === 0) {
                    setMessage('ابتدا یک کلاس ایجاد کنید');
                    return;
                  }
                  if (!selectedCourse && courses.length > 1) {
                    setStudentTargetCourseId(courses[0].id);
                    setShowExcelCoursePick(true);
                  } else {
                    setStudentTargetCourseId(selectedCourse?.id ?? courses[0].id);
                    excelInputRef.current?.click();
                  }
                }}
                className="px-3 py-2 rounded-xl text-[13px] font-medium text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer ml-auto flex items-center gap-1"
              >
                <Upload className="w-4 h-4" />
                <span>ورود از اکسل</span>
              </button>
              <button
                type="button"
                onClick={() => setShowStudentDialog(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = selectedCourse?.id ?? studentTargetCourseId;
                  if (!targetId) return;
                  const number = normalizeDigits(studentNumber).replace(/\s+/g, '');
                  const last = normalizePersianText(studentLastName);
                  const first = normalizePersianText(studentFirstName);
                  const name = normalizePersianText(`${last} ${first}`);
                  const phone = normalizeDigits(studentPhone).replace(/\s+/g, '');
                  if (number && name) {
                    setDb((prev) =>
                      addOrLinkStudentToCourse(prev, targetId, {
                        studentNumber: number,
                        firstName: first || undefined,
                        lastName: last || undefined,
                        fullName: name,
                        phone,
                      }).state,
                    );
                    setStudentNumber('');
                    setStudentFirstName('');
                    setStudentLastName('');
                    setStudentPhone('');
                    setShowStudentDialog(false);
                    if (page === 'course' && activeSessionId !== null && selectedCourse?.id === targetId) {
                      setAttendanceDirty(true);
                      setMessage('دانشجو اضافه شد؛ اطلاعات حضور و غیاب قبلی حفظ شد.');
                    }
                  }
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                ذخیره
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2.5">
            {!selectedCourse && courses.length > 0 && (
              <select
                value={studentTargetCourseId || courses[0].id}
                onChange={(e) => setStudentTargetCourseId(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-300 bg-white text-[14px] font-semibold focus:outline-none focus:border-[#2FA06A]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    کلاس: {formatCourseWithSchedule(c)}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              inputMode="numeric"
              value={studentNumber}
              onChange={(e) => setStudentNumber(e.target.value)}
              placeholder="کد دانشجو"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={studentLastName}
              onChange={(e) => setStudentLastName(e.target.value)}
              placeholder="نام خانوادگی"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={studentFirstName}
              onChange={(e) => setStudentFirstName(e.target.value)}
              placeholder="نام"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="tel"
              value={studentPhone}
              onChange={(e) => setStudentPhone(e.target.value)}
              placeholder="شماره تماس (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
          </div>
        </ModalDialog>

        {/* Dialog: Edit Student */}
        <ModalDialog
          open={editStudentTarget !== null}
          onClose={() => setEditStudentTarget(null)}
          title="ویرایش مشخصات دانشجو"
          actions={
            <>
              <button
                type="button"
                onClick={() => setEditStudentTarget(null)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!editStudentTarget) return;
                  const number = normalizeDigits(editStudentNumber).replace(/\s+/g, '');
                  const last = normalizePersianText(editStudentLastName);
                  const first = normalizePersianText(editStudentFirstName);
                  const name = normalizePersianText(`${last} ${first}`);
                  const phone = normalizeDigits(editStudentPhone).replace(/\s+/g, '');
                  if (!number || !name) {
                    setMessage('کد دانشجو و نام و نام خانوادگی نمی‌توانند خالی باشند.');
                    return;
                  }
                  const duplicate = db.students.find(
                    (s) => s.id !== editStudentTarget.id && s.studentNumber === number,
                  );
                  if (duplicate) {
                    setMessage(
                      `کد دانشجو «${number}» قبلاً برای «${duplicate.fullName}» ثبت شده است.`,
                    );
                    return;
                  }
                  setDb((prev) =>
                    updateStudentInState(prev, {
                      ...editStudentTarget,
                      studentNumber: number,
                      firstName: first || undefined,
                      lastName: last || undefined,
                      fullName: name,
                      phone,
                    }),
                  );
                  setEditStudentTarget(null);
                  setMessage('مشخصات دانشجو ویرایش شد.');
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                ذخیره تغییرات
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              inputMode="numeric"
              value={editStudentNumber}
              onChange={(e) => setEditStudentNumber(e.target.value)}
              placeholder="کد دانشجو"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-gray-500">ترتیب نمایش: نام خانوادگی سپس نام</span>
              <button
                type="button"
                onClick={() => {
                  const prevLast = editStudentLastName;
                  setEditStudentLastName(editStudentFirstName);
                  setEditStudentFirstName(prevLast);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF2FF] text-[#3955B2] text-[12px] font-semibold hover:bg-[#DCE4FF] cursor-pointer transition"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>جابجایی نام و نام خانوادگی</span>
              </button>
            </div>
            <input
              type="text"
              value={editStudentLastName}
              onChange={(e) => setEditStudentLastName(e.target.value)}
              placeholder="نام خانوادگی"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={editStudentFirstName}
              onChange={(e) => setEditStudentFirstName(e.target.value)}
              placeholder="نام"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="tel"
              value={editStudentPhone}
              onChange={(e) => setEditStudentPhone(e.target.value)}
              placeholder="شماره تماس (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
          </div>
        </ModalDialog>

        {/* Dialog: Pick Course for Excel Import when viewing All Classes */}
        <ModalDialog
          open={showExcelCoursePick}
          onClose={() => setShowExcelCoursePick(false)}
          title="انتخاب کلاس برای ورود فایل"
          actions={
            <>
              <button
                type="button"
                onClick={() => void handleDownloadExcelTemplate()}
                className="px-3 py-2 rounded-xl text-[13px] font-semibold text-[#23408E] hover:bg-[#EEF2FF] cursor-pointer ml-auto flex items-center gap-1"
              >
                <Download className="w-4 h-4" />
                <span>فایل نمونه خالی</span>
              </button>
              <button
                type="button"
                onClick={() => setShowExcelCoursePick(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExcelCoursePick(false);
                  excelInputRef.current?.click();
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                انتخاب فایل اکسل
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <p className="text-[13.5px] text-gray-600">
              دانشجویان فایل اکسل به کدام کلاس اضافه شوند؟
            </p>
            <select
              value={studentTargetCourseId || courses[0]?.id || ''}
              onChange={(e) => setStudentTargetCourseId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 bg-white text-[14px] font-semibold focus:outline-none focus:border-[#2FA06A]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCourseWithSchedule(c)}
                </option>
              ))}
            </select>
          </div>
        </ModalDialog>

        {/* Dialog: Delete Course */}
        <ModalDialog
          open={showDeleteCourse && activeCourseForEdit !== null}
          onClose={() => {
            setShowDeleteCourse(false);
            setCourseModalTarget(null);
          }}
          title="حذف کلاس"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteCourse(false);
                  setCourseModalTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeCourseForEdit) return;
                  const deletedId = activeCourseForEdit.id;
                  setDb((prev) => deleteCourseFromState(prev, deletedId));
                  setShowDeleteCourse(false);
                  setCourseModalTarget(null);
                  if (reportsCourseId === deletedId) setReportsCourseId(0);
                  if (selectedCourseId === deletedId) {
                    setSelectedCourseId(0);
                    setActiveSessionId(null);
                  }
                  if (page !== 'reports' && page !== 'home') {
                    setNavOrigin('home');
                    setPage('home');
                  }
                  setMessage('کلاس حذف شد.');
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
              >
                حذف
              </button>
            </>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            کلاس «{activeCourseForEdit?.title}» همراه با همه‌ی جلسات و حضور و غیاب‌های ثبت‌شده‌اش
            حذف می‌شود. این کار قابل بازگشت نیست.
          </p>
        </ModalDialog>

        {/* Dialog: Delete Student from Detail Screen */}
        <ModalDialog
          open={showDeleteDetailStudent && detailStudent !== null}
          onClose={() => setShowDeleteDetailStudent(false)}
          title="حذف دانشجو"
          actions={
            <>
              <button
                type="button"
                onClick={() => setShowDeleteDetailStudent(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!detailStudent) return;
                  setDb((prev) => deleteStudentCompletelyState(prev, detailStudent.id));
                  setShowDeleteDetailStudent(false);
                  setDetailStudentId(null);
                  setPage('students');
                  setMessage('دانشجو حذف شد.');
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
              >
                حذف
              </button>
            </>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            «{detailStudent?.fullName}» از همه‌ی کلاس‌ها و سوابق حضور و غیاب حذف می‌شود. این کار
            قابل بازگشت نیست.
          </p>
        </ModalDialog>

        {/* Dialog: Backup Save Location & Creator Info */}
        <ModalDialog
          open={showBackupDialog}
          onClose={() => {
            if (!backupBusy) setShowBackupDialog(false);
          }}
          title="پشتیبان‌گیری از داده‌ها"
          actions={
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => setShowBackupDialog(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
            >
              بستن
            </button>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-[13.5px] text-gray-700 leading-relaxed">
              فایل پشتیبان شامل همه‌ی کلاس‌ها، دانشجویان، جلسات و سوابق حضور و غیاب است. محل
              ذخیره‌سازی فایل را انتخاب کنید:
            </p>

            <button
              type="button"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true);
                try {
                  const res = await saveBackupWithLocationPicker(db);
                  setShowBackupDialog(false);
                  if (res.status === 'saved') {
                    setMessage(
                      `فایل پشتیبان (${res.filename}) آماده شد و در محل انتخابی شما ذخیره یا ارسال گردید.`,
                    );
                  }
                } catch (err) {
                  const msg = err instanceof Error ? err.message : '';
                  setMessage(`ذخیره فایل پشتیبان ناموفق بود${msg ? `: ${msg}` : '.'}`);
                } finally {
                  setBackupBusy(false);
                }
              }}
              className="w-full px-4 py-3 rounded-xl bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>انتخاب محل ذخیره / اشتراک‌گذاری فایل</span>
            </button>

            {Capacitor.isNativePlatform() && (
              <button
                type="button"
                disabled={backupBusy}
                onClick={async () => {
                  setBackupBusy(true);
                  try {
                    const savedPath = await saveBackupToDocumentsFolder(db);
                    setShowBackupDialog(false);
                    setMessage(`فایل پشتیبان با موفقیت در مسیر «${savedPath}» ذخیره شد.`);
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : '';
                    setMessage(`ذخیره در حافظه گوشی ناموفق بود${msg ? `: ${msg}` : '.'}`);
                  } finally {
                    setBackupBusy(false);
                  }
                }}
                className="w-full px-4 py-3 rounded-xl bg-[#EAF7F0] hover:bg-[#d7f0e2] text-[#1E7E52] font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition"
              >
                <FolderDown className="w-4 h-4 shrink-0" />
                <span>ذخیره مستقیم در پوشه Documents گوشی</span>
              </button>
            )}

            <div className="rounded-xl bg-[#F5F6F8] px-3 py-2.5 text-[12px] text-gray-600 leading-relaxed border border-gray-200/70">
              سامانه مدیریت حضور و غیاب کلاس‌های دانشجویی «حضوربان» — طراحی و ساخت: دکتر فیض افرا
            </div>
          </div>
        </ModalDialog>

        {/* Dialog: About App & Creator */}
        <ModalDialog
          open={showAboutDialog}
          onClose={() => setShowAboutDialog(false)}
          title="درباره برنامه و سازنده"
          actions={
            <button
              type="button"
              onClick={() => setShowAboutDialog(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
            >
              بستن
            </button>
          }
        >
          <div className="flex flex-col gap-3 leading-relaxed text-[#20252B]">
            <div className="rounded-2xl bg-[#F5F6F8] p-3.5 border border-gray-200/70">
              <p className="font-bold text-[15px] text-[#1D2B4F] mb-1">
                سامانه مدیریت حضور و غیاب حضوربان
              </p>
              <p className="text-[13.5px] text-gray-700">
                این برنامه به‌منظور ثبت دقیق حضور و غیاب، مدیریت جلسات کلاسی و تهیه گزارش‌های
                منظم وضعیتی دانشجویان برای اساتید دانشگاه طراحی و پیاده‌سازی شده است.
              </p>
            </div>
            <div className="flex items-center justify-between px-1 text-[13.5px]">
              <span className="text-gray-600">طراح و سازنده:</span>
              <span className="font-bold text-[#1D2228]">دکتر فیض افرا</span>
            </div>
            <div className="flex items-center justify-between px-1 text-[13px]">
              <span className="text-gray-500">نسخه برنامه:</span>
              <span className="font-semibold text-gray-700">
                {toPersianDigits(import.meta.env.VITE_APP_VERSION || '2')}
              </span>
            </div>
          </div>
        </ModalDialog>

        {/* Dialog: Restore Backup Confirmation & Same-Folder Picker */}
        <ModalDialog
          open={showRestoreConfirm}
          onClose={() => {
            if (!restoreBusy) setShowRestoreConfirm(false);
          }}
          title="بازیابی از پشتیبان"
          actions={
            <>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => setShowRestoreConfirm(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer disabled:opacity-50"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => void handleWebOrExternalRestoreBrowse()}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer disabled:opacity-50"
              >
                {Capacitor.isNativePlatform()
                  ? 'انتخاب از سایر پوشه‌ها'
                  : 'انتخاب فایل پشتیبان'}
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-[13.5px] text-gray-700 leading-relaxed">
              همه‌ی کلاس‌ها، دانشجویان و حضور و غیاب‌های فعلی با محتوای فایل پشتیبان جایگزین
              می‌شوند. پیشنهاد می‌شود ابتدا از داده‌های فعلی پشتیبان بگیرید.
            </p>

            {Capacitor.isNativePlatform() ? (
              <div className="rounded-2xl bg-[#F5F6F8] border border-gray-200/80 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#1D2B4F]">
                  <span className="flex items-center gap-1.5">
                    <FolderOpen className="w-4 h-4 text-[#1E7E52] shrink-0" />
                    <span>فایل‌های پشتیبان در محل ذخیره</span>
                  </span>
                  <span dir="ltr" className="text-[11px] font-normal text-gray-500">
                    {lastBackupMeta?.locationType === 'EXTERNAL'
                      ? 'Hozorban'
                      : 'Documents/Hozorban'}
                  </span>
                </div>

                {restoreLoadingList ? (
                  <p className="text-[12.5px] text-gray-500 py-3 text-center">
                    در حال خواندن پوشه پشتیبان...
                  </p>
                ) : savedBackupFiles.length > 0 ? (
                  <div className="max-h-52 overflow-y-auto flex flex-col gap-2">
                    {savedBackupFiles.map((file) => {
                      const d = file.mtime > 0 ? new Date(file.mtime) : null;
                      const timeLabel = d
                        ? `${persianDate(file.mtime)} - ${toPersianDigits(pad2(d.getHours()))}:${toPersianDigits(pad2(d.getMinutes()))}`
                        : '';
                      const sizeKb =
                        file.size > 0
                          ? `${toPersianDigits(Math.max(1, Math.round(file.size / 1024)))} کیلوبایت`
                          : '';
                      const isLatest = lastBackupMeta?.filename === file.name;
                      return (
                        <button
                          key={`${file.directory}:${file.path}`}
                          type="button"
                          disabled={restoreBusy}
                          onClick={() => void handleRestoreFromAndroidFile(file)}
                          className="w-full text-right rounded-xl bg-white hover:bg-[#EAF7F0] border border-gray-200 hover:border-[#1E7E52]/40 px-3 py-2.5 transition cursor-pointer disabled:opacity-50 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-[#1E7E52] shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  dir="ltr"
                                  className="text-[12.5px] font-semibold text-[#1D2228] truncate"
                                >
                                  {file.name}
                                </span>
                                {isLatest && (
                                  <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF7F0] text-[#1E7E52]">
                                    آخرین
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                                {timeLabel && <span>{timeLabel}</span>}
                                {sizeKb && <span>{sizeKb}</span>}
                                <span dir="ltr" className="text-[10.5px] text-gray-400">
                                  {file.folderLabel}
                                </span>
                              </div>
                            </div>
                          </div>
                          <span className="text-[12px] font-semibold text-[#1E7E52] shrink-0">
                            بازیابی
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[12px] text-gray-500 leading-relaxed py-1">
                    فایل پشتیبانی در پوشه{' '}
                    <span dir="ltr" className="font-medium text-gray-700">
                      Documents/Hozorban
                    </span>{' '}
                    پیدا نشد. می‌توانید از گزینه «انتخاب از سایر پوشه‌ها» استفاده کنید.
                  </p>
                )}
              </div>
            ) : (
              lastBackupMeta && (
                <div className="rounded-xl bg-[#F5F6F8] px-3 py-2 text-[12px] text-gray-600 border border-gray-200/70">
                  آخرین محل ذخیره‌سازی پشتیبان: {lastBackupMeta.folderLabel} (
                  <span dir="ltr" className="font-medium text-gray-800">
                    {lastBackupMeta.filename}
                  </span>
                  )
                </div>
              )
            )}
          </div>
        </ModalDialog>

        {/* Dialog: Unsaved Attendance Exit */}
        <ModalDialog
          open={pendingAction !== null}
          onClose={() => setPendingAction(null)}
          title="خروج بدون ثبت؟"
          actions={
            <>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                ماندن
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pendingAction;
                  setPendingAction(null);
                  setAttendanceDirty(false);
                  action?.();
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
              >
                خروج بدون ثبت
              </button>
            </>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            تغییرات حضور و غیاب این جلسه هنوز ثبت نهایی نشده است. اگر خارج شوید از بین می‌رود.
          </p>
        </ModalDialog>

        {/* Dialog: Info Message */}
        <ModalDialog
          open={message.trim().length > 0}
          onClose={() => setMessage('')}
          actions={
            <button
              type="button"
              onClick={() => setMessage('')}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
            >
              متوجه شدم
            </button>
          }
        >
          <p className="text-gray-700 leading-relaxed">{message}</p>
        </ModalDialog>
      </div>
    </div>
  );
}

export default App;
