import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Download,
  FileCheck2,
  Save,
  Users,
} from 'lucide-react';
import {
  fetchAllStudents,
  fetchAnnouncements,
  fetchAttendanceByClass,
  fetchClasses,
  fetchReportSummariesByClass,
  fetchResultsByClass,
  fetchTimetables,
  saveClassAttendance,
  saveReportComments,
  saveSubjectMarksAndRecalculate,
} from '../lib/db';
import { calculateGrade, calculateWeightedTotal, ordinalSuffix } from '../lib/grading';
import { downloadReportCardPdf } from '../lib/pdf';
import {
  Announcement,
  AttendanceRecord,
  AttendanceStatus,
  ReportSummary,
  SchoolClass,
  SchoolSettings,
  Student,
  SubjectResult,
  Timetable,
  UserProfile,
} from '../types';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
import { TimetablePage } from './TimetablePage';

interface TeacherDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onSignOut: () => void;
  onViewPublicSite: () => void;
  embedded?: boolean;
  embeddedSearch?: string;
  initialTab?: 'students' | 'attendance' | 'marks' | 'reports';
  onDataChanged?: () => void;
}

export function TeacherDashboard({
  school,
  user,
  onSignOut,
  onViewPublicSite,
  embedded = false,
  embeddedSearch,
  initialTab = 'attendance',
  onDataChanged,
}: TeacherDashboardProps) {
  const [activeTab, setActiveTab] = useState<string>(embedded ? initialTab : 'students');
  const [globalSearch, setGlobalSearch] = useState('');
  const effectiveSearch = embedded ? (embeddedSearch ?? '') : globalSearch;
  const [loading, setLoading] = useState(true);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);

  const [selectedClassId, setSelectedClassId] = useState(user.assignedClassId || '');
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [results, setResults] = useState<SubjectResult[]>([]);
  const [summaries, setSummaries] = useState<ReportSummary[]>([]);

  // Attendance state
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, AttendanceStatus>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Marks state
  const [selectedSubject, setSelectedSubject] = useState('');
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { test1: number; test2: number; exam: number; comment: string }>
  >({});
  const [savingMarks, setSavingMarks] = useState(false);

  // Report comments draft
  const [commentDrafts, setCommentDrafts] = useState<
    Record<string, { teacher: string; head: string }>
  >({});

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadBase = async () => {
    setLoading(true);
    try {
      const [c, s, a, tt] = await Promise.all([
        fetchClasses(),
        fetchAllStudents(),
        fetchAnnouncements(false),
        fetchTimetables(),
      ]);
      setClasses(c);
      setAllStudents(s);
      setAnnouncements(a);
      setTimetables(tt);
      if (!selectedClassId && c.length > 0) {
        setSelectedClassId(user.assignedClassId && c.some((x) => x.id === user.assignedClassId)
          ? user.assignedClassId
          : c[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadClassData = async (classId: string) => {
    if (!classId) return;
    const [att, res, sum] = await Promise.all([
      fetchAttendanceByClass(classId),
      fetchResultsByClass(classId),
      fetchReportSummariesByClass(classId),
    ]);
    setAttendanceRecords(att);
    setResults(res);
    setSummaries(sum);
  };

  useEffect(() => {
    loadBase();
  }, []);

  useEffect(() => {
    if (selectedClassId) {
      loadClassData(selectedClassId);
    }
  }, [selectedClassId]);

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const classStudents = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return allStudents
      .filter((s) => s.classId === selectedClassId)
      .filter((s) =>
        !q
          ? true
          : s.fullName.toLowerCase().includes(q) || s.admissionNumber.toLowerCase().includes(q),
      );
  }, [allStudents, selectedClassId, effectiveSearch]);

  // Keep selected subject valid for selected class
  useEffect(() => {
    if (currentClass && currentClass.subjects.length > 0) {
      if (!selectedSubject || !currentClass.subjects.includes(selectedSubject)) {
        setSelectedSubject(currentClass.subjects[0]);
      }
    }
  }, [currentClass, selectedSubject]);

  // Populate attendance draft when date/records change
  useEffect(() => {
    const draft: Record<string, AttendanceStatus> = {};
    allStudents
      .filter((s) => s.classId === selectedClassId)
      .forEach((s) => {
        const existing = attendanceRecords.find(
          (r) => r.studentId === s.id && r.date === attendanceDate,
        );
        draft[s.id] = existing?.status || 'Present';
      });
    setAttendanceDraft(draft);
  }, [attendanceDate, attendanceRecords, allStudents, selectedClassId]);

  // Populate marks draft when subject/results change
  useEffect(() => {
    const draft: Record<string, { test1: number; test2: number; exam: number; comment: string }> = {};
    allStudents
      .filter((s) => s.classId === selectedClassId)
      .forEach((s) => {
        const existing = results.find(
          (r) =>
            r.studentId === s.id &&
            r.subject === selectedSubject &&
            r.term === school.currentTerm &&
            r.academicYear === school.academicYear,
        );
        draft[s.id] = {
          test1: existing?.test1 ?? 0,
          test2: existing?.test2 ?? 0,
          exam: existing?.exam ?? 0,
          comment: existing?.teacherComment || '',
        };
      });
    setMarksDraft(draft);
  }, [selectedSubject, results, allStudents, selectedClassId, school.currentTerm, school.academicYear]);

  // Populate comment drafts
  useEffect(() => {
    const draft: Record<string, { teacher: string; head: string }> = {};
    summaries.forEach((sum) => {
      draft[sum.studentId] = {
        teacher: sum.teacherComment,
        head: sum.headComment,
      };
    });
    setCommentDrafts(draft);
  }, [summaries]);

  const handleSaveAttendance = async () => {
    if (!currentClass) return;
    setSavingAttendance(true);
    try {
      const studentsInClass = allStudents.filter((s) => s.classId === selectedClassId);
      await saveClassAttendance({
        classId: currentClass.id,
        className: currentClass.name,
        date: attendanceDate,
        term: school.currentTerm,
        entries: studentsInClass.map((student) => ({
          student,
          status: attendanceDraft[student.id] || 'Present',
        })),
        recordedByUid: user.uid,
        recordedByName: user.fullName,
      });
      await loadClassData(selectedClassId);
      onDataChanged?.();
      showToast(`Attendance saved for ${currentClass.name} on ${attendanceDate}.`);
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveMarks = async () => {
    if (!currentClass || !selectedSubject) return;
    setSavingMarks(true);
    try {
      const studentsInClass = allStudents.filter((s) => s.classId === selectedClassId);
      await saveSubjectMarksAndRecalculate({
        classId: currentClass.id,
        className: currentClass.name,
        subject: selectedSubject,
        term: school.currentTerm,
        academicYear: school.academicYear,
        marks: studentsInClass.map((student) => ({
          student,
          ...(marksDraft[student.id] || { test1: 0, test2: 0, exam: 0, comment: '' }),
        })),
        existingClassResults: results,
        classStudents: studentsInClass,
        existingSummaries: summaries,
        recordedByUid: user.uid,
        recordedByName: user.fullName,
      });
      await loadClassData(selectedClassId);
      onDataChanged?.();
      showToast(`Saved ${selectedSubject} marks and updated averages & class positions.`);
    } finally {
      setSavingMarks(false);
    }
  };

  const getAttendanceStats = (studentId: string) => {
    const mine = attendanceRecords.filter((r) => r.studentId === studentId);
    return {
      present: mine.filter((r) => r.status === 'Present').length,
      absent: mine.filter((r) => r.status === 'Absent').length,
      late: mine.filter((r) => r.status === 'Late').length,
    };
  };

  const tabs: NavTab[] = [
    { id: 'students', label: 'My Class', icon: <Users className="w-5 h-5" /> },
    { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'marks', label: 'Enter Marks', shortLabel: 'Marks', icon: <ClipboardList className="w-5 h-5" /> },
    { id: 'reports', label: 'Report Cards', shortLabel: 'Reports', icon: <FileCheck2 className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
  ];

  const innerContent = (
    <>
      {embedded && (
        <div className="mb-5 flex flex-wrap items-center gap-1 p-1 bg-[#EBF3EE] rounded-lg w-fit max-w-full overflow-x-auto">
          {(
            [
              ['attendance', 'Attendance', <CheckSquare key="a" className="w-4 h-4" />],
              ['marks', 'Enter Marks', <ClipboardList key="m" className="w-4 h-4" />],
              ['reports', 'Report Cards', <FileCheck2 key="r" className="w-4 h-4" />],
              ['students', 'Class List', <Users key="s" className="w-4 h-4" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === id ? 'bg-white text-[#0B3D2E] shadow-sm' : 'text-[#4F635B]'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {toast && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] border border-[#BBD6C6] text-[#0B3D2E] text-sm font-semibold">
          {toast}
        </div>
      )}

      {/* Class Selector Header */}
      {['students', 'attendance', 'marks', 'reports'].includes(activeTab) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
              {activeTab === 'students' && 'My Class Students'}
              {activeTab === 'attendance' && 'Daily Attendance'}
              {activeTab === 'marks' && 'Marks Entry'}
              {activeTab === 'reports' && 'Report Cards (PDF)'}
            </h1>
            <p className="text-sm text-[#4F635B] mt-1">
              {currentClass?.name || 'Select a class'} · {school.currentTerm} {school.academicYear}
            </p>
          </div>

          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="h-11 px-4 rounded-lg border border-[#C8D8D0] bg-white text-sm font-semibold text-[#0B3D2E]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-white border border-[#DDE8E2] animate-pulse" />
      ) : (
        <>
          {activeTab === 'students' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {classStudents.map((s) => {
                const stats = getAttendanceStats(s.id);
                const summary = summaries.find((sum) => sum.studentId === s.id);
                return (
                  <div key={s.id} className="bg-white border border-[#DDE8E2] rounded-xl p-5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B3D2E] text-base truncate">{s.fullName}</p>
                      <p className="text-xs font-mono text-[#4F635B]">{s.admissionNumber}</p>
                      <p className="text-sm text-[#3B4E46] mt-2">
                        Attendance: <strong className="text-[#0F5132]">{stats.present}P</strong> ·{' '}
                        <strong className="text-red-700">{stats.absent}A</strong> ·{' '}
                        <strong className="text-[#996B0C]">{stats.late}L</strong>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-2xl font-bold text-[#0F5132] tabular-nums">
                        {summary ? `${summary.average}%` : '-'}
                      </p>
                      <p className="text-xs text-[#4F635B]">
                        {summary ? `Grade ${summary.overallGrade} · ${ordinalSuffix(summary.classPosition)}` : 'No marks yet'}
                      </p>
                    </div>
                  </div>
                );
              })}
              {classStudents.length === 0 && (
                <div className="col-span-2 bg-white border border-[#DDE8E2] rounded-xl p-10 text-center text-[#4F635B]">
                  No students enrolled in this class yet.
                </div>
              )}
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DDE8E2] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-3 text-sm font-semibold text-[#0B3D2E]">
                  <span>Date:</span>
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingAttendance}
                  onClick={handleSaveAttendance}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {savingAttendance ? 'Saving...' : 'Save Attendance'}
                </button>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl divide-y divide-[#E6EFEA]">
                {classStudents.map((s) => {
                  const currentStatus = attendanceDraft[s.id] || 'Present';
                  return (
                    <div
                      key={s.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-[#0B3D2E]">{s.fullName}</p>
                        <p className="text-xs font-mono text-[#4F635B]">{s.admissionNumber}</p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:w-auto">
                        {(['Present', 'Absent', 'Late'] as AttendanceStatus[]).map((status) => {
                          const active = currentStatus === status;
                          const styles =
                            status === 'Present'
                              ? active
                                ? 'bg-[#0F5132] text-white border-[#0F5132]'
                                : 'bg-white text-[#0F5132] border-[#C8D8D0]'
                              : status === 'Absent'
                                ? active
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white text-red-700 border-[#C8D8D0]'
                                : active
                                  ? 'bg-[#C9972C] text-[#06281E] border-[#C9972C]'
                                  : 'bg-white text-[#996B0C] border-[#C8D8D0]';
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() =>
                                setAttendanceDraft((prev) => ({ ...prev, [s.id]: status }))
                              }
                              className={`h-11 px-4 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${styles}`}
                            >
                              {status}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'marks' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DDE8E2] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-semibold text-[#0B3D2E]">Subject:</label>
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] bg-white text-sm font-semibold"
                  >
                    {(currentClass?.subjects || []).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-[#4F635B]">
                    Formula: Test 1 (20%) + Test 2 (20%) + Exam (60%)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={savingMarks}
                  onClick={handleSaveMarks}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {savingMarks ? 'Saving...' : 'Save Marks & Rank'}
                </button>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-3 text-center">Test 1</th>
                      <th className="py-3.5 px-3 text-center">Test 2</th>
                      <th className="py-3.5 px-3 text-center">Exam</th>
                      <th className="py-3.5 px-3 text-center">Total</th>
                      <th className="py-3.5 px-3 text-center">Grade</th>
                      <th className="py-3.5 px-4">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] text-sm">
                    {classStudents.map((s) => {
                      const entry = marksDraft[s.id] || { test1: 0, test2: 0, exam: 0, comment: '' };
                      const total = calculateWeightedTotal(entry.test1, entry.test2, entry.exam);
                      const grade = calculateGrade(total);
                      return (
                        <tr key={s.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B3D2E]">{s.fullName}</p>
                            <p className="text-xs font-mono text-[#4F635B]">{s.admissionNumber}</p>
                          </td>
                          {(['test1', 'test2', 'exam'] as const).map((field) => (
                            <td key={field} className="py-3 px-3 text-center">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={entry[field]}
                                onChange={(e) =>
                                  setMarksDraft((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      ...entry,
                                      [field]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                    },
                                  }))
                                }
                                className="w-20 h-10 text-center rounded-lg border border-[#C8D8D0] font-semibold tabular-nums"
                              />
                            </td>
                          ))}
                          <td className="py-3 px-3 text-center font-bold text-[#0B3D2E] tabular-nums">
                            {total}%
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#0F5132]">{grade}</td>
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              value={entry.comment}
                              onChange={(e) =>
                                setMarksDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...entry, comment: e.target.value },
                                }))
                              }
                              placeholder="Optional remark"
                              className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-4">
              {classStudents.map((s) => {
                const summary = summaries.find((sum) => sum.studentId === s.id) || null;
                const stuResults = results.filter(
                  (r) => r.studentId === s.id && r.term === school.currentTerm,
                );
                const attStats = getAttendanceStats(s.id);
                const draft = commentDrafts[s.id] || {
                  teacher: summary?.teacherComment || '',
                  head: summary?.headComment || '',
                };

                return (
                  <div key={s.id} className="bg-white border border-[#DDE8E2] rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#0B3D2E]">{s.fullName}</h3>
                        <p className="text-xs text-[#4F635B] tabular-nums">
                          {s.admissionNumber} · Avg: {summary ? `${summary.average}%` : '-'} · Grade:{' '}
                          {summary?.overallGrade || '-'} · Position:{' '}
                          {summary ? `${ordinalSuffix(summary.classPosition)} of ${summary.classSize}` : '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportCardPdf(school, s, summary, stuResults, attStats)
                        }
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        Download Report Card PDF
                      </button>
                    </div>

                    {summary && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[#4F635B]">Teacher Comment</span>
                          <input
                            type="text"
                            value={draft.teacher}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [s.id]: { ...draft, teacher: e.target.value },
                              }))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[#4F635B]">Head Comment</span>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={draft.head}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [s.id]: { ...draft, head: e.target.value },
                                }))
                              }
                              className="flex-1 h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await saveReportComments(summary, draft.teacher, draft.head);
                                await loadClassData(selectedClassId);
                                showToast(`Comments updated for ${s.fullName}.`);
                              }}
                              className="px-3.5 h-10 rounded-lg border border-[#0F5132] text-[#0F5132] text-xs font-semibold hover:bg-[#E5F1EA] cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'timetable' && (
            <TimetablePage
              user={user}
              classes={classes}
              timetables={timetables}
              defaultClassId={selectedClassId}
              onRefresh={loadBase}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsPage
              user={user}
              classes={classes}
              announcements={announcements}
              globalSearch={effectiveSearch}
              onRefresh={loadBase}
            />
          )}
        </>
      )}
    </>
  );

  if (embedded) {
    return <div>{innerContent}</div>;
  }

  return (
    <DashboardShell
      school={school}
      user={user}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onSignOut={onSignOut}
      onViewPublicSite={onViewPublicSite}
    >
      {innerContent}
    </DashboardShell>
  );
}
