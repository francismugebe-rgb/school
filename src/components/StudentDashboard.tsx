import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  Download,
  FileText,
  GraduationCap,
  IdCard,
} from 'lucide-react';
import {
  fetchAnnouncements,
  fetchAssignments,
  fetchAttendanceByAdmissions,
  fetchClasses,
  fetchEvents,
  fetchExams,
  fetchReportSummariesByAdmissions,
  fetchResultsByAdmissions,
  fetchStudentsByAdmissions,
  fetchTimetables,
} from '../lib/db';
import { formatUsd, ordinalSuffix } from '../lib/grading';
import { downloadReportCardPdf, downloadStudentIdCardPdf } from '../lib/pdf';
import {
  Announcement,
  Assignment,
  AttendanceRecord,
  ExamSchedule,
  ReportSummary,
  SchoolClass,
  SchoolEvent,
  SchoolSettings,
  Student,
  SubjectResult,
  Timetable,
  UserProfile,
} from '../types';
import { AcademicsExtraPanel } from './AcademicsExtraPanel';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
import { EventsPanel } from './EventsPanel';
import { TimetablePage } from './TimetablePage';

interface StudentDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onSignOut: () => void;
  onViewPublicSite: () => void;
}

export function StudentDashboard({
  school,
  user,
  onSignOut,
  onViewPublicSite,
}: StudentDashboardProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [student, setStudent] = useState<Student | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [results, setResults] = useState<SubjectResult[]>([]);
  const [rawSummary, setRawSummary] = useState<ReportSummary | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<ExamSchedule[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cls, ann, tt, asg, exm, evt] = await Promise.all([
        fetchClasses(),
        fetchAnnouncements('student'),
        fetchTimetables(),
        fetchAssignments().catch(() => [] as Assignment[]),
        fetchExams().catch(() => [] as ExamSchedule[]),
        fetchEvents().catch(() => [] as SchoolEvent[]),
      ]);
      setClasses(cls);
      setAnnouncements(ann);
      setTimetables(tt);
      setAssignments(asg);
      setExams(exm);
      setEvents(evt);

      const adm = (user.admissionNumber || '').trim().toUpperCase();
      if (adm) {
        const [stus, att, res, sums] = await Promise.all([
          fetchStudentsByAdmissions([adm]),
          fetchAttendanceByAdmissions([adm]),
          fetchResultsByAdmissions([adm]),
          fetchReportSummariesByAdmissions([adm]),
        ]);
        setStudent(stus[0] || null);
        setAttendance(att);
        setResults(res.filter((r) => r.term === school.currentTerm));
        setRawSummary(sums.find((s) => s.term === school.currentTerm) || null);
      } else {
        setStudent(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [user.uid, user.admissionNumber]);

  const isPublished = rawSummary ? rawSummary.published !== false : false;
  const summary = isPublished ? rawSummary : null;
  const visibleResults = !rawSummary || isPublished ? results : [];
  const rankingsEnabled = school.rankingsEnabled !== false;

  const attStats = {
    present: attendance.filter((a) => a.status === 'Present').length,
    absent: attendance.filter((a) => a.status === 'Absent').length,
    late: attendance.filter((a) => a.status === 'Late').length,
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'My Profile', shortLabel: 'Home', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'results', label: 'My Results', shortLabel: 'Results', icon: <FileText className="w-5 h-5" /> },
    { id: 'academics', label: 'Homework & Exams', shortLabel: 'Homework', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'events', label: 'School Events', shortLabel: 'Events', icon: <Calendar className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
  ];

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
      {loading ? (
        <div className="h-48 rounded-xl bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] animate-pulse" />
      ) : (
        <div className="space-y-6">
          {!student && !['announcements', 'timetable', 'events'].includes(activeTab) ? (
            <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-6 sm:p-8 max-w-xl">
              <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">
                Welcome, {user.fullName}
              </h1>
              <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-2 leading-relaxed">
                Your student account is not yet linked to a student record. Please ask the School Admin to link your Admission Number to this account.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && student && (
                <div className="space-y-6">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                      {student.fullName}
                    </h1>
                    <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                      {student.className} · Admission No:{' '}
                      <span className="font-mono">{student.admissionNumber}</span> · {school.currentTerm}{' '}
                      {school.academicYear}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Term Average</p>
                      <p className="text-3xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums mt-1.5">
                        {summary ? `${summary.average}%` : '-'}
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                        {summary
                          ? `Grade ${summary.overallGrade}${
                              rankingsEnabled
                                ? ` · ${ordinalSuffix(summary.classPosition)} of ${summary.classSize}`
                                : ''
                            }`
                          : 'No published marks yet'}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Days Present</p>
                      <p className="text-3xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums mt-1.5">
                        {attStats.present}
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                        {attStats.absent} absent · {attStats.late} late
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Subjects Recorded</p>
                      <p className="text-3xl font-bold text-[#0B3D2E] dark:text-white tabular-nums mt-1.5">
                        {visibleResults.length}
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                        {school.currentTerm} {school.academicYear}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Fee Balance</p>
                      <p
                        className={`text-3xl font-bold tabular-nums mt-1.5 ${
                          student.balance > 0 ? 'text-[#996B0C] dark:text-[#EBD8A2]' : 'text-[#0F5132] dark:text-[#86EFAC]'
                        }`}
                      >
                        {formatUsd(Math.max(0, student.balance))}
                      </p>
                      <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                        Paid {formatUsd(student.feePaid)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {summary && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportCardPdf(school, student, summary, visibleResults, attStats)
                        }
                        className="inline-flex items-center gap-2 px-5 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download My Report Card PDF
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadStudentIdCardPdf(school, student)}
                      className="inline-flex items-center gap-2 px-5 py-3 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white font-semibold rounded-lg cursor-pointer"
                    >
                      <IdCard className="w-4 h-4" />
                      Download Student ID Card PDF
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'results' && student && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">
                        My Exam Results
                      </h1>
                      <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA]">
                        {summary
                          ? `Average ${summary.average}% · Grade ${summary.overallGrade}${
                              rankingsEnabled
                                ? ` · Position ${ordinalSuffix(summary.classPosition)} of ${summary.classSize}`
                                : ''
                            }`
                          : `${school.currentTerm} ${school.academicYear}`}
                      </p>
                    </div>
                    {summary && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportCardPdf(school, student, summary, visibleResults, attStats)
                        }
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download Report Card PDF
                      </button>
                    )}
                  </div>

                  {rawSummary && !isPublished ? (
                    <div className="bg-[#FCF8EE] dark:bg-[#1E2417] border border-[#EBD8A2] dark:border-[#4F4726] rounded-xl p-8 text-center">
                      <p className="font-bold text-[#7C5607] dark:text-[#EBD8A2]">
                        Results pending Headmaster approval
                      </p>
                      <p className="text-sm text-[#4F635B] dark:text-[#C5BEA0] mt-1">
                        Your report card will appear here once published.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[520px]">
                          <thead>
                            <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                              <th className="py-3.5 px-4">Subject</th>
                              <th className="py-3.5 px-3 text-center">Test 1</th>
                              <th className="py-3.5 px-3 text-center">Test 2</th>
                              <th className="py-3.5 px-3 text-center">Exam</th>
                              <th className="py-3.5 px-3 text-center">Total</th>
                              <th className="py-3.5 px-3 text-center">Grade</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                            {visibleResults.map((r) => (
                              <tr key={r.id}>
                                <td className="py-3.5 px-4 font-semibold text-[#0B3D2E] dark:text-white">
                                  {r.subject}
                                </td>
                                <td className="py-3.5 px-3 text-center tabular-nums">{r.test1}</td>
                                <td className="py-3.5 px-3 text-center tabular-nums">{r.test2}</td>
                                <td className="py-3.5 px-3 text-center tabular-nums">{r.exam}</td>
                                <td className="py-3.5 px-3 text-center font-bold tabular-nums">{r.total}%</td>
                                <td className="py-3.5 px-3 text-center font-bold text-[#0F5132] dark:text-[#86EFAC]">
                                  {r.grade}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {visibleResults.length === 0 && (
                          <div className="p-8 text-center text-[#4F635B] dark:text-[#9EB8AA] text-sm">
                            Your marks for this term have not been posted yet.
                          </div>
                        )}
                      </div>

                      {summary && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                            <p className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2] mb-1">
                              Teacher Comment
                            </p>
                            <p className="text-sm text-[#17241F] dark:text-[#DCE9E2] leading-relaxed">
                              {summary.teacherComment}
                            </p>
                          </div>
                          <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                            <p className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2] mb-1">
                              Headmaster Comment
                            </p>
                            <p className="text-sm text-[#17241F] dark:text-[#DCE9E2] leading-relaxed">
                              {summary.headComment}
                            </p>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTab === 'academics' && student && (
                <AcademicsExtraPanel
                  user={user}
                  school={school}
                  classes={classes}
                  assignments={assignments}
                  exams={exams}
                  canManage={false}
                  filterClassId={student.classId}
                  onRefresh={loadAll}
                  onToast={() => {}}
                />
              )}

              {activeTab === 'attendance' && student && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">My Attendance</h1>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Present</p>
                      <p className="text-3xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums mt-1">{attStats.present}</p>
                    </div>
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Absent</p>
                      <p className="text-3xl font-bold text-red-700 dark:text-red-400 tabular-nums mt-1">{attStats.absent}</p>
                    </div>
                    <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                      <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Late</p>
                      <p className="text-3xl font-bold text-[#996B0C] dark:text-[#EBD8A2] tabular-nums mt-1">{attStats.late}</p>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl divide-y divide-[#E6EFEA] dark:divide-[#203D31]">
                    {attendance.map((a) => (
                      <div key={a.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                        <span className="font-medium tabular-nums text-[#0B3D2E] dark:text-white">{a.date}</span>
                        <span
                          className={`font-bold ${
                            a.status === 'Present'
                              ? 'text-[#0F5132] dark:text-[#86EFAC]'
                              : a.status === 'Absent'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[#996B0C] dark:text-[#EBD8A2]'
                          }`}
                        >
                          {a.status}
                        </span>
                      </div>
                    ))}
                    {attendance.length === 0 && (
                      <div className="p-8 text-center text-[#4F635B] dark:text-[#9EB8AA] text-sm">
                        No attendance records yet.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'events' && (
            <EventsPanel events={events} canManage={false} onRefresh={loadAll} />
          )}

          {activeTab === 'timetable' && (
            <TimetablePage
              user={user}
              classes={classes}
              timetables={timetables}
              defaultClassId={student?.classId}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsPage
              user={user}
              classes={classes}
              announcements={announcements}
              parentChildren={student ? [student] : []}
              globalSearch={globalSearch}
              onRefresh={loadAll}
            />
          )}
        </div>
      )}
    </DashboardShell>
  );
}
