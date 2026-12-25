import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BarChart2,
  Bell,
  Building2,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  Database,
  Download,
  FileText,
  Fingerprint,
  FolderDown,
  FolderOpen,
  GraduationCap,
  Home,
  Info,
  Lock,
  MoreVertical,
  Palette,
  Pencil,
  Settings,
  Share2,
  Shield,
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
import { loadMaterialsState, saveMaterialsState } from './data/materialsStore';
import {
  computeAutoTeachingCourses,
  DEGREE_LEVELS,
  getPromotionWindow,
  loadFacultyPointsState,
  saveFacultyPointsState,
} from './data/pointsStore';
import { loadScheduleEvents, saveScheduleEvents } from './data/scheduleStore';
import {
  exportAllAttachmentsAsBase64,
  importAttachmentsFromBase64,
} from './utils/fileDb';
import {
  AppModule,
  AppSettings,
  ClassSession,
  Course,
  DegreeLevel,
  FacultyPointsState,
  HozorbanDatabaseState,
  MaterialsState,
  ScheduleEventItem,
  SessionType,
  Student,
} from './types';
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
  getUpcomingClassToday,
  maybeNotifyUpcomingClass,
  requestReminderNotificationPermission,
} from './utils/reminders';
import {
  generateSalt,
  hashPin,
  isBiometricSupported,
  loadAppSettings,
  registerBiometricCredential,
  saveAppSettings,
} from './utils/security';
import { APP_THEMES, applyTheme, isValidThemeId } from './utils/themes';
import {
  formatCourseSchedule,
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
  TermPickerDialog,
  TimePickerDialog,
  WeekdayPickerDialog,
} from './components/SchedulePickers';
import { HomeScreen } from './components/HomeScreen';
import { CourseAttendanceScreen } from './components/CourseAttendanceScreen';
import { StudentsScreen } from './components/StudentsScreen';
import { StudentDetailScreen } from './components/StudentDetailScreen';
import { ReportsScreen } from './components/ReportsScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LockScreen } from './components/LockScreen';
import { EstadyarHubScreen } from './components/EstadyarHubScreen';
import { MaterialsScreen } from './components/MaterialsScreen';
import { FacultyPointsScreen } from './components/FacultyPointsScreen';
import { ScheduleScreen } from './components/ScheduleScreen';

type Page = 'home' | 'course' | 'students' | 'student-detail' | 'reports';

