import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  IdCard,
  MessageSquare,
  Plus,
  Receipt,
  X,
} from 'lucide-react';
import {
  fetchAnnouncements,
  fetchAssignments,
  fetchAttendanceByAdmissions,
  fetchClasses,
  fetchEnquiriesByParent,
  fetchEvents,
  fetchExams,
  fetchMessagesForParent,
  fetchPaymentRequestsByAdmissions,
  fetchPaymentsByAdmissions,
  fetchReportSummariesByAdmissions,
  fetchResultsByAdmissions,
  fetchStudentsByAdmissions,
  fetchTimetables,
  submitEnquiry,
  submitPaymentRequest,
  updateUserChildAdmissions,
} from '../lib/db';
import { formatUsd, ordinalSuffix } from '../lib/grading';
import {
  downloadFeeReceiptPdf,
  downloadFeeStatementPdf,
  downloadReportCardPdf,
  downloadStudentIdCardPdf,
} from '../lib/pdf';
import {
  Announcement,
  Assignment,
  AttendanceRecord,
  DirectMessage,
  Enquiry,
  ExamSchedule,
  Payment,
  PaymentMethod,
  PaymentRequest,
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
import { getEnquiryStage } from './EnrollmentPipelinePanel';
import { EventsPanel } from './EventsPanel';
import { MessagingPanel } from './MessagingPanel';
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
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [results, setResults] = useState<SubjectResult[]>([]);
  const [summaries, setSummaries] = useState<ReportSummary[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<ExamSchedule[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [myEnrolments, setMyEnrolments] = useState<Enquiry[]>([]);

  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrolSubmitting, setEnrolSubmitting] = useState(false);
  const [enrolForm, setEnrolForm] = useState({
    firstName: user.firstName || user.fullName.split(' ')[0] || '',
    surname: user.surname || user.fullName.split(' ').slice(1).join(' ') || '',
    phone: user.phone || '',
    address: user.address || '',
    studentName: '',
    studentGender: 'Male' as 'Male' | 'Female',
    studentDob: '2012-05-15',
    formLevel: 1,
    classId: '',
    notes: '',
  });

  const [paynowConfigured, setPaynowConfigured] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    method: 'EcoCash' as PaymentMethod,
    reference: '',
    payerPhone: user.phone || '',
  });
  const [toast, setToast] = useState<string | null>(null);

  // Link additional child admission number
  const [newAdmInput, setNewAdmInput] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    fetch('/api/payments/paynow/status')
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((d) => setPaynowConfigured(Boolean(d?.configured)))
      .catch(() => setPaynowConfigured(false));
  }, []);

  const loadAll = async (admissions: string[]) => {
    setLoading(true);
    try {
      const [cls, ann, tt, asg, exm, evt] = await Promise.all([
        fetchClasses(),
        fetchAnnouncements(true),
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

      const [msgs, enqs] = await Promise.all([
        fetchMessagesForParent(user.uid, admissions).catch(() => [] as DirectMessage[]),
        fetchEnquiriesByParent(user.uid).catch(() => [] as Enquiry[]),
      ]);
      setMessages(msgs);
      setMyEnrolments(enqs.filter((e) => e.type === 'admission'));

      // Auto-link any newly completed enrolments to this parent's account
      const completedAdms = enqs
        .map((e) => (e.enrolledAdmissionNumber || '').trim().toUpperCase())
        .filter(Boolean);
      const currentSet = new Set(admissions.map((a) => a.trim().toUpperCase()));
      const missingAdms = completedAdms.filter((adm) => !currentSet.has(adm));
      if (missingAdms.length > 0) {
        const merged = Array.from(new Set([...admissions, ...missingAdms]));
        admissions = merged;
        await updateUserChildAdmissions(user.uid, merged).catch(() => {});
        onUserUpdated({ ...user, childAdmissionNumbers: merged });
      }

      if (admissions.length > 0) {
        const [stus, pays, prqs, att, res, sum] = await Promise.all([
          fetchStudentsByAdmissions(admissions),
          fetchPaymentsByAdmissions(admissions),
          fetchPaymentRequestsByAdmissions(admissions).catch(() => [] as PaymentRequest[]),
          fetchAttendanceByAdmissions(admissions),
          fetchResultsByAdmissions(admissions),
          fetchReportSummariesByAdmissions(admissions),
        ]);
        setChildren(stus);
        setPayments(pays);
        setPaymentRequests(prqs);
        setAttendance(att);
        setResults(res);
        setSummaries(sum);
        if (!selectedChildId && stus.length > 0) {
          setSelectedChildId(stus[0].id);
        }
      } else {
        setChildren([]);
        setPayments([]);
        setPaymentRequests([]);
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
  const childRequests = activeChild
    ? paymentRequests.filter((r) => r.studentId === activeChild.id)
    : [];
  const childAttendance = activeChild ? attendance.filter((a) => a.studentId === activeChild.id) : [];

  const rawSummary = activeChild
    ? summaries.find((s) => s.studentId === activeChild.id && s.term === school.currentTerm) || null
    : null;
  // Respect Headmaster approval/publish workflow
  const isPublished = rawSummary ? rawSummary.published !== false : false;
  const childSummary = isPublished ? rawSummary : null;
  const childResults =
    activeChild && (!rawSummary || isPublished)
      ? results.filter((r) => r.studentId === activeChild.id && r.term === school.currentTerm)
      : [];
  const rankingsEnabled = school.rankingsEnabled !== false;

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

  const handleSubmitOnlinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    const amount = Number(payForm.amount);
    if (!amount || amount <= 0) {
      showToast('Enter a valid USD amount.');
      return;
    }

    setSubmittingPay(true);
    try {
      // If Paynow live backend credentials are configured & parent selected Paynow, initiate real gateway session
      if (paynowConfigured && payForm.method === 'Paynow') {
        const ref = `PN-${activeChild.admissionNumber}-${Date.now().toString(36).toUpperCase()}`;
        const resp = await fetch('/api/payments/paynow/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reference: ref,
            amount,
            email: user.email,
            phone: payForm.payerPhone,
            method: 'web',
            description: `${school.schoolName} Fees - ${activeChild.fullName}`,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Could not initiate Paynow session.');
        }
        await submitPaymentRequest({
          student: activeChild,
          amount,
          method: 'Paynow',
          reference: ref,
          payerPhone: payForm.payerPhone,
          term: school.currentTerm,
          academicYear: school.academicYear,
          submittedBy: { uid: user.uid, fullName: user.fullName },
        });
        setShowPayModal(false);
        await loadAll(user.childAdmissionNumbers || []);
        showToast(
          `Paynow session initiated (Ref: ${ref}). Complete checkout via Paynow; Bursar confirms upon settlement.`,
        );
        return;
      }

      if (!payForm.reference.trim()) {
        showToast('Please enter the payment transaction reference from your EcoCash/Bank SMS.');
        return;
      }

      await submitPaymentRequest({
        student: activeChild,
        amount,
        method: payForm.method,
        reference: payForm.reference.trim(),
        payerPhone: payForm.payerPhone,
        term: school.currentTerm,
        academicYear: school.academicYear,
        submittedBy: { uid: user.uid, fullName: user.fullName },
      });
      setShowPayModal(false);
      setPayForm({ ...payForm, reference: '' });
      await loadAll(user.childAdmissionNumbers || []);
      showToast(
        'Payment reference submitted as PENDING. It will update your balance after the Bursar verifies it.',
      );
    } catch (err) {
      showToast((err as Error).message || 'Could not submit payment.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'My Children', shortLabel: 'Home', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'fees', label: 'Fees & Receipts', shortLabel: 'Fees', icon: <Receipt className="w-5 h-5" /> },
    { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'results', label: 'Results', icon: <FileText className="w-5 h-5" /> },
    { id: 'academics', label: 'Homework & Exams', shortLabel: 'Homework', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'events', label: 'School Events', shortLabel: 'Events', icon: <Calendar className="w-5 h-5" /> },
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
      {toast && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] dark:bg-[#173628] border border-[#BBD6C6] dark:border-[#2C5A44] text-[#0B3D2E] dark:text-[#E7F2EC] text-sm font-semibold">
          {toast}
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] animate-pulse" />
      ) : (
        <div className="space-y-6">
          {children.length > 0 && !['announcements', 'events', 'messages'].includes(activeTab) && (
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
                        : 'bg-white dark:bg-[#132920] text-[#0B3D2E] dark:text-white border-[#DDE8E2] dark:border-[#244336] hover:bg-[#F2F7F4] dark:hover:bg-[#183328]'
                    }`}
                  >
                    {child.fullName} · {child.className}
                  </button>
                ))}
              </div>
              {activeChild && (
                <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                  Admission No: {activeChild.admissionNumber}
                </p>
              )}
            </div>
          )}

          {myEnrolments.length > 0 && !['announcements', 'timetable', 'events', 'messages'].includes(activeTab) && (
            <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0B3D2E] dark:text-white">
                    My Enrolment Applications
                  </h2>
                  <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                    Track every step: Class Teacher → Headmaster → Bursar &amp; Fees → Active Student
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F5132] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Enrol Another Child
                </button>
              </div>
              <div className="space-y-3">
                {myEnrolments.map((enq) => {
                  const stage = getEnquiryStage(enq);
                  const stepLabel = (label: string, state: 'done' | 'current' | 'rejected' | 'waiting') => (
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                        state === 'done'
                          ? 'bg-[#E5F1EA] text-[#0F5132] border-[#BBD6C6]'
                          : state === 'current'
                            ? 'bg-[#FCF8EE] text-[#7C5607] border-[#E5C97B]'
                            : state === 'rejected'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-[#F4F7F5] dark:bg-[#0D1E17] text-[#6B8077] border-[#DDE8E2] dark:border-[#244336]'
                      }`}
                    >
                      {state === 'done' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                      <span>{label}</span>
                    </div>
                  );

                  return (
                    <div
                      key={enq.id}
                      className="p-4 rounded-xl border border-[#E6EFEA] dark:border-[#203D31] bg-[#F7FAF8] dark:bg-[#0D1E17] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[#0B3D2E] dark:text-white text-sm">
                            {enq.studentName || enq.fullName}
                          </p>
                          <span className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                            {enq.formLevel ? `${enq.formLevel} · ` : ''}{enq.className || enq.classApplied}
                          </span>
                          {enq.referenceNumber && (
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-[#C8D8D0] text-[#0F5132]">
                              {enq.referenceNumber}
                            </span>
                          )}
                        </div>
                        {enq.enrolledAdmissionNumber && (
                          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-[#0B3D2E] text-[#EBD8A2]">
                            {enq.enrolledAdmissionNumber}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {stepLabel(
                          '1. Class Teacher',
                          enq.teacherApproval?.status === 'accepted'
                            ? 'done'
                            : enq.teacherApproval?.status === 'rejected'
                              ? 'rejected'
                              : stage === 'teacher'
                                ? 'current'
                                : 'waiting',
                        )}
                        {stepLabel(
                          '2. Headmaster',
                          enq.headmasterApproval?.status === 'accepted'
                            ? 'done'
                            : enq.headmasterApproval?.status === 'rejected'
                              ? 'rejected'
                              : stage === 'headmaster'
                                ? 'current'
                                : 'waiting',
                        )}
                        {stepLabel(
                          '3. Bursar & Fees',
                          enq.bursarApproval?.status === 'accepted' || stage === 'completed'
                            ? 'done'
                            : enq.bursarApproval?.status === 'rejected'
                              ? 'rejected'
                              : stage === 'bursar'
                                ? 'current'
                                : 'waiting',
                        )}
                        {stepLabel(
                          '4. Enrolled & Active',
                          stage === 'completed' ? 'done' : 'waiting',
                        )}
                      </div>
                      {typeof enq.initialFeeAmount === 'number' && (
                        <p className="text-xs text-[#3B4E46] dark:text-[#C4D8CD] tabular-nums">
                          Term Fee Updated: <strong>{formatUsd(enq.initialFeeAmount)}</strong> · Balance:{' '}
                          <strong>{formatUsd(Math.max(0, enq.feeBalance ?? 0))}</strong>
                          {enq.selectedSubjects && enq.selectedSubjects.length > 0
                            ? ` · Subjects: ${enq.selectedSubjects.join(', ')}`
                            : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {children.length === 0 &&
            !['announcements', 'timetable', 'events', 'messages'].includes(activeTab) && (
              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-6 sm:p-8 space-y-4 max-w-xl">
                <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">
                  {myEnrolments.length > 0 ? 'Your Enrolment Is In Progress' : 'Enrol or Link Your Child'}
                </h1>
                <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] leading-relaxed">
                  {myEnrolments.length > 0
                    ? 'Once the Class Teacher, Headmaster, and Bursar complete approval above, your child will appear automatically here with fees, subjects, attendance, and report cards.'
                    : 'Already enrolled? Enter the official Admission Number below, or submit a new online enrolment application.'}
                </p>
                <form onSubmit={handleLinkChild} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    value={newAdmInput}
                    onChange={(e) => setNewAdmInput(e.target.value)}
                    placeholder="Enter admission number"
                    className="flex-1 h-12 px-4 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] font-mono text-base"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-5 h-12 bg-[#0F5132] text-white font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Link Child
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#C9972C] text-[#7C5607] dark:text-[#EBD8A2] text-sm font-bold rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Enrol New Child
                </button>
                {linkMsg && <p className="text-sm text-[#0F5132] font-semibold">{linkMsg}</p>}
              </div>
            )}

          {activeChild && activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                  {activeChild.fullName}
                </h1>
                <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                  {activeChild.className} · {school.currentTerm} {school.academicYear}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Fees Charged</p>
                  <p className="text-2xl font-bold text-[#0B3D2E] dark:text-white tabular-nums mt-1.5">
                    {formatUsd(activeChild.feeCharged)}
                  </p>
                  {activeChild.discount && activeChild.discount > 0 ? (
                    <p className="text-xs text-[#7C5607] dark:text-[#EBD8A2] mt-0.5">
                      Discount: -{formatUsd(activeChild.discount)}
                    </p>
                  ) : null}
                </div>
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Fees Paid</p>
                  <p className="text-2xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums mt-1.5">
                    {formatUsd(activeChild.feePaid)}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Balance Remaining</p>
                  <p
                    className={`text-2xl font-bold tabular-nums mt-1.5 ${
                      activeChild.balance > 0 ? 'text-[#996B0C] dark:text-[#EBD8A2]' : 'text-[#0F5132] dark:text-[#86EFAC]'
                    }`}
                  >
                    {formatUsd(Math.max(0, activeChild.balance))}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Term Average</p>
                  <p className="text-2xl font-bold text-[#0B3D2E] dark:text-white tabular-nums mt-1.5">
                    {childSummary ? `${childSummary.average}% (${childSummary.overallGrade})` : '-'}
                  </p>
                  {childSummary && rankingsEnabled && (
                    <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-0.5">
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
                  Fee Statement PDF
                </button>
                {childSummary && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadReportCardPdf(school, activeChild, childSummary, childResults, attStats)
                    }
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#C9972C] hover:bg-[#B8860B] text-[#06281E] font-bold rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Report Card PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadStudentIdCardPdf(school, activeChild)}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white font-semibold rounded-lg cursor-pointer"
                >
                  <IdCard className="w-4 h-4" />
                  Student ID Card PDF
                </button>
              </div>

              <form
                onSubmit={handleLinkChild}
                className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <p className="text-sm font-semibold text-[#0B3D2E] dark:text-white whitespace-nowrap">
                  Have another child?
                </p>
                <input
                  type="text"
                  value={newAdmInput}
                  onChange={(e) => setNewAdmInput(e.target.value)}
                  placeholder="Enter Admission Number"
                  className="flex-1 h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] font-mono text-sm"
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
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">
                    Fees &amp; Payment History
                  </h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA]">
                    Charged {formatUsd(activeChild.feeCharged)} · Paid {formatUsd(activeChild.feePaid)} · Balance{' '}
                    <strong className="text-[#996B0C] dark:text-[#EBD8A2]">
                      {formatUsd(Math.max(0, activeChild.balance))}
                    </strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayForm({
                        amount: activeChild.balance > 0 ? String(activeChild.balance) : '',
                        method: paynowConfigured ? 'Paynow' : 'EcoCash',
                        reference: '',
                        payerPhone: user.phone || '',
                      });
                      setShowPayModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C9972C] hover:bg-[#B08322] text-[#06281E] text-sm font-bold rounded-lg cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    Submit Fee Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFeeStatementPdf(school, activeChild, childPayments)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Fee Statement PDF
                  </button>
                </div>
              </div>

              {/* Payment Instructions */}
              <div className="bg-[#FCF8EE] dark:bg-[#1E2417] border border-[#EBD8A2] dark:border-[#4F4726] rounded-xl p-4 text-sm text-[#3B4E46] dark:text-[#E8E2C8] space-y-1">
                <p className="font-bold text-[#7C5607] dark:text-[#EBD8A2]">Official Payment Channels</p>
                <p>
                  <strong>EcoCash:</strong> {school.ecocashNumber} ({school.ecocashMerchant})
                  {school.innbucksNumber ? ` · InnBucks: ${school.innbucksNumber}` : ''}
                  {school.onemoneyNumber ? ` · OneMoney: ${school.onemoneyNumber}` : ''}
                </p>
                <p>
                  <strong>Bank:</strong> {school.bankDetails}
                </p>
                <p className="text-xs text-[#5A6E65] dark:text-[#C5BEA0]">
                  {paynowConfigured
                    ? 'Paynow online gateway is enabled. Verified transactions update automatically once confirmed.'
                    : 'Submit your mobile money or bank reference below. Payments remain Pending until verified by the Bursar office.'}
                </p>
              </div>

              {/* Submitted Payment Requests Status */}
              {childRequests.length > 0 && (
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#0B3D2E] dark:text-white">
                    Submitted Payment Verifications
                  </h2>
                  <div className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {childRequests.map((r) => (
                      <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold">{r.method}</span> · {formatUsd(r.amount)} ·{' '}
                          <span className="font-mono text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                            Ref: {r.reference}
                          </span>
                          {r.notes && (
                            <span className="block text-xs text-red-700 dark:text-red-400">{r.notes}</span>
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                            r.status === 'verified'
                              ? 'bg-[#E5F1EA] text-[#0F5132]'
                              : r.status === 'rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-[#FCF8EE] text-[#996B0C]'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Receipt No.</th>
                      <th className="py-3.5 px-4">Method</th>
                      <th className="py-3.5 px-4 text-right">Amount</th>
                      <th className="py-3.5 px-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {childPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3.5 px-4 tabular-nums">{p.date}</td>
                        <td className="py-3.5 px-4 font-mono text-xs">{p.receiptNumber}</td>
                        <td className="py-3.5 px-4">{p.method}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums">
                          {formatUsd(p.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => downloadFeeReceiptPdf(school, p, activeChild, 'download')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#0F5132] text-[#0F5132] dark:text-[#86EFAC] text-xs font-semibold rounded-lg cursor-pointer"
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
                  <div className="p-8 text-center text-[#4F635B] dark:text-[#9EB8AA] text-sm">
                    No confirmed payments recorded yet for {activeChild.fullName}.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeChild && activeTab === 'attendance' && (
            <div className="space-y-5">
              <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">Attendance Record</h1>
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
                {childAttendance.map((a) => (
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
                {childAttendance.length === 0 && (
                  <div className="p-8 text-center text-[#4F635B] dark:text-[#9EB8AA] text-sm">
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
                  <h1 className="text-2xl font-bold text-[#0B3D2E] dark:text-white">
                    Exam Results &amp; Report Card
                  </h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA]">
                    {childSummary
                      ? `Average ${childSummary.average}% · Grade ${childSummary.overallGrade}${
                          rankingsEnabled
                            ? ` · Position ${ordinalSuffix(childSummary.classPosition)} of ${childSummary.classSize}`
                            : ''
                        }`
                      : `${school.currentTerm} ${school.academicYear}`}
                  </p>
                </div>
                {childSummary && (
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
                )}
              </div>

              {rawSummary && !isPublished ? (
                <div className="bg-[#FCF8EE] dark:bg-[#1E2417] border border-[#EBD8A2] dark:border-[#4F4726] rounded-xl p-8 text-center">
                  <p className="font-bold text-[#7C5607] dark:text-[#EBD8A2]">
                    Report card awaiting Headmaster approval
                  </p>
                  <p className="text-sm text-[#4F635B] dark:text-[#C5BEA0] mt-1">
                    Results for {school.currentTerm} will appear here once formally published by the school office.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[540px]">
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
                        {childResults.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3.5 px-4 font-semibold text-[#0B3D2E] dark:text-white">{r.subject}</td>
                            <td className="py-3.5 px-3 text-center tabular-nums">{r.test1}</td>
                            <td className="py-3.5 px-3 text-center tabular-nums">{r.test2}</td>
                            <td className="py-3.5 px-3 text-center tabular-nums">{r.exam}</td>
                            <td className="py-3.5 px-3 text-center font-bold tabular-nums">{r.total}%</td>
                            <td className="py-3.5 px-3 text-center font-bold text-[#0F5132] dark:text-[#86EFAC]">{r.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {childResults.length === 0 && (
                      <div className="p-8 text-center text-sm text-[#4F635B] dark:text-[#9EB8AA]">
                        No published results for this term yet.
                      </div>
                    )}
                  </div>

                  {childSummary && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                        <p className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2] mb-1">Teacher Comment</p>
                        <p className="text-sm text-[#17241F] dark:text-[#DCE9E2] leading-relaxed">
                          {childSummary.teacherComment}
                        </p>
                      </div>
                      <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                        <p className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2] mb-1">Headmaster Comment</p>
                        <p className="text-sm text-[#17241F] dark:text-[#DCE9E2] leading-relaxed">
                          {childSummary.headComment}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeChild && activeTab === 'academics' && (
            <AcademicsExtraPanel
              user={user}
              school={school}
              classes={classes}
              assignments={assignments}
              exams={exams}
              canManage={false}
              filterClassId={activeChild.classId}
              onRefresh={() => loadAll(user.childAdmissionNumbers || [])}
              onToast={showToast}
            />
          )}

          {activeTab === 'messages' && (
            <MessagingPanel
              user={user}
              messages={messages}
              students={children}
              onRefresh={() => loadAll(user.childAdmissionNumbers || [])}
              onToast={showToast}
            />
          )}

          {activeTab === 'events' && (
            <EventsPanel
              events={events}
              canManage={false}
              onRefresh={() => loadAll(user.childAdmissionNumbers || [])}
            />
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

      {/* Submit Payment Modal */}
      {showPayModal && activeChild && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitOnlinePayment}
            className="bg-white dark:bg-[#132920] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E] dark:text-white">
                Submit Fee Payment
              </h2>
              <button type="button" onClick={() => setShowPayModal(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F2F7F4] dark:bg-[#0D1E17] text-sm">
              <p className="font-bold text-[#0B3D2E] dark:text-white">{activeChild.fullName}</p>
              <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                Balance Remaining: <strong>{formatUsd(Math.max(0, activeChild.balance))}</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Amount (USD) *</span>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Channel *</span>
                <select
                  value={payForm.method}
                  onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentMethod })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                >
                  <option value="EcoCash">EcoCash</option>
                  <option value="Innbucks">InnBucks</option>
                  <option value="OneMoney">OneMoney</option>
                  <option value="Bank">Bank Transfer</option>
                  <option value="Paynow">Paynow</option>
                  <option value="Card">Card</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Payer Phone Number</span>
              <input
                type="tel"
                value={payForm.payerPhone}
                onChange={(e) => setPayForm({ ...payForm, payerPhone: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>

            {!(paynowConfigured && payForm.method === 'Paynow') && (
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Transaction / Confirmation Reference *</span>
                <input
                  type="text"
                  required
                  value={payForm.reference}
                  onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                  placeholder="Enter EcoCash/Bank SMS reference"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm font-mono"
                />
                <span className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                  This is logged as <strong>Pending Verification</strong> until confirmed by the Bursar.
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPay}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {submittingPay ? 'Submitting...' : 'Submit for Verification'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Enrol New Child Modal */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!enrolForm.firstName.trim() || !enrolForm.surname.trim() || !enrolForm.address.trim() || !enrolForm.studentName.trim()) {
                showToast('Please fill in Name, Surname, Address, and Student Full Name.');
                return;
              }
              setEnrolSubmitting(true);
              try {
                const levelClasses = classes.filter((c) => c.level === enrolForm.formLevel);
                const pool = levelClasses.length > 0 ? levelClasses : classes;
                const chosen = pool.find((c) => c.id === enrolForm.classId) || pool[0] || null;
                const classLabel = chosen ? chosen.name : `Form ${enrolForm.formLevel}`;
                const ref = await submitEnquiry({
                  type: 'admission',
                  fullName: `${enrolForm.firstName.trim()} ${enrolForm.surname.trim()}`.trim(),
                  parentFirstName: enrolForm.firstName.trim(),
                  parentSurname: enrolForm.surname.trim(),
                  phone: enrolForm.phone.trim(),
                  email: user.email,
                  address: enrolForm.address.trim(),
                  parentUid: user.uid,
                  formLevel: `Form ${enrolForm.formLevel}`,
                  classId: chosen?.id || '',
                  className: classLabel,
                  classApplied: classLabel,
                  studentName: enrolForm.studentName.trim(),
                  studentGender: enrolForm.studentGender,
                  studentDob: enrolForm.studentDob,
                  selectedSubjects: chosen?.subjects || [],
                  message:
                    enrolForm.notes.trim() ||
                    `Enrolment submitted from Parent Portal for ${enrolForm.studentName.trim()} (${classLabel}).`,
                });
                setShowEnrollModal(false);
                setEnrolForm({ ...enrolForm, studentName: '', notes: '' });
                await loadAll(user.childAdmissionNumbers || []);
                showToast(`Enrolment submitted (Ref: ${ref})! Sent to Class Teacher for acceptance.`);
              } finally {
                setEnrolSubmitting(false);
              }
            }}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">Enrol Child</h2>
              <button type="button" onClick={() => setShowEnrollModal(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Parent Name *</span>
                <input
                  type="text"
                  required
                  value={enrolForm.firstName}
                  onChange={(e) => setEnrolForm({ ...enrolForm, firstName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Parent Surname *</span>
                <input
                  type="text"
                  required
                  value={enrolForm.surname}
                  onChange={(e) => setEnrolForm({ ...enrolForm, surname: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Phone Number *</span>
                <input
                  type="tel"
                  required
                  value={enrolForm.phone}
                  onChange={(e) => setEnrolForm({ ...enrolForm, phone: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Home Address *</span>
                <input
                  type="text"
                  required
                  value={enrolForm.address}
                  onChange={(e) => setEnrolForm({ ...enrolForm, address: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Student Full Name *</span>
              <input
                type="text"
                required
                value={enrolForm.studentName}
                onChange={(e) => setEnrolForm({ ...enrolForm, studentName: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Gender</span>
                <select
                  value={enrolForm.studentGender}
                  onChange={(e) => setEnrolForm({ ...enrolForm, studentGender: e.target.value as 'Male' | 'Female' })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Date of Birth</span>
                <input
                  type="date"
                  value={enrolForm.studentDob}
                  onChange={(e) => setEnrolForm({ ...enrolForm, studentDob: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Form *</span>
                <select
                  value={enrolForm.formLevel}
                  onChange={(e) => setEnrolForm({ ...enrolForm, formLevel: Number(e.target.value), classId: '' })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Form {lvl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Class *</span>
                <select
                  value={enrolForm.classId}
                  onChange={(e) => setEnrolForm({ ...enrolForm, classId: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {(classes.filter((c) => c.level === enrolForm.formLevel).length > 0
                    ? classes.filter((c) => c.level === enrolForm.formLevel)
                    : classes
                  ).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatUsd(c.termFeeUsd)})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowEnrollModal(false)} className="px-4 py-2 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={enrolSubmitting} className="px-5 py-2 bg-[#0F5132] text-white rounded-lg text-sm font-bold cursor-pointer">
                {enrolSubmitting ? 'Submitting...' : 'Submit Enrolment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
