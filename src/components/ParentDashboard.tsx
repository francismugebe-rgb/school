import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  Download,
  FileText,
  GraduationCap,
  Plus,
  Receipt,
} from 'lucide-react';
import {
  fetchAnnouncements,
  fetchAttendanceByAdmissions,
  fetchClasses,
  fetchPaymentsByAdmissions,
  fetchReportSummariesByAdmissions,
  fetchResultsByAdmissions,
  fetchStudentsByAdmissions,
  fetchTimetables,
  updateUserChildAdmissions,
} from '../lib/db';
import { formatUsd, ordinalSuffix } from '../lib/grading';
import {
  downloadFeeReceiptPdf,
  downloadFeeStatementPdf,
  downloadReportCardPdf,
} from '../lib/pdf';
import {
  Announcement,
  AttendanceRecord,
  Payment,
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

interface ParentDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onSignOut: () => void;
  onViewPublicSite: () => void;
}

export function ParentDashboard({
  school,
  user,
  onUserUpdated,
  onSignOut,
  onViewPublicSite,
}: ParentDashboardProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [children, setChildren] = useState<Student[]>([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [results, setResults] = useState<SubjectResult[]>([]);
  const [summaries, setSummaries] = useState<ReportSummary[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);

  // Link additional child admission number
  const [newAdmInput, setNewAdmInput] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);

  const loadAll = async (admissions: string[]) => {
    setLoading(true);
    try {
      const [cls, ann, tt] = await Promise.all([
        fetchClasses(),
        fetchAnnouncements(true),
        fetchTimetables(),
      ]);
      setClasses(cls);
      setAnnouncements(ann);
      setTimetables(tt);

      if (admissions.length > 0) {
        const [stus, pays, att, res, sum] = await Promise.all([
          fetchStudentsByAdmissions(admissions),
          fetchPaymentsByAdmissions(admissions),
          fetchAttendanceByAdmissions(admissions),
          fetchResultsByAdmissions(admissions),
          fetchReportSummariesByAdmissions(admissions),
        ]);
        setChildren(stus);
        setPayments(pays);
        setAttendance(att);
        setResults(res);
        setSummaries(sum);
        if (!selectedChildId && stus.length > 0) {
          setSelectedChildId(stus[0].id);
        }
      } else {
        setChildren([]);
        setPayments([]);
        setAttendance([]);
        setResults([]);
        setSummaries([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(user.childAdmissionNumbers || []);
  }, [user.uid, (user.childAdmissionNumbers || []).join(',')]);

  const activeChild = children.find((c) => c.id === selectedChildId) || children[0] || null;
  const childPayments = activeChild ? payments.filter((p) => p.studentId === activeChild.id) : [];
  const childAttendance = activeChild ? attendance.filter((a) => a.studentId === activeChild.id) : [];
  const childResults = activeChild
    ? results.filter((r) => r.studentId === activeChild.id && r.term === school.currentTerm)
    : [];
  const childSummary = activeChild
    ? summaries.find((s) => s.studentId === activeChild.id && s.term === school.currentTerm) || null
    : null;

  const attStats = {
    present: childAttendance.filter((a) => a.status === 'Present').length,
    absent: childAttendance.filter((a) => a.status === 'Absent').length,
    late: childAttendance.filter((a) => a.status === 'Late').length,
  };

  const handleLinkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    const adm = newAdmInput.trim().toUpperCase();
    if (!adm) return;
    const updated = Array.from(new Set([...(user.childAdmissionNumbers || []), adm]));
    await updateUserChildAdmissions(user.uid, updated);
    const updatedProfile = { ...user, childAdmissionNumbers: updated };
    onUserUpdated(updatedProfile);
    setNewAdmInput('');
    setLinkMsg(`Linked admission number ${adm}.`);
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'My Children', shortLabel: 'Home', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'fees', label: 'Fees & Receipts', shortLabel: 'Fees', icon: <Receipt className="w-5 h-5" /> },
    { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'results', label: 'Results', icon: <FileText className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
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
        <div className="h-48 rounded-xl bg-white border border-[#DDE8E2] animate-pulse" />
      ) : (
        <div className="space-y-6">
          {/* Child Switcher if multiple children */}
          {children.length > 0 && activeTab !== 'announcements' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {children.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setSelectedChildId(child.id)}
                    className={`px-4 py-2.5 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                      activeChild?.id === child.id
                        ? 'bg-[#0F5132] text-white border-[#0F5132]'
                        : 'bg-white text-[#0B3D2E] border-[#DDE8E2] hover:bg-[#F2F7F4]'
                    }`}
                  >
                    {child.fullName} · {child.className}
                  </button>
                ))}
              </div>
              {activeChild && (
                <p className="text-xs font-mono text-[#4F635B]">
                  Admission No: {activeChild.admissionNumber}
                </p>
              )}
            </div>
          )}

          {children.length === 0 && activeTab !== 'announcements' && activeTab !== 'timetable' && (
            <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 sm:p-8 space-y-4 max-w-xl">
              <h1 className="text-2xl font-bold text-[#0B3D2E]">Link Your Child</h1>
              <p className="text-sm text-[#4F635B] leading-relaxed">
                No students were found for admission numbers{' '}
                <strong className="font-mono">
                  {(user.childAdmissionNumbers || []).join(', ') || 'none'}
                </strong>
                . Enter the official Admission Number issued by the School Admin below.
              </p>
              <form onSubmit={handleLinkChild} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  value={newAdmInput}
                  onChange={(e) => setNewAdmInput(e.target.value)}
                  placeholder="Enter admission number"
                  className="flex-1 h-12 px-4 rounded-lg border border-[#C8D8D0] font-mono text-base"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 h-12 bg-[#0F5132] text-white font-semibold rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Link Child
                </button>
              </form>
              {linkMsg && <p className="text-sm text-[#0F5132] font-semibold">{linkMsg}</p>}
            </div>
          )}

          {activeChild && activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                  {activeChild.fullName}
                </h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  {activeChild.className} · {school.currentTerm} {school.academicYear}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Fees Charged</p>
                  <p className="text-2xl font-bold text-[#0B3D2E] tabular-nums mt-1.5">
                    {formatUsd(activeChild.feeCharged)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Fees Paid</p>
                  <p className="text-2xl font-bold text-[#0F5132] tabular-nums mt-1.5">
                    {formatUsd(activeChild.feePaid)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Balance Remaining</p>
                  <p
                    className={`text-2xl font-bold tabular-nums mt-1.5 ${
                      activeChild.balance > 0 ? 'text-[#996B0C]' : 'text-[#0F5132]'
                    }`}
                  >
                    {formatUsd(Math.max(0, activeChild.balance))}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Term Average</p>
                  <p className="text-2xl font-bold text-[#0B3D2E] tabular-nums mt-1.5">
                    {childSummary ? `${childSummary.average}% (${childSummary.overallGrade})` : '-'}
                  </p>
                  {childSummary && (
                    <p className="text-xs text-[#4F635B] mt-0.5">
                      Position {ordinalSuffix(childSummary.classPosition)} of {childSummary.classSize}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => downloadFeeStatementPdf(school, activeChild, childPayments)}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Fee Statement PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadReportCardPdf(school, activeChild, childSummary, childResults, attStats)
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#C9972C] hover:bg-[#B8860B] text-[#06281E] font-bold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Report Card PDF
                </button>
              </div>

              {/* Add another child box */}
              <form
                onSubmit={handleLinkChild}
                className="bg-white border border-[#DDE8E2] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <p className="text-sm font-semibold text-[#0B3D2E] whitespace-nowrap">
                  Have another child?
                </p>
                <input
                  type="text"
                  value={newAdmInput}
                  onChange={(e) => setNewAdmInput(e.target.value)}
                  placeholder="Enter Admission Number"
                  className="flex-1 h-10 px-3 rounded-lg border border-[#C8D8D0] font-mono text-sm"
                />
                <button
                  type="submit"
                  className="h-10 px-4 bg-[#E5F1EA] hover:bg-[#D4E8DC] text-[#0B3D2E] text-sm font-semibold rounded-lg cursor-pointer shrink-0"
                >
                  Add Child
                </button>
              </form>
              {linkMsg && <p className="text-sm text-[#0F5132] font-semibold">{linkMsg}</p>}
            </div>
          )}

          {activeChild && activeTab === 'fees' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-[#0B3D2E]">Fees &amp; Payment History</h1>
                  <p className="text-sm text-[#4F635B]">
                    Charged {formatUsd(activeChild.feeCharged)} · Paid {formatUsd(activeChild.feePaid)} · Balance{' '}
                    <strong className="text-[#996B0C]">{formatUsd(Math.max(0, activeChild.balance))}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadFeeStatementPdf(school, activeChild, childPayments)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Fee Statement PDF
                </button>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Receipt No.</th>
                      <th className="py-3.5 px-4">Method</th>
                      <th className="py-3.5 px-4 text-right">Amount</th>
                      <th className="py-3.5 px-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] text-sm">
                    {childPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3.5 px-4 tabular-nums">{p.date}</td>
                        <td className="py-3.5 px-4 font-mono text-xs">{p.receiptNumber}</td>
                        <td className="py-3.5 px-4">{p.method}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#0F5132] tabular-nums">
                          {formatUsd(p.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => downloadFeeReceiptPdf(school, p, activeChild, 'download')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#0F5132] text-[#0F5132] text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {childPayments.length === 0 && (
                  <div className="p-8 text-center text-[#4F635B] text-sm">
                    No payments recorded yet for {activeChild.fullName}.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeChild && activeTab === 'attendance' && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold text-[#0B3D2E]">Attendance Record</h1>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Present Days</p>
                  <p className="text-3xl font-bold text-[#0F5132] tabular-nums mt-1">{attStats.present}</p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Absent Days</p>
                  <p className="text-3xl font-bold text-red-700 tabular-nums mt-1">{attStats.absent}</p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Late Days</p>
                  <p className="text-3xl font-bold text-[#996B0C] tabular-nums mt-1">{attStats.late}</p>
                </div>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl divide-y divide-[#E6EFEA]">
                {childAttendance.map((a) => (
                  <div key={a.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                    <span className="font-medium tabular-nums text-[#0B3D2E]">{a.date}</span>
                    <span
                      className={`font-bold ${
                        a.status === 'Present'
                          ? 'text-[#0F5132]'
                          : a.status === 'Absent'
                            ? 'text-red-700'
                            : 'text-[#996B0C]'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                ))}
                {childAttendance.length === 0 && (
                  <div className="p-8 text-center text-[#4F635B] text-sm">
                    No attendance recorded yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeChild && activeTab === 'results' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-[#0B3D2E]">Exam Results &amp; Report Card</h1>
                  <p className="text-sm text-[#4F635B]">
                    {childSummary
                      ? `Average ${childSummary.average}% · Grade ${childSummary.overallGrade} · Position ${ordinalSuffix(childSummary.classPosition)} of ${childSummary.classSize}`
                      : `${school.currentTerm} ${school.academicYear}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadReportCardPdf(school, activeChild, childSummary, childResults, attStats)
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Report Card PDF
                </button>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
                      <th className="py-3.5 px-4">Subject</th>
                      <th className="py-3.5 px-3 text-center">Test 1</th>
                      <th className="py-3.5 px-3 text-center">Test 2</th>
                      <th className="py-3.5 px-3 text-center">Exam</th>
                      <th className="py-3.5 px-3 text-center">Total</th>
                      <th className="py-3.5 px-3 text-center">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] text-sm">
                    {childResults.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3.5 px-4 font-semibold text-[#0B3D2E]">{r.subject}</td>
                        <td className="py-3.5 px-3 text-center tabular-nums">{r.test1}</td>
                        <td className="py-3.5 px-3 text-center tabular-nums">{r.test2}</td>
                        <td className="py-3.5 px-3 text-center tabular-nums">{r.exam}</td>
                        <td className="py-3.5 px-3 text-center font-bold tabular-nums">{r.total}%</td>
                        <td className="py-3.5 px-3 text-center font-bold text-[#0F5132]">{r.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {childSummary && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                    <p className="text-xs font-semibold text-[#7C5607] mb-1">Teacher Comment</p>
                    <p className="text-sm text-[#17241F] leading-relaxed">
                      {childSummary.teacherComment}
                    </p>
                  </div>
                  <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                    <p className="text-xs font-semibold text-[#7C5607] mb-1">Headmaster Comment</p>
                    <p className="text-sm text-[#17241F] leading-relaxed">
                      {childSummary.headComment}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsPage
              user={user}
              classes={classes}
              announcements={announcements}
              parentChildren={children}
              globalSearch={globalSearch}
              onRefresh={() => loadAll(user.childAdmissionNumbers || [])}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetablePage
              user={user}
              classes={classes}
              timetables={timetables}
              defaultClassId={activeChild?.classId}
              onRefresh={() => loadAll(user.childAdmissionNumbers || [])}
            />
          )}
        </div>
      )}
    </DashboardShell>
  );
}