export function App() {
  const [module, setModule] = useState<AppModule>('hub');
  const [db, setDb] = useState<HozorbanDatabaseState>(() => loadDatabase());
  const [materialsState, setMaterialsState] = useState<MaterialsState>(() => loadMaterialsState());
  const [pointsState, setPointsState] = useState<FacultyPointsState>(() => loadFacultyPointsState());
  const [scheduleEvents, setScheduleEvents] = useState<ScheduleEventItem[]>(() =>
    loadScheduleEvents(),
  );
  const [materialsInitialCourseId, setMaterialsInitialCourseId] = useState<number | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [locked, setLocked] = useState<boolean>(() => loadAppSettings().pinEnabled);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  useEffect(() => {
    saveMaterialsState(materialsState);
  }, [materialsState]);

  useEffect(() => {
    saveFacultyPointsState(pointsState);
  }, [pointsState]);

  useEffect(() => {
    saveScheduleEvents(scheduleEvents);
  }, [scheduleEvents]);

  useEffect(() => {
    saveAppSettings(settings);
    applyTheme(settings.theme);
  }, [settings]);

  useEffect(() => {
    void isBiometricSupported().then(setBiometricAvailable);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const normalizeTermKey = (value: string | undefined | null): string =>
    normalizeDigits(normalizePersianText(value ?? '')).trim();

  const allCourses = useMemo(() => getCoursesSorted(db), [db]);

  const availableTerms = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCourses) {
      const raw = c.term?.trim();
      if (!raw) continue;
      const key = normalizeTermKey(raw);
      if (key && !map.has(key)) {
        map.set(key, toPersianDigits(normalizePersianText(raw)));
      }
    }
    return Array.from(map.values()).sort((a, b) => b.localeCompare(a, 'fa'));
  }, [allCourses]);

  const activeTermKey = normalizeTermKey(settings.activeTerm);

  const courses = useMemo(() => {
    if (!activeTermKey) return allCourses;
    return allCourses.filter((c) => normalizeTermKey(c.term) === activeTermKey);
  }, [allCourses, activeTermKey]);

  const visibleCourseIds = useMemo(() => new Set(courses.map((c) => c.id)), [courses]);

  const termCourseStudents = useMemo(() => {
    if (!activeTermKey) return db.courseStudents;
    return db.courseStudents.filter((ref) => visibleCourseIds.has(ref.courseId));
  }, [db.courseStudents, activeTermKey, visibleCourseIds]);

  const termSessions = useMemo(() => {
    if (!activeTermKey) return db.sessions;
    return db.sessions.filter((s) => visibleCourseIds.has(s.courseId));
  }, [db.sessions, activeTermKey, visibleCourseIds]);

  const termStudentCount = useMemo(() => {
    if (!activeTermKey) return db.students.length;
    return new Set(termCourseStudents.map((ref) => ref.studentId)).size;
  }, [activeTermKey, db.students.length, termCourseStudents]);

  const upcomingClass = useMemo(() => {
    return getUpcomingClassToday(courses, new Date(nowTick), settings.reminderMinutesBefore);
  }, [courses, nowTick, settings.reminderMinutesBefore]);

  useEffect(() => {
    if (settings.reminderEnabled && upcomingClass) {
      maybeNotifyUpcomingClass(upcomingClass, settings.reminderMinutesBefore);
    }
  }, [settings.reminderEnabled, settings.reminderMinutesBefore, upcomingClass]);

  const studentCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const ref of termCourseStudents) {
      map[ref.courseId] = (map[ref.courseId] ?? 0) + 1;
    }
    return map;
  }, [termCourseStudents]);

  const sessionCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const s of termSessions) {
      if (s.sessionType === 'CANCELLED') continue;
      map[s.courseId] = (map[s.courseId] ?? 0) + 1;
    }
    return map;
  }, [termSessions]);

  const autoTeaching = useMemo(
    () =>
      computeAutoTeachingCourses(
        allCourses,
        db.courseStudents,
        settings.universityName || 'دانشگاه حضرت معصومه (س)',
      ),
    [allCourses, db.courseStudents, settings.universityName],
  );

  const [page, setPage] = useState<Page>('home');
  const [navOrigin, setNavOrigin] = useState<'home' | 'course'>('home');
  const [selectedCourseId, setSelectedCourseId] = useState<number>(0);
  const [reportsCourseId, setReportsCourseId] = useState<number>(0);
  const [detailStudentId, setDetailStudentId] = useState<number | null>(null);
  // null = no session selected; 0 = unsaved draft session; >0 = saved session id
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [draftMillis, setDraftMillis] = useState<number>(0);
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftSessionType, setDraftSessionType] = useState<SessionType>('REGULAR');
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
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [settingsSection, setSettingsSection] = useState<
    'menu' | 'profile' | 'term' | 'promotion' | 'appearance' | 'reminder' | 'security' | 'backup'
  >('menu');
  const settingsSnapshotRef = useRef<AppSettings | null>(null);
  const openSettingsSubSection = (
    section: 'profile' | 'term' | 'promotion' | 'appearance' | 'reminder' | 'security' | 'backup',
  ) => {
    settingsSnapshotRef.current = { ...settings };
    setSettingsSection(section);
  };
  const cancelSettingsSubSection = () => {
    if (settingsSnapshotRef.current) {
      setSettings(settingsSnapshotRef.current);
      settingsSnapshotRef.current = null;
    }
    setShowPromotionDatePicker(false);
    setShowLastPromotionDatePicker(false);
    setShowSettingsTermPicker(false);
    setSettingsSection('menu');
  };
  const saveSettingsSubSection = () => {
    const activeSection = settingsSection;
    const prevRank = (settingsSnapshotRef.current?.academicRank ?? '').trim();
    const nextRank = (settings.academicRank ?? '').trim();
    settingsSnapshotRef.current = null;
    setShowPromotionDatePicker(false);
    setShowLastPromotionDatePicker(false);
    setShowSettingsTermPicker(false);
    setSettingsSection('menu');

    if (activeSection === 'profile' && nextRank !== prevRank && nextRank !== '') {
      let archivedCount = 0;
      const untaggedCultural = pointsState.entries.filter(
        (e) => e.article === 'cultural' && !e.academicRank?.trim(),
      );
      if (untaggedCultural.length > 0) {
        archivedCount = untaggedCultural.length;
        const archiveLabel = prevRank || 'مرتبه قبلی';
        setPointsState((prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.article === 'cultural' && !e.academicRank?.trim()
              ? { ...e, academicRank: archiveLabel }
              : e,
          ),
        }));
      }
      setMessage(
        archivedCount > 0
          ? `مرتبه علمی به «${nextRank}» تغییر یافت؛ ${toPersianDigits(archivedCount)} فعالیت فرهنگی قبلی در سابقه حفظ شد و امتیاز فرهنگی مرتبه جدید از صفر آغاز شد.`
          : `مرتبه علمی به «${nextRank}» تغییر یافت و امتیاز فرهنگی این مرتبه از صفر محاسبه می‌شود.`,
      );
      return;
    }

    if (activeSection === 'promotion') {
      const win = getPromotionWindow(settings.promotionDate);
      setMessage(
        win
          ? `سال ترفیع ذخیره شد: ${win.startLabel} تا ${win.endLabel}`
          : 'فیلتر سال ترفیع حذف و ذخیره شد.',
      );
    } else {
      setMessage('تغییرات تنظیمات ذخیره شد.');
    }
  };
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreLoadingList, setRestoreLoadingList] = useState(false);
  const [savedBackupFiles, setSavedBackupFiles] = useState<SavedAndroidBackupFile[]>([]);
  const [lastBackupMeta, setLastBackupMeta] = useState<LastBackupMeta | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showWeekdayPicker, setShowWeekdayPicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showTermPicker, setShowTermPicker] = useState(false);
  const [showSettingsTermPicker, setShowSettingsTermPicker] = useState(false);
  const [showPromotionDatePicker, setShowPromotionDatePicker] = useState(false);
  const [showLastPromotionDatePicker, setShowLastPromotionDatePicker] = useState(false);

  const [courseName, setCourseName] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseWeekday, setCourseWeekday] = useState('');
  const [courseTime, setCourseTime] = useState('');
  const [courseTerm, setCourseTerm] = useState('');
  const [courseMaxAbsences, setCourseMaxAbsences] = useState('3');
  const [courseCredits, setCourseCredits] = useState('2');
  const [courseDegreeLevel, setCourseDegreeLevel] = useState<DegreeLevel>('bachelor');
  const [courseTeachingLocation, setCourseTeachingLocation] = useState('');
  const [courseActiveEdit, setCourseActiveEdit] = useState(true);

  const [sessionDate, setSessionDate] = useState(() => persianDate(Date.now()));
  const [sessionNote, setSessionNote] = useState('');
  const [sessionType, setSessionType] = useState<SessionType>('REGULAR');

  const [studentNumber, setStudentNumber] = useState('');
  const [studentFirstName, setStudentFirstName] = useState('');
  const [studentLastName, setStudentLastName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [studentTargetCourseId, setStudentTargetCourseId] = useState<number>(0);
  const [studentFormError, setStudentFormError] = useState('');
  const [showExcelCoursePick, setShowExcelCoursePick] = useState(false);

  const [editStudentTarget, setEditStudentTarget] = useState<Student | null>(null);
  const [editStudentNumber, setEditStudentNumber] = useState('');
  const [editStudentLastName, setEditStudentLastName] = useState('');
  const [editStudentFirstName, setEditStudentFirstName] = useState('');
  const [editStudentPhone, setEditStudentPhone] = useState('');
  const [editStudentNote, setEditStudentNote] = useState('');
  const [editStudentFormError, setEditStudentFormError] = useState('');

  const [message, setMessage] = useState('');
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const universityLogoInputRef = useRef<HTMLInputElement>(null);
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

  const allStudentsSorted = useMemo(() => {
    const list = !activeTermKey
      ? [...db.students]
      : (() => {
          const allowedIds = new Set(termCourseStudents.map((ref) => ref.studentId));
          return db.students.filter((s) => allowedIds.has(s.id));
        })();
    return list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
  }, [db.students, activeTermKey, termCourseStudents]);

  const allReports = useMemo(() => {
    if (!activeTermKey) return getReportsForAllCourses(db);
    return getReportsForAllCourses({
      ...db,
      courses,
      courseStudents: termCourseStudents,
      sessions: termSessions,
    });
  }, [db, activeTermKey, courses, termCourseStudents, termSessions]);

  const studentCoursesMap = useMemo(() => {
    const courseLabelById = new Map<number, string>();
    courses.forEach((c) => courseLabelById.set(c.id, formatCourseWithSchedule(c)));
    const map: Record<number, string[]> = {};
    for (const ref of termCourseStudents) {
      const label = courseLabelById.get(ref.courseId);
      if (!label) continue;
      if (!map[ref.studentId]) map[ref.studentId] = [];
      map[ref.studentId].push(label);
    }
    return map;
  }, [courses, termCourseStudents]);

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
        sessionType: draftSessionType,
      };
    }
    return sessions.find((s) => s.id === activeSessionId) ?? null;
  }, [selectedCourse, activeSessionId, nextSessionNumber, draftMillis, draftNote, draftSessionType, sessions]);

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
      if (module !== 'hozorban') {
        setModule('hub');
        return;
      }
      if (page === 'course' && activeSessionId !== null) {
        setActiveSessionId(null);
      } else if (page === 'student-detail') {
        setDetailStudentId(null);
        setPage('students');
      } else if (
        (page === 'students' || page === 'reports') &&
        navOrigin === 'course' &&
        selectedCourse
      ) {
        setPage('course');
      } else if (page === 'home') {
        setModule('hub');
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
    setEditStudentFormError('');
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
    setEditStudentNote(student.note ?? '');
  };

  const hasAnyOverlay =
    showDatePicker ||
    showWeekdayPicker ||
    showTimePicker ||
    showTermPicker ||
    showSettingsTermPicker ||
    showPromotionDatePicker ||
    showLastPromotionDatePicker ||
    (page === 'course' && activeSessionId !== null) ||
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
    showSettingsDialog ||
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
    if (showTermPicker) {
      setShowTermPicker(false);
      return;
    }
    if (showSettingsTermPicker) {
      setShowSettingsTermPicker(false);
      return;
    }
    if (showPromotionDatePicker) {
      setShowPromotionDatePicker(false);
      return;
    }
    if (showLastPromotionDatePicker) {
      setShowLastPromotionDatePicker(false);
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
    if (showSettingsDialog) {
      if (settingsSection !== 'menu') {
        cancelSettingsSubSection();
      } else {
        setShowSettingsDialog(false);
      }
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

    if (module !== 'hub') {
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
    if ((module !== 'hub' || page !== 'home' || hasAnyOverlay) && !webGuardPushedRef.current) {
      window.history.pushState({ hozorbanGuard: true }, '');
      webGuardPushedRef.current = true;
    }
  }, [module, page, hasAnyOverlay]);

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = selectedCourse?.id ?? studentTargetCourseId;
    const targetCourse = courses.find((c) => c.id === targetId);
    if (!file || !targetCourse) return;

    try {
      const rows = await readStudentRowsFromFile(file);
      const { parsed, skipped } = parseStudentRows(rows);
      if (parsed.length === 0) {
        setMessage('هیچ دانشجویی در فایل پیدا نشد. ساختار فایل اکسل یا RTF را بررسی کنید.');
        return;
      }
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

  const applyBackupText = async (text: string) => {
    const { state, summary, settings: restoredSettings, extras } = parseBackupFileText(text);
    setDb(state);
    if (extras.materialsState) {
      setMaterialsState(extras.materialsState);
    }
    if (extras.pointsState) {
      setPointsState(extras.pointsState);
    }
    if (extras.scheduleEvents) {
      setScheduleEvents(extras.scheduleEvents);
    }
    if (extras.attachments && extras.attachments.length > 0) {
      await importAttachmentsFromBase64(extras.attachments);
    }
    if (restoredSettings) {
      setSettings((prev) => ({
        ...prev,
        ...(typeof restoredSettings.reminderEnabled === 'boolean'
          ? { reminderEnabled: restoredSettings.reminderEnabled }
          : {}),
        ...(typeof restoredSettings.reminderMinutesBefore === 'number'
          ? { reminderMinutesBefore: restoredSettings.reminderMinutesBefore }
          : {}),
        ...(isValidThemeId(restoredSettings.theme) ? { theme: restoredSettings.theme } : {}),
        ...(typeof restoredSettings.activeTerm === 'string'
          ? { activeTerm: restoredSettings.activeTerm }
          : {}),
        ...(typeof restoredSettings.promotionDate === 'string'
          ? { promotionDate: restoredSettings.promotionDate }
          : {}),
        ...(typeof restoredSettings.professorName === 'string'
          ? { professorName: restoredSettings.professorName }
          : {}),
        ...(typeof restoredSettings.faculty === 'string'
          ? { faculty: restoredSettings.faculty }
          : {}),
        ...(typeof restoredSettings.department === 'string'
          ? { department: restoredSettings.department }
          : {}),
        ...(typeof restoredSettings.employmentType === 'string'
          ? { employmentType: restoredSettings.employmentType }
          : {}),
        ...(typeof restoredSettings.academicRank === 'string'
          ? { academicRank: restoredSettings.academicRank }
          : {}),
        ...(typeof restoredSettings.currentGrade === 'string'
          ? { currentGrade: restoredSettings.currentGrade }
          : {}),
        ...(typeof restoredSettings.lastPromotionDate === 'string'
          ? { lastPromotionDate: restoredSettings.lastPromotionDate }
          : {}),
        ...(typeof restoredSettings.requestedGrade === 'string'
          ? { requestedGrade: restoredSettings.requestedGrade }
          : {}),
        ...(typeof restoredSettings.universityName === 'string'
          ? { universityName: restoredSettings.universityName }
          : {}),
        ...(typeof restoredSettings.universityLogoDataUrl === 'string'
          ? { universityLogoDataUrl: restoredSettings.universityLogoDataUrl }
          : {}),
      }));
    }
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
      await applyBackupText(text);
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
          await applyBackupText(res.text);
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
      await applyBackupText(text);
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
    <div className="min-h-screen w-full bg-[#E2EAE7] flex justify-center">
      <div className="w-full max-w-[540px] min-h-screen bg-[#F4F9F7] flex flex-col shadow-lg relative overflow-x-clip">
        {/* Decorative subtle mint background waves */}
        <svg
          aria-hidden="true"
          viewBox="0 0 540 160"
          className="pointer-events-none select-none absolute top-0 inset-x-0 w-full h-[160px] z-0"
          preserveAspectRatio="none"
        >
          <path
            d="M230,0 L540,0 L540,126 C460,118 395,86 340,46 C295,14 260,4 230,0 Z"
            fill="var(--hb-wave-1)"
            fillOpacity="0.65"
          />
          <path
            d="M360,0 L540,0 L540,86 C485,80 435,55 395,25 C378,12 368,4 360,0 Z"
            fill="var(--hb-wave-2)"
            fillOpacity="0.45"
          />
        </svg>

        <svg
          aria-hidden="true"
          viewBox="0 0 540 150"
          className="pointer-events-none select-none fixed bottom-0 w-full max-w-[540px] left-1/2 -translate-x-1/2 h-[150px] z-0"
          preserveAspectRatio="none"
        >
          <path
            d="M170,150 L540,150 L540,18 C470,22 415,62 355,104 C300,140 230,148 170,150 Z"
            fill="var(--hb-wave-3)"
            fillOpacity="0.72"
          />
        </svg>

        {/* Hidden file pickers */}
        <input
          ref={excelInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.rtf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/rtf,text/rtf,*/*"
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

        {/* Clean TopAppBar blending over mint header curve (hidden on Course Overview which has its own themed header card) */}
        {!(module === 'hozorban' && page === 'course' && !activeSession && selectedCourse) && (
        <header
          className={
            module === 'hub'
              ? 'sticky top-0 z-40 min-h-[86px] px-4 py-3 rounded-b-[28px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-[var(--hb-soft-border)] shadow-[0_14px_30px_-14px_rgba(6,78,67,0.22),inset_0_1px_0_rgba(255,255,255,1)] flex items-center justify-between gap-2.5 text-[#0F172A] shrink-0'
              : 'sticky top-0 z-40 min-h-[62px] px-3.5 py-1.5 bg-[var(--hb-page-bg)]/95 backdrop-blur-xl border-b border-[var(--hb-soft-border)]/80 shadow-[0_4px_16px_-12px_rgba(15,23,42,0.16)] flex items-center justify-between gap-2 text-[#0F172A] shrink-0'
          }
        >
          {module === 'hub' ? (
            <>
              {/* Subtle theme accent line along bottom edge of header */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 inset-x-10 h-[2.5px] rounded-full bg-gradient-to-l from-transparent via-[var(--hb-primary)]/45 to-transparent"
              />
              <div className="flex items-center gap-3 min-w-0 flex-1 select-none">
                {/* Sculpted 3D Professor Emblem Badge */}
                <div className="relative w-[58px] h-[58px] rounded-[19px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 p-1.5 shadow-[0_12px_24px_-7px_rgba(6,78,67,0.44),inset_0_2px_2px_rgba(255,255,255,0.34),inset_0_-3px_6px_rgba(0,0,0,0.2)] ring-1 ring-inset ring-amber-200/45 overflow-hidden">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-4 -right-4 w-12 h-12 rounded-full bg-white/26 blur-[6px]"
                  />
                  <img
                    src="/estadyar-logo.png"
                    alt="استادیار"
                    referrerPolicy="no-referrer"
                    className="relative z-10 w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.24)]"
                  />
                </div>

                <div className="min-w-0 flex flex-col justify-center">
                  <h1 className="text-[23.5px] leading-none font-extrabold text-[var(--hb-primary-text)] tracking-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
                    استادیار
                  </h1>
                  <p className="text-[12px] font-semibold text-slate-600 dark:text-slate-300 mt-1.5 leading-none truncate">
                    همراه هوشمند استاد
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <PWAInstallButton />
                <div className="relative flex justify-end">
                  <button
                    type="button"
                    aria-label="گزینه‌ها"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="w-9 h-9 rounded-[12px] bg-gradient-to-b from-white to-slate-50 dark:from-slate-800 dark:to-slate-900 hover:bg-[var(--hb-soft-4)] border border-slate-200/90 dark:border-slate-700 shadow-[0_6px_14px_-6px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-none flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-[var(--hb-primary-text)] cursor-pointer transition"
                  >
                    <MoreVertical className="w-4 h-4" strokeWidth={2} />
                  </button>
                  {menuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                      <div className="absolute left-0 top-10 w-56 rounded-2xl bg-white text-[#0F172A] shadow-xl py-1.5 z-50 border border-slate-100 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setModule('schedule');
                          }}
                          className="w-full text-right px-4 py-3 text-[14px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <CalendarDays className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>برنامه هفتگی و یادآورها</span>
                        </button>
                        <div className="mx-3 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPinInput('');
                            setPinConfirm('');
                            setSettingsSection('menu');
                            setShowSettingsDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Settings className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>تنظیمات</span>
                        </button>
                        <div className="mx-3 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowAboutDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Info className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>درباره سازنده</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : module === 'materials' ? (
            <>
              <div className="flex items-center gap-2 select-none min-w-0">
                <div className="relative w-9 h-9 rounded-[11px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_6px_14px_-5px_rgba(6,78,67,0.45),inset_0_1px_1px_rgba(255,255,255,0.34)] ring-1 ring-inset ring-white/25 overflow-hidden">
                  <svg viewBox="0 0 48 48" className="w-6 h-6" aria-hidden="true">
                    <path
                      d="M9 32 C14 29 19 29.5 24 33 C29 29.5 34 29 39 32 L39 16 C34 13.5 29 14 24 17.5 C19 14 14 13.5 9 16 Z"
                      fill="rgba(255,255,255,0.24)"
                    />
                    <path
                      d="M11 33 C15.5 30.2 19.8 30.6 24 33.8 C28.2 30.6 32.5 30.2 37 33 L37 18.5 C32.5 16 28.2 16.5 24 19.6 C19.8 16.5 15.5 16 11 18.5 Z"
                      fill="#ffffff"
                      fillOpacity="0.97"
                    />
                    <path d="M24 19.6 L24 33.8" stroke="var(--hb-primary-dark)" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
                    <path d="M14.5 23 L21 24 M14.5 26.8 L21 27.8" stroke="var(--hb-primary-dark)" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
                    <path d="M27 24 L33.5 23 M27 27.8 L33.5 26.8" stroke="var(--hb-primary-dark)" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
                    <path d="M31 11 L36 11 L36 21 L33.5 18.5 L31 21 Z" fill="#fcd34d" />
                  </svg>
                </div>
                <h1 className="text-[22px] leading-tight font-extrabold text-[var(--hb-primary-text)] tracking-tight truncate">
                  درس‌بان
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0">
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
                      <div className="absolute left-0 top-11 w-52 rounded-2xl bg-white text-[#0F172A] shadow-xl py-1.5 z-50 border border-slate-100 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPinInput('');
                            setPinConfirm('');
                            setSettingsSection('menu');
                            setShowSettingsDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Settings className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>تنظیمات</span>
                        </button>
                        <div className="mx-3 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowAboutDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Info className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>درباره سازنده</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="بازگشت به استادیار"
                  onClick={requestBack}
                  className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : module === 'points' ? (
            <>
              <div className="flex items-center gap-2 select-none min-w-0">
                <div className="relative w-9 h-9 rounded-[11px] bg-gradient-to-br from-[var(--hb-primary)] via-[var(--hb-primary-dark)] to-[var(--hb-hero-bg)] flex items-center justify-center shrink-0 shadow-[0_6px_14px_-5px_rgba(6,78,67,0.45),inset_0_1px_1px_rgba(255,255,255,0.34)] ring-1 ring-inset ring-amber-200/45 overflow-hidden">
                  <svg viewBox="0 0 48 48" className="w-6 h-6" aria-hidden="true">
                    <path d="M9 32 C5.5 26 6.5 19 10 15" fill="none" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
                    <path d="M39 32 C42.5 26 41.5 19 38 15" fill="none" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
                    <path
                      d="M24 5.5 L37.5 11.2 L36.5 25.5 C35.5 33.2 29.8 39.2 24 42.2 C18.2 39.2 12.5 33.2 11.5 25.5 L10.5 11.2 Z"
                      fill="rgba(255,255,255,0.16)"
                      stroke="#fde68a"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M15.5 28 C18.5 26 21.2 26.5 24 29 C26.8 26.5 29.5 26 32.5 28 L32.5 20 C29.5 18.6 26.8 19.1 24 21.5 C21.2 19.1 18.5 18.6 15.5 20 Z"
                      fill="#ffffff"
                      fillOpacity="0.97"
                    />
                    <path
                      d="M24 10.8 C26.4 13.7 26.4 16.6 24 19 C21.6 16.6 21.6 13.7 24 10.8 Z"
                      fill="#fcd34d"
                    />
                    <circle cx="24" cy="34.2" r="2.2" fill="#fcd34d" />
                  </svg>
                </div>
                <h1 className="text-[22px] leading-tight font-extrabold text-[var(--hb-primary-text)] tracking-tight truncate">
                  رتبه‌بان
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0">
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
                      <div className="absolute left-0 top-11 w-52 rounded-2xl bg-white text-[#0F172A] shadow-xl py-1.5 z-50 border border-slate-100 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPinInput('');
                            setPinConfirm('');
                            setSettingsSection('menu');
                            setShowSettingsDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Settings className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>تنظیمات</span>
                        </button>
                        <div className="mx-3 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowAboutDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Info className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>درباره سازنده</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="بازگشت به استادیار"
                  onClick={requestBack}
                  className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : module === 'schedule' ? (
            <>
              <div className="min-w-[40px]" />
              <h1 className="text-[18px] font-extrabold text-[#0F172A] truncate px-2 text-center">
                برنامه هفتگی و یادآورها
              </h1>
              <button
                type="button"
                aria-label="بازگشت به استادیار"
                onClick={requestBack}
                className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </>
          ) : page === 'home' ? (
            <>
              <div className="flex items-center gap-2 select-none">
                <img
                  src="/hozorban-logo.png"
                  alt="حضوربان"
                  className="w-9 h-9 object-contain shrink-0"
                />
                <h1 className="text-[22px] leading-tight font-extrabold text-[#0F6A52] tracking-tight">
                  حضوربان
                </h1>
              </div>

              <div className="flex items-center gap-1">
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
                      <div className="absolute left-0 top-11 w-52 rounded-2xl bg-white text-[#0F172A] shadow-xl py-1.5 z-50 border border-slate-100 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPinInput('');
                            setPinConfirm('');
                            setSettingsSection('menu');
                            setShowSettingsDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Settings className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>تنظیمات</span>
                        </button>
                        <div className="mx-3 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setShowAboutDialog(true);
                          }}
                          className="w-full text-right px-4 py-3 text-[14.5px] text-[#0F172A] font-semibold hover:bg-[#F8FAFC] cursor-pointer flex items-center gap-2.5 transition"
                        >
                          <Info className="w-4.5 h-4.5 text-[#0F766E] shrink-0" />
                          <span>درباره سازنده</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="بازگشت به استادیار"
                  onClick={() => setModule('hub')}
                  className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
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
                      setCourseTerm(activeCourseForEdit.term ?? '');
                      setCourseMaxAbsences(String(activeCourseForEdit.maxAbsences ?? 3));
                      setCourseActiveEdit(activeCourseForEdit.isActive);
                      setShowEditCourseDialog(true);
                    }}
                    className="p-2 rounded-full hover:bg-slate-100 text-[#0F172A] cursor-pointer transition shrink-0"
                  >
                    <Pencil className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  </button>
                )}
                <div className="flex flex-col min-w-0 leading-tight">
                  <h1 className="text-[17px] font-extrabold text-[#0F172A] truncate">
                    {selectedCourse?.title ?? 'حضوربان'}
                  </h1>
                  {selectedCourse && (
                    <p className="text-[11.5px] font-medium text-slate-500 truncate mt-0.5 tabular-nums">
                      {[
                        formatCourseSchedule(selectedCourse),
                        selectedCourse.term?.trim() ? `ترم ${selectedCourse.term.trim()}` : '',
                        selectedCourse.description?.trim() ?? '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'ثبت حضور و غیاب'}
                    </p>
                  )}
                </div>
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
                {page === 'students' || page === 'reports' ? (
                  <img
                    src="/hozorban-logo.png"
                    alt="حضوربان"
                    className="w-9 h-9 object-contain shrink-0"
                  />
                ) : page === 'student-detail' && detailStudent ? (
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
                        setCourseTerm(activeCourseForEdit.term ?? '');
                        setCourseMaxAbsences(String(activeCourseForEdit.maxAbsences ?? 3));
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

              {page === 'course' && selectedCourse ? (
                <div className="flex flex-col items-center min-w-0 px-2 leading-tight">
                  <h1 className="text-[17.5px] font-extrabold text-[#0F172A] truncate max-w-full">
                    {selectedCourse.title}
                  </h1>
                  <p className="text-[11.5px] font-medium text-slate-500 truncate max-w-full mt-0.5 tabular-nums">
                    {[
                      formatCourseSchedule(selectedCourse),
                      selectedCourse.term?.trim() ? `ترم ${selectedCourse.term.trim()}` : '',
                      selectedCourse.description?.trim() ?? '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || (selectedCourse.isActive ? 'مدیریت جلسات کلاس' : 'کلاس آرشیوشده')}
                  </p>
                </div>
              ) : (
                <h1 className="text-[18px] font-extrabold text-[#0F172A] truncate px-2 text-center">
                  {page === 'reports'
                    ? 'گزارشات'
                    : page === 'students'
                      ? 'لیست دانشجویان'
                      : page === 'student-detail'
                        ? 'مشخصات دانشجو'
                        : 'حضوربان'}
                </h1>
              )}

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
        )}

        {/* Main Content */}
        <main className="relative flex-1 flex flex-col overflow-y-auto">
          {module === 'hub' && (
            <EstadyarHubScreen
              activeTerm={settings.activeTerm}
              promotionDate={settings.promotionDate}
              academicRank={settings.academicRank}
              coursesCount={courses.length}
              studentsCount={termStudentCount}
              upcomingCourse={upcomingClass?.course ?? null}
              upcomingLabel={
                upcomingClass
                  ? `${formatCourseSchedule(upcomingClass.course)} · ${toPersianDigits(upcomingClass.minutesUntil)} دقیقه دیگر`
                  : undefined
              }
              materialsState={materialsState}
              pointsState={pointsState}
              extraEducationalScore={autoTeaching.totalEffectiveCredits}
              onOpenModule={(target) => {
                if (target === 'hozorban') {
                  setPage('home');
                  setNavOrigin('home');
                  setSelectedCourseId(0);
                  setActiveSessionId(null);
                } else if (target === 'materials') {
                  setMaterialsInitialCourseId(null);
                }
                setModule(target);
              }}
            />
          )}

          {module === 'materials' && (
            <MaterialsScreen
              courses={allCourses}
              activeTerm={settings.activeTerm}
              initialCourseId={materialsInitialCourseId}
              professorName={settings.professorName}
              universityName={settings.universityName}
              universityLogoSrc={settings.universityLogoDataUrl || '/university-logo.png'}
              state={materialsState}
              onChange={setMaterialsState}
              onNotify={(msg) => setMessage(msg)}
            />
          )}

          {module === 'points' && (
            <FacultyPointsScreen
              theme={settings.theme ?? 'emerald'}
              promotionDate={settings.promotionDate}
              professorName={settings.professorName}
              faculty={settings.faculty}
              department={settings.department}
              employmentType={settings.employmentType}
              academicRank={settings.academicRank}
              currentGrade={settings.currentGrade}
              lastPromotionDate={settings.lastPromotionDate}
              requestedGrade={settings.requestedGrade}
              universityName={settings.universityName}
              universityLogoSrc={settings.universityLogoDataUrl || '/university-logo.png'}
              autoTeaching={autoTeaching}
              state={pointsState}
              onChange={setPointsState}
              onOpenPromotionSettings={() => {
                openSettingsSubSection('promotion');
                setShowSettingsDialog(true);
              }}
              onNotify={(msg) => setMessage(msg)}
            />
          )}

          {module === 'schedule' && (
            <ScheduleScreen
              courses={courses}
              events={scheduleEvents}
              promotionDate={settings.promotionDate}
              onChangeEvents={setScheduleEvents}
              onOpenCourse={(courseId) => {
                setModule('hozorban');
                handleOpenCourse(courseId);
              }}
              onNotify={(msg) => setMessage(msg)}
            />
          )}

          {module === 'hozorban' && page === 'home' && (
            <HomeScreen
              courses={courses}
              totalStudentsCount={termStudentCount}
              studentCounts={studentCounts}
              sessionCounts={sessionCounts}
              upcomingClass={upcomingClass}
              theme={settings.theme ?? 'emerald'}
              activeTerm={settings.activeTerm}
              onAdd={() => {
                setCourseName('');
                setCourseDescription('');
                setCourseWeekday('');
                setCourseTime('');
                setCourseTerm(settings.activeTerm ?? '');
                setCourseMaxAbsences('3');
                setCourseCredits('2');
                setCourseDegreeLevel('bachelor');
                setCourseTeachingLocation('');
                setShowCourseDialog(true);
              }}
              onOpen={(c) => handleOpenCourse(c.id)}
              onEdit={(c) => {
                setCourseModalTarget(c);
                setCourseName(c.title);
                setCourseDescription(c.description);
                setCourseWeekday(c.weekday);
                setCourseTime(c.classTime);
                setCourseTerm(c.term ?? '');
                setCourseMaxAbsences(String(c.maxAbsences ?? 3));
                setCourseCredits(String(c.credits ?? 2));
                setCourseDegreeLevel(c.degreeLevel ?? 'bachelor');
                setCourseTeachingLocation(c.teachingLocation ?? '');
                setCourseActiveEdit(c.isActive);
                setShowEditCourseDialog(true);
              }}
              onDelete={(c) => {
                setCourseModalTarget(c);
                setShowDeleteCourse(true);
              }}
            />
          )}

          {module === 'hozorban' && page === 'course' && selectedCourse && (
            <CourseAttendanceScreen
              course={selectedCourse}
              students={students}
              sessions={sessions}
              activeSession={activeSession}
              draftSeq={draftSeq}
              initialRecords={initialAttendanceRecords}
              studentReports={reports}
              dirty={attendanceDirty}
              onSelectSession={(sessionId) =>
                guarded(() => {
                  setActiveSessionId(sessionId);
                })
              }
              onNewSessionClick={() => {
                if (!selectedCourse.isActive) {
                  setMessage('این کلاس آرشیو شده است؛ ابتدا آن را از ویرایش کلاس فعال کنید.');
                  return;
                }
                if (students.length === 0) {
                  setMessage('ابتدا دانشجو به کلاس اضافه کنید.');
                  return;
                }
                setSessionDate(persianDate(Date.now()));
                setSessionNote('');
                setSessionType('REGULAR');
                setShowSessionDialog(true);
              }}
              onAddStudentClick={() => {
                setStudentFormError('');
                setShowStudentDialog(true);
              }}
              onImportExcelClick={() => excelInputRef.current?.click()}
              onDownloadExcelTemplate={() => void handleDownloadExcelTemplate()}
              onBack={requestBack}
              onEditCourse={() => {
                setCourseModalTarget(selectedCourse);
                setCourseName(selectedCourse.title);
                setCourseDescription(selectedCourse.description);
                setCourseWeekday(selectedCourse.weekday);
                setCourseTime(selectedCourse.classTime);
                setCourseTerm(selectedCourse.term ?? '');
                setCourseMaxAbsences(String(selectedCourse.maxAbsences ?? 3));
                setCourseCredits(String(selectedCourse.credits ?? 2));
                setCourseDegreeLevel(selectedCourse.degreeLevel ?? 'bachelor');
                setCourseTeachingLocation(selectedCourse.teachingLocation ?? '');
                setCourseActiveEdit(selectedCourse.isActive);
                setShowEditCourseDialog(true);
              }}
              onOpenMaterials={() => {
                guarded(() => {
                  setMaterialsInitialCourseId(selectedCourse.id);
                  setModule('materials');
                });
              }}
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
                  setDraftSessionType(updated.sessionType ?? 'REGULAR');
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

          {module === 'hozorban' && page === 'students' && (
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
                setStudentFormError('');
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
              onNotify={(msg) => setMessage(msg)}
            />
          )}

          {module === 'hozorban' && page === 'student-detail' && detailStudent && (
            <StudentDetailScreen
              student={detailStudent}
              enrolledCourses={detailEnrolledCourses}
              selectedCourseId={selectedCourseId}
              sessions={db.sessions}
              attendance={db.attendance}
              onNotify={(msg) => setMessage(msg)}
            />
          )}

          {module === 'hozorban' && page === 'reports' && (
            <ReportsScreen
              courses={courses}
              selectedCourse={reportsCourse}
              onSelectCourse={(id) => setReportsCourseId(id)}
              students={reportsStudents}
              sessions={reportsSessions}
              attendance={db.attendance}
              reports={reportsList}
              onNotify={(msg) => setMessage(msg)}
              onUpdateMaxAbsences={(courseId, maxAbsences) => {
                setDb((prev) => {
                  const target = prev.courses.find((c) => c.id === courseId);
                  if (!target) return prev;
                  return updateCourseInState(prev, { ...target, maxAbsences });
                });
              }}
            />
          )}
        </main>

        {/* Floating Rounded Bottom NavigationBar (only inside Hozorban module) */}
        {module === 'hozorban' && (
          <div className="sticky bottom-0 z-30 px-2.5 pb-2 pt-1 bg-transparent shrink-0 pointer-events-none">
            <nav className="pointer-events-auto h-[68px] px-2 bg-white/95 backdrop-blur rounded-[24px] border border-white shadow-[0_2px_20px_rgba(15,23,42,0.08)] flex items-center justify-around">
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
                className="relative flex-1 flex items-center justify-center h-full cursor-pointer"
              >
                <div
                  className={`flex flex-col items-center justify-center gap-0.5 px-5 py-1.5 rounded-[18px] transition-colors ${
                    page === 'home' || page === 'course'
                      ? 'bg-[#DCF5EC] text-[#0F6A52]'
                      : 'text-[#334155]'
                  }`}
                >
                  <Home className="w-5 h-5" strokeWidth={page === 'home' || page === 'course' ? 2.4 : 2} />
                  <span
                    className={`text-[12px] leading-tight ${
                      page === 'home' || page === 'course' ? 'font-extrabold' : 'font-semibold text-slate-600'
                    }`}
                  >
                    کلاس‌ها
                  </span>
                </div>
                {(page === 'home' || page === 'course') && (
                  <span className="absolute bottom-0 w-12 h-[3px] rounded-full bg-[#0F766E]" />
                )}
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
                className="relative flex-1 flex items-center justify-center h-full cursor-pointer"
              >
                <div
                  className={`flex flex-col items-center justify-center gap-0.5 px-5 py-1.5 rounded-[18px] transition-colors ${
                    page === 'reports' ? 'bg-[#DCF5EC] text-[#0F6A52]' : 'text-[#334155]'
                  }`}
                >
                  <BarChart2 className="w-5 h-5" strokeWidth={page === 'reports' ? 2.4 : 2} />
                  <span
                    className={`text-[12px] leading-tight ${
                      page === 'reports' ? 'font-extrabold' : 'font-semibold text-slate-600'
                    }`}
                  >
                    گزارش‌ها
                  </span>
                </div>
                {page === 'reports' && (
                  <span className="absolute bottom-0 w-12 h-[3px] rounded-full bg-[#0F766E]" />
                )}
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
                className="relative flex-1 flex items-center justify-center h-full cursor-pointer"
              >
                <div
                  className={`flex flex-col items-center justify-center gap-0.5 px-5 py-1.5 rounded-[18px] transition-colors ${
                    page === 'students' || page === 'student-detail'
                      ? 'bg-[#DCF5EC] text-[#0F6A52]'
                      : 'text-[#334155]'
                  }`}
                >
                  <Users
                    className="w-5 h-5"
                    strokeWidth={page === 'students' || page === 'student-detail' ? 2.4 : 2}
                  />
                  <span
                    className={`text-[12px] leading-tight ${
                      page === 'students' || page === 'student-detail'
                        ? 'font-extrabold'
                        : 'font-semibold text-slate-600'
                    }`}
                  >
                    دانشجویان
                  </span>
                </div>
                {(page === 'students' || page === 'student-detail') && (
                  <span className="absolute bottom-0 w-12 h-[3px] rounded-full bg-[#0F766E]" />
                )}
              </button>
            </nav>
          </div>
        )}

        {/* Dialog: New Course */}
        <ModalDialog
          open={showCourseDialog}
          onClose={() => {
            setShowCourseDialog(false);
            setShowWeekdayPicker(false);
            setShowTimePicker(false);
            setShowTermPicker(false);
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
                  setShowTermPicker(false);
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
                  const term = normalizePersianText(courseTerm);
                  const maxAbs = Number.parseInt(normalizeDigits(courseMaxAbsences) || '3', 10);
                  const parsedCredits = Number.parseFloat(
                    normalizeDigits(courseCredits).replace(',', '.'),
                  );
                  const cleanCredits =
                    Number.isFinite(parsedCredits) && parsedCredits > 0 ? parsedCredits : 2;
                  setDb((prev) =>
                    addCourseToState(prev, {
                      title,
                      description,
                      weekday,
                      classTime,
                      term: term || undefined,
                      maxAbsences: Number.isNaN(maxAbs) ? 3 : Math.max(0, maxAbs),
                      credits: cleanCredits,
                      degreeLevel: courseDegreeLevel,
                      teachingLocation: courseTeachingLocation.trim() || undefined,
                    }).state,
                  );
                  setMessage(`کلاس «${title}» با موفقیت ثبت شد.`);
                  setCourseName('');
                  setCourseDescription('');
                  setCourseWeekday('');
                  setCourseTime('');
                  setCourseTerm('');
                  setCourseMaxAbsences('3');
                  setCourseCredits('2');
                  setCourseDegreeLevel('bachelor');
                  setCourseTeachingLocation('');
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setShowTermPicker(false);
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
            {/* Course credits selector (1, 2, 3, 4 chips) */}
            <div className="flex flex-col gap-1.5 px-0.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-slate-700">تعداد واحد درس:</span>
                <span className="text-[11px] text-slate-500">ضریب ۲ برای ۴۰ دانشجو و بیشتر</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {['1', '2', '3', '4'].map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setCourseCredits(unit)}
                    className={`h-[38px] rounded-xl text-[13.5px] font-extrabold cursor-pointer transition-colors ${
                      courseCredits === unit
                        ? 'bg-[var(--hb-primary)] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {toPersianDigits(unit)} واحد
                  </button>
                ))}
              </div>
            </div>
            {/* Degree level selector for Promotion Form Page 2 */}
            <div className="flex flex-col gap-1 px-0.5">
              <span className="text-[12px] font-semibold text-slate-600">مقطع تدریس (فرم ترفیع):</span>
              <div className="grid grid-cols-4 gap-1.5">
                {DEGREE_LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setCourseDegreeLevel(lvl.id)}
                    className={`h-[34px] rounded-xl text-[11.5px] font-bold cursor-pointer transition-colors ${
                      courseDegreeLevel === lvl.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {lvl.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            <SchedulePickerField
              icon="term"
              value={courseTerm}
              placeholder="ترم تحصیلی (اختیاری — انتخاب نیمسال و سال)"
              onClick={() => setShowTermPicker(true)}
            />
            <input
              type="text"
              value={courseTeachingLocation}
              onChange={(e) => setCourseTeachingLocation(e.target.value)}
              placeholder="محل تدریس (اختیاری — پیش‌فرض نام دانشگاه)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[13.5px] focus:outline-none focus:border-[#2FA06A]"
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
            <label className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <span className="text-[13px] text-slate-600">سقف غیبت مجاز (بیش از آن = منع از امتحان):</span>
              <input
                type="number"
                min={0}
                max={30}
                value={courseMaxAbsences}
                onChange={(e) => setCourseMaxAbsences(e.target.value)}
                className="w-20 px-2.5 py-1.5 rounded-xl border border-gray-300 text-center text-[14px] font-bold focus:outline-none focus:border-[#0F766E]"
              />
            </label>
          </div>
        </ModalDialog>

        {/* Dialog: Edit Course (includes active toggle + delete course) */}
        <ModalDialog
          open={showEditCourseDialog}
          onClose={() => {
            setShowEditCourseDialog(false);
            setShowWeekdayPicker(false);
            setShowTimePicker(false);
            setShowTermPicker(false);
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
                  setShowTermPicker(false);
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
                  setShowTermPicker(false);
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
                  const maxAbs = Number.parseInt(normalizeDigits(courseMaxAbsences) || '3', 10);
                  const parsedCredits = Number.parseFloat(
                    normalizeDigits(courseCredits).replace(',', '.'),
                  );
                  const cleanCredits =
                    Number.isFinite(parsedCredits) && parsedCredits > 0 ? parsedCredits : 2;
                  setDb((prev) =>
                    updateCourseInState(prev, {
                      ...activeCourseForEdit,
                      title: normalizePersianText(courseName),
                      description: courseDescription.trim(),
                      weekday: courseWeekday.trim(),
                      classTime: courseTime.trim(),
                      term: normalizePersianText(courseTerm) || undefined,
                      maxAbsences: Number.isNaN(maxAbs) ? 3 : Math.max(0, maxAbs),
                      credits: cleanCredits,
                      degreeLevel: courseDegreeLevel,
                      teachingLocation: courseTeachingLocation.trim() || undefined,
                      isActive: courseActiveEdit,
                    }),
                  );
                  setShowWeekdayPicker(false);
                  setShowTimePicker(false);
                  setShowTermPicker(false);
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
            {/* Course credits selector (1, 2, 3, 4 chips) */}
            <div className="flex flex-col gap-1.5 px-0.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-slate-700">تعداد واحد درس:</span>
                <span className="text-[11px] text-slate-500">ضریب ۲ برای ۴۰ دانشجو و بیشتر</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {['1', '2', '3', '4'].map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setCourseCredits(unit)}
                    className={`h-[38px] rounded-xl text-[13.5px] font-extrabold cursor-pointer transition-colors ${
                      courseCredits === unit
                        ? 'bg-[var(--hb-primary)] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {toPersianDigits(unit)} واحد
                  </button>
                ))}
              </div>
            </div>
            {/* Degree level selector for Promotion Form Page 2 */}
            <div className="flex flex-col gap-1 px-0.5">
              <span className="text-[12px] font-semibold text-slate-600">مقطع تدریس (فرم ترفیع):</span>
              <div className="grid grid-cols-4 gap-1.5">
                {DEGREE_LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setCourseDegreeLevel(lvl.id)}
                    className={`h-[34px] rounded-xl text-[11.5px] font-bold cursor-pointer transition-colors ${
                      courseDegreeLevel === lvl.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {lvl.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            <SchedulePickerField
              icon="term"
              value={courseTerm}
              placeholder="ترم تحصیلی (انتخاب نیمسال و سال)"
              onClick={() => setShowTermPicker(true)}
            />
            <input
              type="text"
              value={courseTeachingLocation}
              onChange={(e) => setCourseTeachingLocation(e.target.value)}
              placeholder="محل تدریس (اختیاری — پیش‌فرض نام دانشگاه)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[13.5px] focus:outline-none focus:border-[#2FA06A]"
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
            <label className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <span className="text-[13px] text-slate-600">سقف غیبت مجاز (بیش از آن = منع از امتحان):</span>
              <input
                type="number"
                min={0}
                max={30}
                value={courseMaxAbsences}
                onChange={(e) => setCourseMaxAbsences(e.target.value)}
                className="w-20 px-2.5 py-1.5 rounded-xl border border-gray-300 text-center text-[14px] font-bold focus:outline-none focus:border-[#0F766E]"
              />
            </label>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[14px] text-gray-700">وضعیت کلاس (آرشیو)</span>
              <button
                type="button"
                onClick={() => setCourseActiveEdit((a) => !a)}
                className={`px-3 py-1 rounded-full text-[13px] font-semibold cursor-pointer ${
                  courseActiveEdit
                    ? 'bg-[#DCF5EC] text-[#0F6A52]'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {courseActiveEdit ? 'فعال' : 'آرشیو‌شده'}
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

        <TermPickerDialog
          open={(showCourseDialog || showEditCourseDialog) && showTermPicker}
          initial={courseTerm}
          onConfirm={(t) => setCourseTerm(t)}
          onDismiss={() => setShowTermPicker(false)}
        />

        <TermPickerDialog
          open={showSettingsDialog && showSettingsTermPicker}
          initial={settings.activeTerm ?? ''}
          onConfirm={(t) => {
            const clean = t.trim();
            setSettings((prev) => ({ ...prev, activeTerm: clean || undefined }));
            setSelectedCourseId(0);
            setReportsCourseId(0);
            setActiveSessionId(null);
            setMessage(
              clean
                ? `نمایش اطلاعات به «${clean}» محدود شد.`
                : 'نمایش همه‌ی نیمسال‌ها فعال شد.',
            );
          }}
          onDismiss={() => setShowSettingsTermPicker(false)}
        />

        <JalaliDatePickerDialog
          open={showSettingsDialog && showPromotionDatePicker}
          initial={settings.promotionDate || persianDate(Date.now())}
          onDismiss={() => setShowPromotionDatePicker(false)}
          onConfirm={(picked) => {
            const win = getPromotionWindow(picked);
            setSettings((prev) => ({ ...prev, promotionDate: win?.startDate ?? picked }));
            setShowPromotionDatePicker(false);
          }}
        />

        <JalaliDatePickerDialog
          open={showSettingsDialog && showLastPromotionDatePicker}
          initial={settings.lastPromotionDate || settings.promotionDate || persianDate(Date.now())}
          onDismiss={() => setShowLastPromotionDatePicker(false)}
          onConfirm={(picked) => {
            setSettings((prev) => ({ ...prev, lastPromotionDate: picked }));
            setShowLastPromotionDatePicker(false);
          }}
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
                    setDraftSessionType(sessionType);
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
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-slate-600">نوع جلسه</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['REGULAR', 'عادی'],
                    ['MAKEUP', 'جبرانی'],
                    ['CANCELLED', 'تعطیل/کنسل'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSessionType(type)}
                    className={`py-2 px-2 rounded-xl text-[12px] font-bold transition cursor-pointer ${
                      sessionType === type
                        ? type === 'CANCELLED'
                          ? 'bg-slate-700 text-white'
                          : type === 'MAKEUP'
                            ? 'bg-[#3730A3] text-white'
                            : 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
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
          onClose={() => {
            setStudentFormError('');
            setShowStudentDialog(false);
          }}
          title="افزودن دانشجو"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setStudentFormError('');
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
                <span>اکسل / RTF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStudentFormError('');
                  setShowStudentDialog(false);
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = selectedCourse?.id ?? studentTargetCourseId;
                  if (!targetId) {
                    setStudentFormError('لطفاً ابتدا یک کلاس انتخاب کنید.');
                    return;
                  }
                  const number = normalizeDigits(studentNumber).replace(/\s+/g, '');
                  const last = normalizePersianText(studentLastName);
                  const first = normalizePersianText(studentFirstName);
                  const name = normalizePersianText(`${last} ${first}`);
                  const phone = normalizeDigits(studentPhone).replace(/\s+/g, '');

                  if (!number) {
                    setStudentFormError('کد دانشجو نمی‌تواند خالی باشد.');
                    return;
                  }
                  if (!/^[0-9A-Za-z-]+$/.test(number)) {
                    setStudentFormError('کد دانشجو فقط می‌تواند شامل عدد یا حروف انگلیسی باشد.');
                    return;
                  }
                  if (!name) {
                    setStudentFormError('لطفاً نام یا نام خانوادگی دانشجو را وارد کنید.');
                    return;
                  }
                  if (phone && !/^[+0-9()-]{7,15}$/.test(phone)) {
                    setStudentFormError('شماره تماس معتبر نیست (حداقل ۷ رقم وارد کنید).');
                    return;
                  }

                  const existing = db.students.find(
                    (s) => normalizeDigits(s.studentNumber).replace(/\s+/g, '') === number,
                  );
                  const targetCourseTitle =
                    courses.find((c) => c.id === targetId)?.title ?? 'این کلاس';

                  if (existing) {
                    const alreadyInTarget = db.courseStudents.some(
                      (cs) => cs.courseId === targetId && cs.studentId === existing.id,
                    );
                    if (alreadyInTarget) {
                      setStudentFormError(
                        `کد دانشجو «${toPersianDigits(number)}» قبلاً در کلاس «${targetCourseTitle}» برای «${existing.fullName}» ثبت شده است.`,
                      );
                      return;
                    }
                    const existingNormName = normalizePersianText(existing.fullName).toLowerCase();
                    if (existingNormName !== name.toLowerCase()) {
                      setStudentFormError(
                        `کد دانشجو «${toPersianDigits(number)}» قبلاً برای «${existing.fullName}» ثبت شده است. اگر قصد افزودن همین دانشجو به این کلاس را دارید، نام را مطابق نام قبلی وارد کنید یا کد را اصلاح نمایید.`,
                      );
                      return;
                    }
                  }

                  setStudentFormError('');
                  setDb((prev) =>
                    addOrLinkStudentToCourse(prev, targetId, {
                      studentNumber: number,
                      firstName: first || undefined,
                      lastName: last || undefined,
                      fullName: name,
                      phone,
                      note: studentNote.trim() || undefined,
                    }).state,
                  );
                  setStudentNumber('');
                  setStudentFirstName('');
                  setStudentLastName('');
                  setStudentPhone('');
                  setStudentNote('');
                  setShowStudentDialog(false);
                  if (page === 'course' && activeSessionId !== null && selectedCourse?.id === targetId) {
                    setAttendanceDirty(true);
                    setMessage('دانشجو اضافه شد؛ اطلاعات حضور و غیاب قبلی حفظ شد.');
                  } else if (existing) {
                    setMessage(
                      `دانشجو «${existing.fullName}» (موجود در کلاس‌های دیگر) به کلاس «${targetCourseTitle}» اضافه شد.`,
                    );
                  } else {
                    setMessage(`دانشجو «${name}» به کلاس «${targetCourseTitle}» اضافه شد.`);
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
            {studentFormError && (
              <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3 py-2.5 flex items-start gap-2 text-[12.5px] font-semibold text-[#BE123C] leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{studentFormError}</span>
              </div>
            )}
            {!selectedCourse && courses.length > 0 && (
              <select
                value={studentTargetCourseId || courses[0].id}
                onChange={(e) => {
                  setStudentTargetCourseId(Number(e.target.value));
                  if (studentFormError) setStudentFormError('');
                }}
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
              onChange={(e) => {
                setStudentNumber(e.target.value);
                if (studentFormError) setStudentFormError('');
              }}
              placeholder="کد دانشجو"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={studentLastName}
              onChange={(e) => {
                setStudentLastName(e.target.value);
                if (studentFormError) setStudentFormError('');
              }}
              placeholder="نام خانوادگی"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={studentFirstName}
              onChange={(e) => {
                setStudentFirstName(e.target.value);
                if (studentFormError) setStudentFormError('');
              }}
              placeholder="نام"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="tel"
              value={studentPhone}
              onChange={(e) => {
                setStudentPhone(e.target.value);
                if (studentFormError) setStudentFormError('');
              }}
              placeholder="شماره تماس (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <textarea
              rows={2}
              value={studentNote}
              onChange={(e) => setStudentNote(e.target.value)}
              placeholder="یادداشت دائمی دانشجو (اختیاری — مثلاً گروه پروژه یا وضعیت خاص)"
              className="w-full px-3 py-2 rounded-xl border border-gray-300 text-[13.5px] focus:outline-none focus:border-[#0F766E] resize-none"
            />
          </div>
        </ModalDialog>

        {/* Dialog: Edit Student */}
        <ModalDialog
          open={editStudentTarget !== null}
          onClose={() => {
            setEditStudentFormError('');
            setEditStudentTarget(null);
          }}
          title="ویرایش مشخصات دانشجو"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setEditStudentFormError('');
                  setEditStudentTarget(null);
                }}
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
                  if (!number) {
                    setEditStudentFormError('کد دانشجو نمی‌تواند خالی باشد.');
                    return;
                  }
                  if (!/^[0-9A-Za-z-]+$/.test(number)) {
                    setEditStudentFormError('کد دانشجو فقط می‌تواند شامل عدد یا حروف انگلیسی باشد.');
                    return;
                  }
                  if (!name) {
                    setEditStudentFormError('لطفاً نام یا نام خانوادگی دانشجو را وارد کنید.');
                    return;
                  }
                  if (phone && !/^[+0-9()-]{7,15}$/.test(phone)) {
                    setEditStudentFormError('شماره تماس معتبر نیست (حداقل ۷ رقم وارد کنید).');
                    return;
                  }
                  const duplicate = db.students.find(
                    (s) =>
                      s.id !== editStudentTarget.id &&
                      normalizeDigits(s.studentNumber).replace(/\s+/g, '') === number,
                  );
                  if (duplicate) {
                    setEditStudentFormError(
                      `کد دانشجو «${toPersianDigits(number)}» قبلاً برای «${duplicate.fullName}» ثبت شده است.`,
                    );
                    return;
                  }
                  setEditStudentFormError('');
                  setDb((prev) =>
                    updateStudentInState(prev, {
                      ...editStudentTarget,
                      studentNumber: number,
                      firstName: first || undefined,
                      lastName: last || undefined,
                      fullName: name,
                      phone,
                      note: editStudentNote.trim() || undefined,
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
            {editStudentFormError && (
              <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3 py-2.5 flex items-start gap-2 text-[12.5px] font-semibold text-[#BE123C] leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editStudentFormError}</span>
              </div>
            )}
            <input
              type="text"
              inputMode="numeric"
              value={editStudentNumber}
              onChange={(e) => {
                setEditStudentNumber(e.target.value);
                if (editStudentFormError) setEditStudentFormError('');
              }}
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
              onChange={(e) => {
                setEditStudentLastName(e.target.value);
                if (editStudentFormError) setEditStudentFormError('');
              }}
              placeholder="نام خانوادگی"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="text"
              value={editStudentFirstName}
              onChange={(e) => {
                setEditStudentFirstName(e.target.value);
                if (editStudentFormError) setEditStudentFormError('');
              }}
              placeholder="نام"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <input
              type="tel"
              value={editStudentPhone}
              onChange={(e) => {
                setEditStudentPhone(e.target.value);
                if (editStudentFormError) setEditStudentFormError('');
              }}
              placeholder="شماره تماس (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
            />
            <textarea
              rows={2}
              value={editStudentNote}
              onChange={(e) => setEditStudentNote(e.target.value)}
              placeholder="یادداشت دائمی دانشجو (اختیاری)"
              className="w-full px-3 py-2 rounded-xl border border-gray-300 text-[13.5px] focus:outline-none focus:border-[#0F766E] resize-none"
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
                انتخاب فایل (اکسل / RTF)
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <p className="text-[13.5px] text-gray-600">
              دانشجویان فایل (اکسل یا RTF) به کدام کلاس اضافه شوند؟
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
              فایل پشتیبان یکپارچه شامل همه‌ی بخش‌های <strong>استادیار</strong> (حضوربان، درس‌بان،
              رتبه‌بان، برنامه هفتگی، فایل‌های پیوست و تنظیمات) است. محل ذخیره‌سازی را
              انتخاب کنید:
            </p>

            <button
              type="button"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true);
                try {
                  const attachments = await exportAllAttachmentsAsBase64();
                  const res = await saveBackupWithLocationPicker(
                    db,
                    {
                      reminderEnabled: settings.reminderEnabled,
                      reminderMinutesBefore: settings.reminderMinutesBefore,
                      theme: settings.theme ?? 'emerald',
                      activeTerm: settings.activeTerm,
                      promotionDate: settings.promotionDate,
                      professorName: settings.professorName,
                      faculty: settings.faculty,
                      department: settings.department,
                      employmentType: settings.employmentType,
                      academicRank: settings.academicRank,
                      currentGrade: settings.currentGrade,
                      lastPromotionDate: settings.lastPromotionDate,
                      requestedGrade: settings.requestedGrade,
                      universityName: settings.universityName,
                      universityLogoDataUrl: settings.universityLogoDataUrl,
                    },
                    {
                      materialsState,
                      pointsState,
                      scheduleEvents,
                      attachments,
                    },
                  );
                  setShowBackupDialog(false);
                  if (res.status === 'saved') {
                    setMessage(
                      `فایل پشتیبان کامل استادیار (${res.filename}) آماده شد و در محل انتخابی شما ذخیره یا ارسال گردید.`,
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
                    const attachments = await exportAllAttachmentsAsBase64();
                    const savedPath = await saveBackupToDocumentsFolder(
                      db,
                      {
                        reminderEnabled: settings.reminderEnabled,
                        reminderMinutesBefore: settings.reminderMinutesBefore,
                        theme: settings.theme ?? 'emerald',
                        activeTerm: settings.activeTerm,
                        promotionDate: settings.promotionDate,
                        professorName: settings.professorName,
                        faculty: settings.faculty,
                        department: settings.department,
                        employmentType: settings.employmentType,
                        academicRank: settings.academicRank,
                        currentGrade: settings.currentGrade,
                        lastPromotionDate: settings.lastPromotionDate,
                        requestedGrade: settings.requestedGrade,
                        universityName: settings.universityName,
                        universityLogoDataUrl: settings.universityLogoDataUrl,
                      },
                      {
                        materialsState,
                        pointsState,
                        scheduleEvents,
                        attachments,
                      },
                    );
                    setShowBackupDialog(false);
                    setMessage(`فایل پشتیبان کامل با موفقیت در مسیر «${savedPath}» ذخیره شد.`);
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
              سوابق قدیمی‌تر حضوربان نیز همچنان در بخش بازیابی پشتیبانی می‌شوند.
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
                استادیار — همراه هوشمند استاد
              </p>
              <p className="text-[13.5px] text-gray-700">
                دستیار جامع اساتید دانشگاه برای مدیریت کلاس و حضور و غیاب، منابع و برگه امتحان،
                برنامه هفتگی و تهیه خودکار فرم رسمی ترفیع؛ کاملاً آفلاین و امن.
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

        {/* Dialog: Categorized Settings */}
        <ModalDialog
          open={showSettingsDialog}
          onClose={() => {
            if (settingsSection !== 'menu') {
              cancelSettingsSubSection();
            }
            setShowSettingsDialog(false);
            setSettingsSection('menu');
          }}
          title={
            settingsSection === 'profile'
              ? 'مشخصات استاد و دانشگاه'
              : settingsSection === 'term'
                ? 'نیمسال تحصیلی'
                : settingsSection === 'promotion'
                  ? 'انتخاب سال ترفیع'
                  : settingsSection === 'appearance'
                    ? 'تنظیمات ظاهری'
                    : settingsSection === 'reminder'
                      ? 'یادآور شروع کلاس'
                      : settingsSection === 'security'
                        ? 'رمز عبور و امنیت'
                        : settingsSection === 'backup'
                          ? 'پشتیبان‌گیری و بازیابی'
                          : 'تنظیمات'
          }
          actions={
            settingsSection !== 'menu' ? (
              <>
                <button
                  type="button"
                  onClick={cancelSettingsSubSection}
                  className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 hover:bg-black/5 cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={saveSettingsSubSection}
                  className="px-5 py-2 rounded-xl bg-[var(--hb-primary)] text-white text-[14px] font-bold hover:bg-[var(--hb-primary-dark)] cursor-pointer"
                >
                  ذخیره
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  settingsSnapshotRef.current = null;
                  setShowSettingsDialog(false);
                  setSettingsSection('menu');
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer"
              >
                بستن
              </button>
            )
          }
        >
          {settingsSection === 'menu' && (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => openSettingsSubSection('profile')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">مشخصات استاد و دانشگاه</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      {settings.universityName?.trim() || 'دانشگاه حضرت معصومه (س)'}
                      {settings.professorName?.trim() ? ` · ${settings.professorName.trim()}` : ''}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSettingsSubSection('term')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">نیمسال تحصیلی</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      {settings.activeTerm?.trim()
                        ? `فعال: ${toPersianDigits(settings.activeTerm.trim())}`
                        : 'نمایش همه‌ی نیمسال‌ها'}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSettingsSubSection('promotion')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <CalendarRange className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">انتخاب سال ترفیع</p>
                    <p className="text-[12px] text-slate-500 truncate tabular-nums">
                      {(() => {
                        const win = getPromotionWindow(settings.promotionDate);
                        return win
                          ? `${win.startLabel} تا ${win.endLabel}`
                          : 'تعیین تاریخ شروع سال ترفیع (روز، ماه، سال)';
                      })()}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSettingsSubSection('appearance')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <Palette className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">تنظیمات ظاهری</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      تم فعلی: {APP_THEMES.find((t) => t.id === (settings.theme ?? 'emerald'))?.name ?? 'زمردی'}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSettingsSubSection('reminder')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">یادآور شروع کلاس</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      {settings.reminderEnabled
                        ? `فعال · ${toPersianDigits(settings.reminderMinutesBefore)} دقیقه قبل`
                        : 'غیرفعال'}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setPinConfirm('');
                  openSettingsSubSection('security');
                }}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">رمز عبور و امنیت</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      {settings.pinEnabled ? 'قفل ۴ رقمی فعال' : 'قفل غیرفعال'}
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openSettingsSubSection('backup')}
                className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#0F172A]">پشتیبان‌گیری و بازیابی</p>
                    <p className="text-[12px] text-slate-500 truncate">
                      ذخیره و بازگردانی کامل اطلاعات
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
              </button>

              <div className="pt-2 mt-1 border-t border-slate-200/70">
                <p className="text-[11.5px] font-bold text-slate-500 px-1 mb-2">
                  ابزارهای تکمیلی
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsDialog(false);
                      setSettingsSection('menu');
                      setModule('schedule');
                    }}
                    className="w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition text-right"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#DCF5EC] text-[#0F6A52] flex items-center justify-center shrink-0">
                        <CalendarDays className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-bold text-[#0F172A]">برنامه هفتگی و یادآورها</p>
                        <p className="text-[12px] text-slate-500 truncate tabular-nums">
                          {scheduleEvents.length > 0
                            ? `${toPersianDigits(scheduleEvents.length)} رویداد ثبت‌شده`
                            : 'زمان‌بندی کلاس‌ها، امتحانات و دفاع‌ها'}
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {settingsSection === 'profile' && (
            <div className="flex flex-col gap-3">
              <p className="text-[13px] text-slate-500 leading-relaxed">
                این مشخصات و لوگوی دانشگاه مستقیماً در سربرگ فرم ۵صفحه‌ای ترفیع (رتبه‌بان) و برگه امتحان رسمی (درس‌بان) درج می‌شوند.
              </p>

              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-bold text-slate-700">نام و نام خانوادگی استاد</label>
                <input
                  type="text"
                  value={settings.professorName ?? ''}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, professorName: e.target.value }))
                  }
                  placeholder="مثلاً: دکتر ..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[14px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">دانشکده</label>
                  <input
                    type="text"
                    value={settings.faculty ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, faculty: e.target.value }))
                    }
                    placeholder="نام دانشکده"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">گروه آموزشی</label>
                  <input
                    type="text"
                    value={settings.department ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, department: e.target.value }))
                    }
                    placeholder="گروه آموزشی"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">نوع استخدام</label>
                  <select
                    value={settings.employmentType ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, employmentType: e.target.value }))
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="">انتخاب کنید</option>
                    <option value="رسمی قطعی">رسمی قطعی</option>
                    <option value="رسمی آزمایشی">رسمی آزمایشی</option>
                    <option value="پیمانی">پیمانی</option>
                    <option value="حق‌التدریس">حق‌التدریس</option>
                    <option value="سایر">سایر</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">مرتبه علمی</label>
                  <select
                    value={settings.academicRank ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, academicRank: e.target.value }))
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="">انتخاب کنید</option>
                    <option value="مربی">مربی</option>
                    <option value="استادیار">استادیار</option>
                    <option value="دانشیار">دانشیار</option>
                    <option value="استاد">استاد</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">پایه فعلی</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={settings.currentGrade ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, currentGrade: e.target.value }))
                    }
                    placeholder="مثلاً: ۸"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-bold text-slate-700">پایه درخواستی جدید</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={settings.requestedGrade ?? ''}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, requestedGrade: e.target.value }))
                    }
                    placeholder="مثلاً: ۹"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <DateField
                label="تاریخ آخرین ترفیع اخذ شده"
                value={settings.lastPromotionDate || 'انتخاب تاریخ'}
                onClick={() => setShowLastPromotionDatePicker(true)}
              />

              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-bold text-slate-700">نام دانشگاه</label>
                <input
                  type="text"
                  value={settings.universityName ?? ''}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, universityName: e.target.value }))
                  }
                  placeholder="دانشگاه حضرت معصومه (س)"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[14px] text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center gap-3">
                <img
                  src={settings.universityLogoDataUrl || '/university-logo.png'}
                  alt="لوگوی دانشگاه"
                  className="w-14 h-14 object-contain rounded-xl bg-white p-1.5 border border-slate-200 shrink-0"
                />
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <p className="text-[12.5px] font-bold text-[#0F172A]">لوگوی سربرگ دانشگاه</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={universityLogoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.size > 2 * 1024 * 1024) {
                          setMessage('حجم تصویر لوگو نباید بیشتر از ۲ مگابایت باشد.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            setSettings((prev) => ({
                              ...prev,
                              universityLogoDataUrl: reader.result as string,
                            }));
                            setMessage('لوگوی جدید دانشگاه ذخیره شد.');
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => universityLogoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-[12px] font-bold cursor-pointer transition"
                    >
                      تغییر لوگو
                    </button>
                    {settings.universityLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({ ...prev, universityLogoDataUrl: '' }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-[12px] font-semibold hover:bg-slate-50 cursor-pointer transition"
                      >
                        بازگشت به پیش‌فرض
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {settingsSection === 'promotion' && (() => {
            const win = getPromotionWindow(settings.promotionDate);
            return (
              <div className="flex flex-col gap-3">
                <p className="text-[13px] text-slate-500 leading-relaxed">
                  تاریخ شروع سال ترفیع خود را دقیقاً به روز، ماه و سال انتخاب کنید. تمام امتیازهای رتبه‌بان بر اساس این بازه یک‌ساله محاسبه می‌شوند و فعالیت‌های خارج از آن در بخش «قبل» یا «بعد از دوره» قرار می‌گیرند.
                </p>

                <div className="rounded-2xl bg-[#F0FDFA] border border-[#D4EFE4] p-3.5 flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-slate-500">دوره ترفیع فعال</span>
                  {win ? (
                    <>
                      <p className="text-[15px] font-extrabold text-[#0F6A52] tabular-nums">
                        {win.startLabel} تا {win.endLabel}
                      </p>
                      <p className="text-[11.5px] text-slate-600 tabular-nums">
                        تاریخ مبنا: {toPersianDigits(win.startDate)} (یک سال کامل شمسی)
                      </p>
                    </>
                  ) : (
                    <p className="text-[14px] font-bold text-[#0F172A]">
                      هنوز تاریخی انتخاب نشده است
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPromotionDatePicker(true)}
                  className="w-full h-[46px] px-4 rounded-xl bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <CalendarRange className="w-4.5 h-4.5" />
                  <span>{win ? 'تغییر تاریخ شروع سال ترفیع' : 'انتخاب روز، ماه و سال ترفیع'}</span>
                </button>

                {win && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((prev) => ({ ...prev, promotionDate: undefined }));
                    }}
                    className="w-full h-[40px] px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-[13px] font-semibold cursor-pointer transition"
                  >
                    حذف تاریخ و نمایش همه‌ی دوره‌ها
                  </button>
                )}
              </div>
            );
          })()}

          {settingsSection === 'term' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[13px] text-slate-500 leading-relaxed">
                با انتخاب یک نیمسال، تمام کلاس‌ها، دانشجویان، جلسات و گزارش‌ها فقط برای همان نیمسال نمایش داده می‌شوند.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSettings((prev) => ({ ...prev, activeTerm: undefined }));
                  setSelectedCourseId(0);
                  setReportsCourseId(0);
                  setActiveSessionId(null);
                  setMessage('نمایش همه‌ی نیمسال‌ها فعال شد.');
                }}
                className={`w-full px-4 py-3 rounded-xl border flex items-center justify-between text-[14px] transition cursor-pointer ${
                  !activeTermKey
                    ? 'bg-[#DCF5EC] border-[#0F766E] text-[#0F6A52] font-bold'
                    : 'bg-white border-slate-200 text-slate-700 font-medium hover:bg-slate-50'
                }`}
              >
                <span>همه‌ی نیمسال‌ها</span>
                {!activeTermKey && <Check className="w-4 h-4 text-[#0F6A52]" />}
              </button>

              {settings.activeTerm?.trim() &&
                !availableTerms.some((t) => normalizeTermKey(t) === activeTermKey) && (
                  <button
                    type="button"
                    onClick={() => setSettingsSection('term')}
                    className="w-full px-4 py-3 rounded-xl border flex items-center justify-between text-[14px] bg-[#DCF5EC] border-[#0F766E] text-[#0F6A52] font-bold cursor-pointer"
                  >
                    <span>{toPersianDigits(settings.activeTerm.trim())}</span>
                    <Check className="w-4 h-4 text-[#0F6A52]" />
                  </button>
                )}

              {availableTerms.map((termLabel) => {
                const isSelected = normalizeTermKey(termLabel) === activeTermKey;
                return (
                  <button
                    key={termLabel}
                    type="button"
                    onClick={() => {
                      setSettings((prev) => ({ ...prev, activeTerm: termLabel }));
                      setSelectedCourseId(0);
                      setReportsCourseId(0);
                      setActiveSessionId(null);
                      setMessage(`نمایش اطلاعات به «${termLabel}» محدود شد.`);
                    }}
                    className={`w-full px-4 py-3 rounded-xl border flex items-center justify-between text-[14px] transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#DCF5EC] border-[#0F766E] text-[#0F6A52] font-bold'
                        : 'bg-white border-slate-200 text-slate-700 font-medium hover:bg-slate-50'
                    }`}
                  >
                    <span>{termLabel}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#0F6A52]" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowSettingsTermPicker(true)}
                className="mt-1 w-full px-4 py-2.5 rounded-xl border border-dashed border-[#0F766E]/60 bg-[#F0FDFA] hover:bg-[#DCF5EC] text-[#0F6A52] text-[13.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>انتخاب نیمسال از لیست (۱۴۰۵ تا ۱۴۱۵)</span>
              </button>
            </div>
          )}

          {settingsSection === 'appearance' && (
            <div className="flex flex-col gap-3">
              <p className="text-[13px] text-slate-500">
                یکی از تم‌های زیر را برای تغییر رنگ‌بندی و حالت صفحه انتخاب کنید:
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {APP_THEMES.filter((t) => !t.isDark).map((t) => {
                  const active = (settings.theme ?? 'emerald') === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSettings((prev) => ({ ...prev, theme: t.id }))}
                      className={`relative rounded-xl p-2 border flex flex-col items-center gap-1.5 transition cursor-pointer ${
                        active
                          ? 'bg-white border-[#0F766E] ring-1 ring-[#0F766E]/30 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="relative flex items-center justify-center w-full h-8 rounded-lg overflow-hidden border border-black/5">
                        <span
                          className="w-1/2 h-full"
                          style={{ backgroundColor: t.primary }}
                        />
                        <span
                          className="w-1/2 h-full"
                          style={{ backgroundColor: t.surface }}
                        />
                        {active && (
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="w-5 h-5 rounded-full bg-white text-[#0F172A] shadow-sm flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col items-center leading-tight">
                        <span className="text-[12px] font-bold text-[#0F172A]">{t.name}</span>
                        <span className="text-[10px] text-slate-500">{t.subtitle}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {APP_THEMES.filter((t) => t.isDark).map((t) => {
                const active = (settings.theme ?? 'emerald') === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, theme: t.id }))}
                    className={`w-full rounded-xl p-2.5 border flex items-center justify-between gap-3 transition cursor-pointer ${
                      active
                        ? 'bg-white border-[#0F766E] ring-1 ring-[#0F766E]/30 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-11 h-7 rounded-lg overflow-hidden border border-white/10 flex shrink-0">
                        <span className="w-1/2 h-full" style={{ backgroundColor: t.surface }} />
                        <span className="w-1/2 h-full" style={{ backgroundColor: t.primary }} />
                      </div>
                      <div className="flex flex-col items-start leading-tight">
                        <span className="text-[12.5px] font-bold text-[#0F172A]">{t.name}</span>
                        <span className="text-[10.5px] text-slate-500">{t.subtitle} · مناسب شب</span>
                      </div>
                    </div>
                    {active && (
                      <span className="w-6 h-6 rounded-full bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {settingsSection === 'reminder' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl bg-[#F4F9F7] border border-[#D4EFE4] p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[14px] font-bold text-[#0F172A]">
                  <Bell className="w-4 h-4 text-[#0F766E]" />
                  <span>فعال‌سازی یادآور کلاس</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const next = !settings.reminderEnabled;
                    if (next) {
                      await requestReminderNotificationPermission();
                    }
                    setSettings((prev) => ({ ...prev, reminderEnabled: next }));
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold cursor-pointer transition ${
                    settings.reminderEnabled
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {settings.reminderEnabled ? 'فعال' : 'غیرفعال'}
                </button>
              </div>
              {settings.reminderEnabled ? (
                <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 flex items-center justify-between gap-2 text-[13px] text-slate-700">
                  <span className="font-medium">زمان یادآوری قبل از شروع:</span>
                  <select
                    value={settings.reminderMinutesBefore}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        reminderMinutesBefore: Number(e.target.value),
                      }))
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-[#0F172A] focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value={10}>۱۰ دقیقه قبل</option>
                    <option value={15}>۱۵ دقیقه قبل</option>
                    <option value={30}>۳۰ دقیقه قبل</option>
                    <option value={60}>۶۰ دقیقه قبل</option>
                  </select>
                </div>
              ) : (
                <p className="text-[12.5px] text-slate-500 px-1 leading-relaxed">
                  با فعال کردن این گزینه، پیش از شروع هر کلاس از طریق بنر و اعلان به شما یادآوری می‌شود.
                </p>
              )}
            </div>
          )}

          {settingsSection === 'security' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="flex items-center gap-2 text-[13.5px] font-bold text-[#0F172A]">
                  <Shield className="w-4 h-4 text-[#0F766E]" />
                  <span>وضعیت قفل ۴ رقمی:</span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold ${
                    settings.pinEnabled
                      ? 'bg-[#DCF5EC] text-[#0F6A52]'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {settings.pinEnabled ? 'فعال' : 'غیرفعال'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(normalizeDigits(e.target.value).replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder={settings.pinEnabled ? 'رمز جدید (۴ رقم)' : 'رمز ۴ رقمی'}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-center text-[14px] font-bold tracking-widest focus:outline-none focus:border-[#0F766E]"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinConfirm}
                  onChange={(e) =>
                    setPinConfirm(normalizeDigits(e.target.value).replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="تکرار رمز"
                  className="px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-center text-[14px] font-bold tracking-widest focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (pinInput.length !== 4) {
                      setMessage('رمز عبور باید دقیقاً ۴ رقم باشد.');
                      return;
                    }
                    if (pinInput !== pinConfirm) {
                      setMessage('رمز عبور و تکرار آن یکسان نیستند.');
                      return;
                    }
                    const salt = generateSalt();
                    const hash = await hashPin(pinInput, salt);
                    setSettings((prev) => ({
                      ...prev,
                      pinEnabled: true,
                      pinSalt: salt,
                      pinHash: hash,
                    }));
                    setPinInput('');
                    setPinConfirm('');
                    setMessage('قفل ۴ رقمی برنامه با موفقیت فعال شد.');
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-[13.5px] font-bold cursor-pointer transition"
                >
                  {settings.pinEnabled ? 'تغییر رمز' : 'فعال‌سازی قفل'}
                </button>
                {settings.pinEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((prev) => ({
                        ...prev,
                        pinEnabled: false,
                        pinHash: undefined,
                        pinSalt: undefined,
                        biometricEnabled: false,
                        biometricCredentialId: undefined,
                      }));
                      setLocked(false);
                      setMessage('قفل امنیتی برنامه غیرفعال شد.');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#FFE4E6] hover:bg-[#fecdd3] text-[#BE123C] text-[13.5px] font-bold cursor-pointer transition"
                  >
                    حذف قفل
                  </button>
                )}
              </div>

              {settings.pinEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsDialog(false);
                    setSettingsSection('menu');
                    setLocked(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] text-[13.5px] font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>قفل کردن فوری برنامه</span>
                </button>
              )}

              {settings.pinEnabled && biometricAvailable && (
                <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700">
                    <Fingerprint className="w-4 h-4 text-[#0F766E]" />
                    <span>باز کردن با اثر انگشت / چهره</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      if (settings.biometricEnabled) {
                        setSettings((prev) => ({
                          ...prev,
                          biometricEnabled: false,
                          biometricCredentialId: undefined,
                        }));
                        return;
                      }
                      const credId = await registerBiometricCredential();
                      if (credId) {
                        setSettings((prev) => ({
                          ...prev,
                          biometricEnabled: true,
                          biometricCredentialId: credId,
                        }));
                        setMessage('ورود با اثر انگشت/چهره فعال شد.');
                      } else {
                        setMessage('فعال‌سازی اثر انگشت در این دستگاه انجام نشد.');
                      }
                    }}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold cursor-pointer transition ${
                      settings.biometricEnabled
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {settings.biometricEnabled ? 'فعال' : 'فعال‌سازی'}
                  </button>
                </div>
              )}
            </div>
          )}

          {settingsSection === 'backup' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[13px] text-slate-500 leading-relaxed mb-0.5">
                می‌توانید از همه کلاس‌ها، دانشجویان، جلسات و تنظیمات خود نسخه پشتیبان تهیه کنید یا
                فایل قبلی را بازگردانی نمایید.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowSettingsDialog(false);
                  setSettingsSection('menu');
                  setShowBackupDialog(true);
                }}
                className="w-full px-4 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <FolderDown className="w-4.5 h-4.5 shrink-0" />
                <span>پشتیبان‌گیری از همه داده‌ها</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSettingsDialog(false);
                  setSettingsSection('menu');
                  void openRestoreDialog();
                }}
                className="w-full px-4 py-3 rounded-xl bg-[#DCF5EC] hover:bg-[#CCFBF1] text-[#0F6A52] font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <FolderOpen className="w-4.5 h-4.5 shrink-0" />
                <span>بازیابی از فایل پشتیبان</span>
              </button>
            </div>
          )}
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

        {locked && settings.pinEnabled && (
          <LockScreen
            pinHash={settings.pinHash}
            pinSalt={settings.pinSalt}
            biometricEnabled={settings.biometricEnabled}
            biometricCredentialId={settings.biometricCredentialId}
            onUnlock={() => setLocked(false)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
