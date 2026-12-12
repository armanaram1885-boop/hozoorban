import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArrowLeft,
  BarChart2,
  Home,
  MoreVertical,
  Pencil,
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
  updateCourseInState,
  updateSessionInState,
  updateStudentInState,
} from './data/store';
import { ClassSession, HozorbanDatabaseState, Student } from './types';
import { downloadBackupFile, parseBackupFileText } from './utils/backup';
import { parseStudentRows, readStudentRowsFromFile } from './utils/excelImport';
import {
  jalaliToMillis,
  normalizeDigits,
  normalizePersianText,
  persianDate,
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
import { ReportsScreen } from './components/ReportsScreen';
import { PWAInstallButton } from './components/PWAInstallButton';

type Page = 'home' | 'course' | 'students' | 'reports';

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
  // null = no session selected; 0 = unsaved draft session; >0 = saved session id
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [draftMillis, setDraftMillis] = useState<number>(0);
  const [draftNote, setDraftNote] = useState<string>('');
  const [attendanceDirty, setAttendanceDirty] = useState<boolean>(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkActionSignal, setBulkActionSignal] = useState<{
    type: 'PRESENT' | 'ABSENT';
    seq: number;
  } | null>(null);

  const [showCourseDialog, setShowCourseDialog] = useState(false);
  const [showEditCourseDialog, setShowEditCourseDialog] = useState(false);
  const [showSessionDialog, setShowSessionDialog] = useState(false);
  const [showStudentDialog, setShowStudentDialog] = useState(false);
  const [showDeleteCourse, setShowDeleteCourse] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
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
  const [editStudentFullName, setEditStudentFullName] = useState('');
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

  const allStudentsSorted = useMemo(
    () => [...db.students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa')),
    [db.students],
  );

  const allReports = useMemo(() => getReportsForAllCourses(db), [db]);

  const studentCoursesMap = useMemo(() => {
    const courseTitleById = new Map<number, string>();
    db.courses.forEach((c) => courseTitleById.set(c.id, c.title));
    const map: Record<number, string[]> = {};
    for (const ref of db.courseStudents) {
      const title = courseTitleById.get(ref.courseId);
      if (!title) continue;
      if (!map[ref.studentId]) map[ref.studentId] = [];
      map[ref.studentId].push(title);
    }
    return map;
  }, [db.courses, db.courseStudents]);

  useEffect(() => {
    if (page !== 'home' && page !== 'students' && page !== 'reports' && !selectedCourse) {
      setAttendanceDirty(false);
      setNavOrigin('home');
      setPage('home');
      setSelectedCourseId(0);
      setActiveSessionId(null);
    }
  }, [page, selectedCourse]);

  // Keep a valid session selected when sessions change
  useEffect(() => {
    if (!selectedCourse) return;
    if (activeSessionId === 0) return;
    if (activeSessionId !== null && sessions.some((s) => s.id === activeSessionId)) return;
    setActiveSessionId(sessions[0]?.id ?? null);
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

  const initialAttendanceRecords = useMemo(() => {
    if (!activeSession || activeSession.id === 0) return [];
    return getAttendanceForSession(db, activeSession.id);
  }, [db, activeSession]);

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
      if (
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
    const courseSessions = getSessionsForCourse(db, courseId);
    setSelectedCourseId(courseId);
    setActiveSessionId(courseSessions[0]?.id ?? null);
    setAttendanceDirty(false);
    setNavOrigin('course');
    setPage('course');
  };

  const openEditStudentDialog = (student: Student) => {
    setEditStudentTarget(student);
    setEditStudentNumber(student.studentNumber);
    setEditStudentFullName(student.fullName);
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
      return;
    }
    if (showCourseDialog) {
      setShowCourseDialog(false);
      return;
    }
    if (showDeleteCourse) {
      setShowDeleteCourse(false);
      return;
    }
    if (showRestoreConfirm) {
      setShowRestoreConfirm(false);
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
          const res = addOrLinkStudentToCourse(next, targetCourse.id, {
            studentNumber: p.number,
            fullName: p.name,
            phone: p.phone,
          });
          next = res.state;
          if (res.isNewStudent) added++;
          else existing++;
        }
        return next;
      });

      const parts = [
        `${parsed.length} دانشجو به درس «${targetCourse.title}» اضافه شد`,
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

  const handleBackupImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const { state, summary } = parseBackupFileText(text);
      setDb(state);
      setAttendanceDirty(false);
      setNavOrigin('home');
      setPage('home');
      setSelectedCourseId(0);
      setActiveSessionId(null);
      setMessage(summary);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      setMessage(`بازیابی ناموفق بود و داده‌های فعلی تغییری نکردند: ${errMsg}`);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#ECEFF4] flex justify-center">
      <div className="w-full max-w-[540px] min-h-screen bg-[#F5F6F8] flex flex-col shadow-lg relative">
        {/* Hidden file pickers */}
        <input
          ref={excelInputRef}
          type="file"
          accept=".xlsx,.rtf,application/rtf,text/rtf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*"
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

        {/* Clean Light TopAppBar */}
        <header className="sticky top-0 z-30 min-h-[64px] px-3 py-1 bg-[#F5F6F8]/95 backdrop-blur flex items-center justify-between text-[#1D2228] shrink-0">
          {page === 'home' ? (
            <>
              <div className="relative w-10 flex justify-start">
                <button
                  type="button"
                  aria-label="گزینه‌ها"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="p-2 rounded-full hover:bg-black/5 cursor-pointer transition"
                >
                  <MoreVertical className="w-5 h-5 text-[#1D2228]" />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 top-11 w-56 rounded-2xl bg-white text-[#20252B] shadow-xl py-1.5 z-50 border border-gray-100">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          try {
                            downloadBackupFile(db);
                            setMessage(
                              'فایل پشتیبان ذخیره شد. آن را در جای امنی (مثلاً فضای ابری) نگه دارید.',
                            );
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : '';
                            setMessage(`پشتیبان‌گیری ناموفق بود: ${msg}`);
                          }
                        }}
                        className="w-full text-right px-4 py-2.5 text-[14px] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        پشتیبان‌گیری از همه داده‌ها
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setShowRestoreConfirm(true);
                        }}
                        className="w-full text-right px-4 py-2.5 text-[14px] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        بازیابی از فایل پشتیبان
                      </button>
                    </div>
                  </>
                )}
              </div>

              <h1 className="font-calligraphy text-[30px] leading-[1.35] font-normal text-[#1D2228] pt-0.5 select-none">
                حضوربان
              </h1>

              <div className="min-w-10 flex justify-end">
                <PWAInstallButton />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1 min-w-0">
                {selectedCourse && (
                  <button
                    type="button"
                    aria-label="ویرایش درس"
                    onClick={() => {
                      setCourseName(selectedCourse.title);
                      setCourseDescription(selectedCourse.description);
                      setCourseWeekday(selectedCourse.weekday);
                      setCourseTime(selectedCourse.classTime);
                      setCourseActiveEdit(selectedCourse.isActive);
                      setShowEditCourseDialog(true);
                    }}
                    className="p-2 rounded-full hover:bg-black/5 text-[#1D2228] cursor-pointer transition"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}

                {page === 'course' && activeSession && students.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setBulkMenuOpen((o) => !o)}
                      className="px-2 py-1 rounded-lg hover:bg-black/5 text-[13px] font-medium text-gray-600 cursor-pointer whitespace-nowrap"
                    >
                      حضور/غیاب همه
                    </button>
                    {bulkMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setBulkMenuOpen(false)}
                        />
                        <div className="absolute right-0 top-9 w-36 rounded-2xl bg-white shadow-xl py-1.5 z-50 border border-gray-100">
                          <button
                            type="button"
                            onClick={() => {
                              setBulkMenuOpen(false);
                              setBulkActionSignal((s) => ({
                                type: 'PRESENT',
                                seq: (s?.seq ?? 0) + 1,
                              }));
                            }}
                            className="w-full text-right px-3.5 py-2 text-[13.5px] text-[#1E7E52] hover:bg-[#F5F6F8] cursor-pointer"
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
                            className="w-full text-right px-3.5 py-2 text-[13.5px] text-[#C23B58] hover:bg-[#F5F6F8] cursor-pointer"
                          >
                            همه غایب
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <h1 className="text-[18px] font-bold text-[#1D2228] truncate px-2 text-center">
                {page === 'reports'
                  ? 'گزارشات'
                  : page === 'students'
                    ? 'لیست دانشجویان'
                    : selectedCourse?.title ?? 'حضوربان'}
              </h1>

              <button
                type="button"
                aria-label="بازگشت"
                onClick={requestBack}
                className="p-2 rounded-full hover:bg-black/5 text-[#1D2228] cursor-pointer transition"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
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
            />
          )}

          {page === 'course' && selectedCourse && (
            <CourseAttendanceScreen
              course={selectedCourse}
              students={students}
              sessions={sessions}
              activeSession={activeSession}
              initialRecords={initialAttendanceRecords}
              dirty={attendanceDirty}
              onSelectSession={(sessionId) =>
                guarded(() => {
                  setActiveSessionId(sessionId);
                })
              }
              onNewSessionClick={() => {
                if (!selectedCourse.isActive) {
                  setMessage('این درس غیرفعال است؛ ابتدا آن را از ویرایش درس فعال کنید.');
                  return;
                }
                if (students.length === 0) {
                  setMessage('ابتدا دانشجو به درس اضافه کنید.');
                  return;
                }
                setSessionDate(persianDate(Date.now()));
                setSessionNote('');
                setShowSessionDialog(true);
              }}
              onAddStudentClick={() => setShowStudentDialog(true)}
              onImportExcelClick={() => excelInputRef.current?.click()}
              onEditStudent={openEditStudentDialog}
              onRemoveStudent={(s) =>
                setDb((prev) => removeStudentFromCourseState(prev, selectedCourse.id, s.id))
              }
              onUpdateSession={(updated) => setDb((prev) => updateSessionInState(prev, updated))}
              onDeleteSession={(id) => {
                setDb((prev) => deleteSessionFromState(prev, id));
                if (activeSessionId === id) setActiveSessionId(null);
              }}
              onChanged={() => setAttendanceDirty(true)}
              onSaveAttendance={(session, records) => {
                setDb((prev) => saveSessionAndAttendance(prev, session, records));
                setAttendanceDirty(false);
                setNavOrigin('home');
                setSelectedCourseId(0);
                setActiveSessionId(null);
                setPage('home');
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
                  setMessage('ابتدا یک درس ایجاد کنید');
                  return;
                }
                setStudentTargetCourseId(selectedCourse?.id ?? courses[0].id);
                setShowStudentDialog(true);
              }}
              onImportExcel={() => {
                if (courses.length === 0) {
                  setMessage('ابتدا یک درس ایجاد کنید');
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

          {page === 'reports' && (
            <ReportsScreen
              courses={courses}
              selectedCourse={selectedCourse}
              onSelectCourse={(id) => {
                setSelectedCourseId(id);
                setActiveSessionId(null);
              }}
              students={students}
              sessions={sessions}
              attendance={db.attendance}
              reports={reports}
            />
          )}
        </main>

        {/* Clean White Bottom NavigationBar */}
        <nav className="sticky bottom-0 z-30 h-[68px] px-2 bg-white border-t border-gray-200/80 flex items-center justify-around shrink-0">
          <button
            type="button"
            onClick={() =>
              guarded(() => {
                setNavOrigin('home');
                setPage('home');
                setSelectedCourseId(0);
                setActiveSessionId(null);
              })
            }
            className="flex-1 flex flex-col items-center justify-center gap-1 py-1 cursor-pointer"
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                page === 'home' ? 'bg-[#DCE4FF] text-[#1D2B4F]' : 'text-gray-500'
              }`}
            >
              <Home className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'home' ? 'text-[#1D2228] font-bold' : 'text-gray-500 font-medium'
              }`}
            >
              دروس
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              guarded(() => {
                if (page === 'home') {
                  setNavOrigin('home');
                } else if (page === 'course') {
                  setNavOrigin('course');
                }
                if (!selectedCourse && courses.length > 0) {
                  setSelectedCourseId(courses[0].id);
                }
                setPage('reports');
              })
            }
            className="flex-1 flex flex-col items-center justify-center gap-1 py-1 cursor-pointer"
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                page === 'reports' ? 'bg-[#DCE4FF] text-[#1D2B4F]' : 'text-gray-500'
              }`}
            >
              <BarChart2 className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'reports' ? 'text-[#1D2228] font-bold' : 'text-gray-500 font-medium'
              }`}
            >
              گزارش‌ها
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              guarded(() => {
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
                page === 'students' ? 'bg-[#DCE4FF] text-[#1D2B4F]' : 'text-gray-500'
              }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <span
              className={`text-[12px] ${
                page === 'students' ? 'text-[#1D2228] font-bold' : 'text-gray-500 font-medium'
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
          title="درس جدید"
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
                  setMessage(`درس «${title}» با موفقیت ثبت شد.`);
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
              placeholder="نام درس"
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
          }}
          title="ویرایش درس"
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
                <span>حذف درس</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEditCourseDialog(false);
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
                  if (!selectedCourse || !courseName.trim()) return;
                  setDb((prev) =>
                    updateCourseInState(prev, {
                      ...selectedCourse,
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
              placeholder="نام درس"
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
              <span className="text-[14px] text-gray-700">وضعیت درس</span>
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
                      'این درس غیرفعال است؛ ابتدا آن را از ویرایش درس فعال کنید.',
                    );
                  } else if (students.length === 0) {
                    setMessage('ابتدا دانشجو به درس اضافه کنید.');
                  } else if (millis === null) {
                    setMessage(
                      'تاریخ شمسی معتبر را به شکل سال/ماه/روز وارد کنید (مثلاً ۱۴۰۵/۰۹/۲۰).',
                    );
                  } else {
                    setDraftMillis(millis);
                    setDraftNote(sessionNote.trim());
                    setActiveSessionId(0);
                    setAttendanceDirty(false);
                    setShowSessionDialog(false);
                    setPage('course');
                  }
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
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
            <input
              type="text"
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              placeholder="توضیحات جلسه (اختیاری)"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-[14px] focus:outline-none focus:border-[#2FA06A]"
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
                    setMessage('ابتدا یک درس ایجاد کنید');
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
                <span>ورود از Excel / RTF</span>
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
                  const name = normalizePersianText(`${studentFirstName} ${studentLastName}`);
                  const phone = normalizeDigits(studentPhone).replace(/\s+/g, '');
                  if (number && name) {
                    setDb((prev) =>
                      addOrLinkStudentToCourse(prev, targetId, {
                        studentNumber: number,
                        fullName: name,
                        phone,
                      }).state,
                    );
                    setStudentNumber('');
                    setStudentFirstName('');
                    setStudentLastName('');
                    setStudentPhone('');
                    setShowStudentDialog(false);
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
                    کلاس: {c.title}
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
                  const name = normalizePersianText(editStudentFullName);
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
            <input
              type="text"
              value={editStudentFullName}
              onChange={(e) => setEditStudentFullName(e.target.value)}
              placeholder="نام و نام خانوادگی"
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

        {/* Dialog: Pick Course for Excel / RTF Import when viewing All Classes */}
        <ModalDialog
          open={showExcelCoursePick}
          onClose={() => setShowExcelCoursePick(false)}
          title="انتخاب کلاس برای ورود فایل"
          actions={
            <>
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
                انتخاب فایل اکسل یا RTF
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <p className="text-[13.5px] text-gray-600">
              دانشجویان فایل اکسل یا RTF به کدام کلاس اضافه شوند؟
            </p>
            <select
              value={studentTargetCourseId || courses[0]?.id || ''}
              onChange={(e) => setStudentTargetCourseId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 bg-white text-[14px] font-semibold focus:outline-none focus:border-[#2FA06A]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        </ModalDialog>

        {/* Dialog: Delete Course */}
        <ModalDialog
          open={showDeleteCourse && selectedCourse !== null}
          onClose={() => setShowDeleteCourse(false)}
          title="حذف درس"
          actions={
            <>
              <button
                type="button"
                onClick={() => setShowDeleteCourse(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedCourse) return;
                  setDb((prev) => deleteCourseFromState(prev, selectedCourse.id));
                  setShowDeleteCourse(false);
                  setNavOrigin('home');
                  setSelectedCourseId(0);
                  setActiveSessionId(null);
                  setPage('home');
                  setMessage('درس حذف شد.');
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#C23B58] hover:bg-[#FCE4EC] cursor-pointer"
              >
                حذف
              </button>
            </>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            درس «{selectedCourse?.title}» همراه با همه‌ی جلسات و حضور و غیاب‌های ثبت‌شده‌اش حذف
            می‌شود. این کار قابل بازگشت نیست.
          </p>
        </ModalDialog>

        {/* Dialog: Restore Backup Confirmation */}
        <ModalDialog
          open={showRestoreConfirm}
          onClose={() => setShowRestoreConfirm(false)}
          title="بازیابی از پشتیبان"
          actions={
            <>
              <button
                type="button"
                onClick={() => setShowRestoreConfirm(false)}
                className="px-4 py-2 rounded-xl text-[14px] font-medium text-gray-600 hover:bg-black/5 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRestoreConfirm(false);
                  backupInputRef.current?.click();
                }}
                className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
              >
                انتخاب فایل پشتیبان
              </button>
            </>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            همه‌ی درس‌ها، دانشجویان و حضور و غیاب‌های فعلی با محتوای فایل پشتیبان جایگزین می‌شوند.
            پیشنهاد می‌شود ابتدا از داده‌های فعلی پشتیبان بگیرید. ادامه می‌دهید؟
          </p>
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
