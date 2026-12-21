import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Download,
  EyeOff,
  FileCheck2,
  MessageSquare,
  Pencil,
  Save,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAllStudents,
  fetchAnnouncements,
  fetchAssignments,
  fetchAttendanceByClass,
  fetchClasses,
  fetchEnquiries,
  fetchExams,
  fetchMessagesForStaff,
  fetchReportSummariesByClass,
  fetchResultsByClass,
  fetchTimetables,
  initializeClassTermReports,
  publishAllClassReports,
  saveClassAttendance,
  saveReportComments,
  saveSubjectMarksAndRecalculate,
  updateStudentSubjects,
} from '../lib/db';
import { calculateGrade, calculateWeightedTotal, ordinalSuffix } from '../lib/grading';
import { downloadReportCardPdf } from '../lib/pdf';
import {
  Announcement,
  Assignment,
  AttendanceRecord,
  AttendanceStatus,
  DirectMessage,
  Enquiry,
  ExamSchedule,
  ReportSummary,
  SchoolClass,
  SchoolSettings,
  Student,
  SubjectResult,
  Timetable,
  UserProfile,
} from '../types';
import { AcademicsExtraPanel } from './AcademicsExtraPanel';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
import { EnrollmentPipelinePanel, getEnquiryStage } from './EnrollmentPipelinePanel';
import { MessagingPanel } from './MessagingPanel';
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
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<ExamSchedule[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [subjectEditStudent, setSubjectEditStudent] = useState<Student | null>(null);
  const [subjectEditText, setSubjectEditText] = useState('');
  const [generatingReports, setGeneratingReports] = useState(false);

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
  const canApproveReports = user.role === 'admin' || user.role === 'headmaster';
  const gradingScale = school.gradingScale || 'olevel';
  const rankingsEnabled = school.rankingsEnabled !== false;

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
        setSelectedClassId(
          user.assignedClassId && c.some((x) => x.id === user.assignedClassId)
            ? user.assignedClassId
            : c[0].id,
        );
      }

      if (!embedded) {
        const [asg, exm, msg, enq] = await Promise.all([
          fetchAssignments().catch(() => [] as Assignment[]),
          fetchExams().catch(() => [] as ExamSchedule[]),
          fetchMessagesForStaff().catch(() => [] as DirectMessage[]),
          fetchEnquiries().catch(() => [] as Enquiry[]),
        ]);
        setAssignments(asg);
        setExams(exm);
        setMessages(msg);
        setEnquiries(enq);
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
      .filter((s) => s.classId === selectedClassId && (s.status || 'active') === 'active')
      .filter((s) =>
        !q
          ? true
          : s.fullName.toLowerCase().includes(q) || s.admissionNumber.toLowerCase().includes(q),
      );
  }, [allStudents, selectedClassId, effectiveSearch]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(currentClass?.subjects || []);
    classStudents.forEach((s) => (s.subjects || []).forEach((sub) => set.add(sub)));
    return Array.from(set);
  }, [currentClass, classStudents]);

  const pendingTeacherEnrolments = useMemo(
    () => enquiries.filter((e) => e.type === 'admission' && getEnquiryStage(e) === 'teacher'),
    [enquiries],
  );

  useEffect(() => {
    if (availableSubjects.length > 0) {
      if (!selectedSubject || !availableSubjects.includes(selectedSubject)) {
        setSelectedSubject(availableSubjects[0]);
      }
    }
  }, [availableSubjects, selectedSubject]);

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
      const studentsInClass = allStudents.filter(
        (s) => s.classId === selectedClassId && (s.status || 'active') === 'active',
      );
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
      const studentsInClass = allStudents.filter(
        (s) => s.classId === selectedClassId && (s.status || 'active') === 'active',
      );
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
        gradingScale,
      });
      await loadClassData(selectedClassId);
      onDataChanged?.();
      showToast(
        `Saved ${selectedSubject} marks (${gradingScale === 'alevel' ? 'A-Level' : 'O-Level'} scale) and updated class averages.`,
      );
    } finally {
      setSavingMarks(false);
    }
  };

  const handlePublishAll = async (publish: boolean) => {
    const termSummaries = summaries.filter(
      (s) => s.term === school.currentTerm && s.academicYear === school.academicYear,
    );
    if (termSummaries.length === 0) return;
    await publishAllClassReports(termSummaries, user.fullName, publish);
    await loadClassData(selectedClassId);
    showToast(
      publish
        ? `Approved & published ${termSummaries.length} report cards for ${currentClass?.name}.`
        : `Unpublished ${termSummaries.length} report cards (hidden from parents/students).`,
    );
  };

  const getAttendanceStats = (studentId: string) => {
    const mine = attendanceRecords.filter((r) => r.studentId === studentId);
    return {
      present: mine.filter((r) => r.status === 'Present').length,
      absent: mine.filter((r) => r.status === 'Absent').length,
      late: mine.filter((r) => r.status === 'Late').length,
    };
  };

  const handleGenerateTermReports = async () => {
    if (!currentClass) return;
    setGeneratingReports(true);
    try {
      const studentsInClass = allStudents.filter(
        (s) => s.classId === selectedClassId && (s.status || 'active') === 'active',
      );
      const count = await initializeClassTermReports({
        classId: currentClass.id,
        classStudents: studentsInClass,
        existingResults: results,
        existingSummaries: summaries,
        term: school.currentTerm,
        academicYear: school.academicYear,
        schoolName: school.schoolName,
        gradingScale,
      });
      await loadClassData(selectedClassId);
      showToast(`Generated/refreshed ${count} term report card(s) for ${currentClass.name}.`);
    } finally {
      setGeneratingReports(false);
    }
  };

  const tabs: NavTab[] = [
    { id: 'students', label: 'My Class', icon: <Users className="w-5 h-5" /> },
    {
      id: 'enrolments',
      label: 'Enrolments',
      shortLabel: 'Enrol',
      badge: pendingTeacherEnrolments.length,
      icon: <UserCheck className="w-5 h-5" />,
    },
    { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'marks', label: 'Enter Marks', shortLabel: 'Marks', icon: <ClipboardList className="w-5 h-5" /> },
    { id: 'reports', label: 'Report Cards', shortLabel: 'Reports', icon: <FileCheck2 className="w-5 h-5" /> },
    { id: 'academics', label: 'Homework & Exams', shortLabel: 'Homework', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
  ];

  const innerContent = (
    <>
      {embedded && (
        <div className="mb-5 flex flex-wrap items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg w-fit max-w-full overflow-x-auto">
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
                activeTab === id
                  ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                  : 'text-[#4F635B] dark:text-[#9EB8AA]'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {toast && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] dark:bg-[#173628] border border-[#BBD6C6] dark:border-[#2C5A44] text-[#0B3D2E] dark:text-[#E7F2EC] text-sm font-semibold">
          {toast}
        </div>
      )}

      {['students', 'attendance', 'marks', 'reports'].includes(activeTab) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
              {activeTab === 'students' && 'My Class Students'}
              {activeTab === 'attendance' && 'Daily Attendance'}
              {activeTab === 'marks' && 'Marks Entry'}
              {activeTab === 'reports' && 'Report Cards (PDF)'}
            </h1>
            <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
              {currentClass?.name || 'Select a class'} · {school.currentTerm} {school.academicYear} ·{' '}
              {gradingScale === 'alevel' ? 'A-Level' : 'O-Level'} Grading
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'reports' && (
              <button
                type="button"
                disabled={generatingReports || classStudents.length === 0}
                onClick={handleGenerateTermReports}
                className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {generatingReports ? 'Generating...' : 'Generate Term Reports'}
              </button>
            )}
            {activeTab === 'reports' && canApproveReports && summaries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handlePublishAll(true)}
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg bg-[#C9972C] hover:bg-[#B08322] text-[#06281E] text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve &amp; Publish All
                </button>
                <button
                  type="button"
                  onClick={() => handlePublishAll(false)}
                  className="inline-flex items-center gap-1.5 h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] text-xs font-semibold cursor-pointer"
                >
                  <EyeOff className="w-4 h-4" />
                  Hide All
                </button>
              </>
            )}
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-11 px-4 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm font-semibold text-[#0B3D2E] dark:text-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] animate-pulse" />
      ) : (
        <>
          {activeTab === 'students' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {classStudents.map((s) => {
                const stats = getAttendanceStats(s.id);
                const summary = summaries.find((sum) => sum.studentId === s.id);
                const stuSubjects = s.subjects && s.subjects.length > 0 ? s.subjects : currentClass?.subjects || [];
                return (
                  <div
                    key={s.id}
                    className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <p className="font-bold text-[#0B3D2E] dark:text-white text-base truncate">
                        {s.fullName}
                      </p>
                      <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                        {s.admissionNumber}
                      </p>
                      <p className="text-sm text-[#3B4E46] dark:text-[#C4D8CD]">
                        Attendance: <strong className="text-[#0F5132] dark:text-[#86EFAC]">{stats.present}P</strong> ·{' '}
                        <strong className="text-red-700 dark:text-red-400">{stats.absent}A</strong> ·{' '}
                        <strong className="text-[#996B0C] dark:text-[#EBD8A2]">{stats.late}L</strong>
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                        <strong>Subjects:</strong> {stuSubjects.join(', ') || 'None assigned'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectEditStudent(s);
                          setSubjectEditText(stuSubjects.join(', '));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] dark:text-[#86EFAC] hover:underline cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit Subjects
                      </button>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-2xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums">
                        {summary ? `${summary.average}%` : '-'}
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                        {summary
                          ? `Grade ${summary.overallGrade}${
                              rankingsEnabled && summary.overallGrade !== 'N/A'
                                ? ` · ${ordinalSuffix(summary.classPosition)}`
                                : ''
                            }`
                          : 'No marks yet'}
                      </p>
                    </div>
                  </div>
                );
              })}
              {classStudents.length === 0 && (
                <div className="col-span-2 bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-10 text-center text-[#4F635B] dark:text-[#9EB8AA]">
                  No active students enrolled in this class yet.
                </div>
              )}
            </div>
          )}

          {activeTab === 'enrolments' && !embedded && (
            <EnrollmentPipelinePanel
              school={school}
              user={user}
              classes={classes}
              enquiries={enquiries}
              existingStudentsCount={allStudents.length}
              existingPaymentsCount={0}
              onRefresh={loadBase}
              onToast={showToast}
              onJumpToAcademic={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-3 text-sm font-semibold text-[#0B3D2E] dark:text-white">
                  <span>Date:</span>
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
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

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl divide-y divide-[#E6EFEA] dark:divide-[#203D31]">
                {classStudents.map((s) => {
                  const currentStatus = attendanceDraft[s.id] || 'Present';
                  return (
                    <div
                      key={s.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-[#0B3D2E] dark:text-white">{s.fullName}</p>
                        <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                          {s.admissionNumber}
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:w-auto">
                        {(['Present', 'Absent', 'Late'] as AttendanceStatus[]).map((status) => {
                          const active = currentStatus === status;
                          const styles =
                            status === 'Present'
                              ? active
                                ? 'bg-[#0F5132] text-white border-[#0F5132]'
                                : 'bg-white dark:bg-[#0D1E17] text-[#0F5132] dark:text-[#86EFAC] border-[#C8D8D0] dark:border-[#2B4B3E]'
                              : status === 'Absent'
                                ? active
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white dark:bg-[#0D1E17] text-red-700 dark:text-red-400 border-[#C8D8D0] dark:border-[#2B4B3E]'
                                : active
                                  ? 'bg-[#C9972C] text-[#06281E] border-[#C9972C]'
                                  : 'bg-white dark:bg-[#0D1E17] text-[#996B0C] dark:text-[#EBD8A2] border-[#C8D8D0] dark:border-[#2B4B3E]';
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
              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-semibold text-[#0B3D2E] dark:text-white">
                    Subject:
                  </label>
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm font-semibold"
                  >
                    {availableSubjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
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

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-3 text-center">Test 1</th>
                      <th className="py-3.5 px-3 text-center">Test 2</th>
                      <th className="py-3.5 px-3 text-center">Exam</th>
                      <th className="py-3.5 px-3 text-center">Total</th>
                      <th className="py-3.5 px-3 text-center">Grade</th>
                      <th className="py-3.5 px-4">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {classStudents.map((s) => {
                      const entry = marksDraft[s.id] || { test1: 0, test2: 0, exam: 0, comment: '' };
                      const total = calculateWeightedTotal(entry.test1, entry.test2, entry.exam);
                      const grade = calculateGrade(total, gradingScale);
                      return (
                        <tr key={s.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0B3D2E] dark:text-white">{s.fullName}</p>
                            <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                              {s.admissionNumber}
                            </p>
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
                                className="w-20 h-10 text-center rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] font-semibold tabular-nums"
                              />
                            </td>
                          ))}
                          <td className="py-3 px-3 text-center font-bold text-[#0B3D2E] dark:text-white tabular-nums">
                            {total}%
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-[#0F5132] dark:text-[#86EFAC]">
                            {grade}
                          </td>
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
                              className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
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
                const isPublished = summary?.published !== false;

                return (
                  <div
                    key={s.id}
                    className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-[#0B3D2E] dark:text-white">
                            {s.fullName}
                          </h3>
                          {summary && (
                            <span
                              className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                                isPublished
                                  ? 'bg-[#E5F1EA] text-[#0F5132]'
                                  : 'bg-[#FCF8EE] text-[#996B0C]'
                              }`}
                            >
                              {isPublished ? 'Published' : 'Draft / Hidden'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] tabular-nums">
                          {s.admissionNumber} · Avg: {summary ? `${summary.average}%` : '-'} · Grade:{' '}
                          {summary?.overallGrade || '-'}
                          {rankingsEnabled && summary
                            ? ` · Position: ${ordinalSuffix(summary.classPosition)} of ${summary.classSize}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {summary && canApproveReports && (
                          <button
                            type="button"
                            onClick={async () => {
                              await saveReportComments(
                                summary,
                                draft.teacher,
                                draft.head,
                                !isPublished,
                                user.fullName,
                              );
                              await loadClassData(selectedClassId);
                              showToast(
                                !isPublished
                                  ? `Published report card for ${s.fullName}.`
                                  : `Hidden report card for ${s.fullName}.`,
                              );
                            }}
                            className="px-3.5 py-2.5 rounded-lg border border-[#C9972C] text-[#7C5607] dark:text-[#EBD8A2] text-xs font-bold cursor-pointer"
                          >
                            {isPublished ? 'Unpublish' : 'Approve & Publish'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadReportCardPdf(school, s, summary, stuResults, attStats)
                          }
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          Report Card PDF
                        </button>
                      </div>
                    </div>

                    {summary && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">
                            Teacher Comment
                          </span>
                          <input
                            type="text"
                            value={draft.teacher}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [s.id]: { ...draft, teacher: e.target.value },
                              }))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">
                            Head Comment
                          </span>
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
                              className="flex-1 h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await saveReportComments(summary, draft.teacher, draft.head);
                                await loadClassData(selectedClassId);
                                showToast(`Comments updated for ${s.fullName}.`);
                              }}
                              className="px-3.5 h-10 rounded-lg border border-[#0F5132] text-[#0F5132] dark:text-[#86EFAC] text-xs font-semibold hover:bg-[#E5F1EA] dark:hover:bg-[#1D3B2F] cursor-pointer shrink-0"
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

          {activeTab === 'academics' && !embedded && (
            <AcademicsExtraPanel
              user={user}
              school={school}
              classes={classes}
              assignments={assignments}
              exams={exams}
              canManage
              onRefresh={loadBase}
              onToast={showToast}
            />
          )}

          {activeTab === 'messages' && !embedded && (
            <MessagingPanel
              user={user}
              messages={messages}
              students={classStudents}
              onRefresh={loadBase}
              onToast={showToast}
            />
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
      {subjectEditStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const nextSubs = subjectEditText
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
              await updateStudentSubjects(subjectEditStudent.id, nextSubs);
              setSubjectEditStudent(null);
              await loadBase();
              showToast(`Subjects updated for ${subjectEditStudent.fullName}.`);
            }}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">
                Update Subjects · {subjectEditStudent.fullName}
              </h2>
              <button type="button" onClick={() => setSubjectEditStudent(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Assigned Subjects (comma-separated)</span>
              <textarea
                rows={3}
                value={subjectEditText}
                onChange={(e) => setSubjectEditText(e.target.value)}
                placeholder="Mathematics, English, Science, History..."
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSubjectEditStudent(null)} className="px-4 py-2 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 bg-[#0F5132] text-white rounded-lg text-sm font-bold cursor-pointer">
                Save Subjects
              </button>
            </div>
          </form>
        </div>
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
