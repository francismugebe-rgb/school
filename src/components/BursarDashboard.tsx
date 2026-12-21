import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  MessageSquare,
  Package,
  Printer,
  Receipt,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  fetchAllPaymentRequests,
  fetchAllPayments,
  fetchAllStudents,
  fetchAnnouncements,
  fetchClasses,
  fetchEnquiries,
  fetchInventoryItems,
  fetchMessagesForStaff,
  fetchTimetables,
  recordFeePayment,
  rejectPaymentRequest,
  verifyPaymentRequest,
} from '../lib/db';
import { exportFeesReportToExcel } from '../lib/excel';
import { buildWhatsAppReminderUrl, formatUsd } from '../lib/grading';
import { downloadFeeReceiptPdf, downloadFeeStatementPdf } from '../lib/pdf';
import {
  Announcement,
  DirectMessage,
  Enquiry,
  InventoryItem,
  Payment,
  PaymentMethod,
  PaymentRequest,
  SchoolClass,
  SchoolSettings,
  Student,
  Timetable,
  UserProfile,
} from '../types';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
import { EnrollmentPipelinePanel, getEnquiryStage } from './EnrollmentPipelinePanel';
import { InventoryPanel } from './InventoryPanel';
import { MessagingPanel } from './MessagingPanel';
import { TimetablePage } from './TimetablePage';

interface BursarDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onSignOut: () => void;
  onViewPublicSite: () => void;
  embedded?: boolean;
  embeddedSearch?: string;
  initialTab?: 'fees' | 'verifications' | 'receipts';
  onDataChanged?: () => void;
}

export function BursarDashboard({
  school,
  user,
  onSignOut,
  onViewPublicSite,
  embedded = false,
  embeddedSearch,
  initialTab = 'fees',
  onDataChanged,
}: BursarDashboardProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [globalSearch, setGlobalSearch] = useState('');
  const effectiveSearch = embedded ? (embeddedSearch ?? '') : globalSearch;
  const [loading, setLoading] = useState(true);

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);

  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'owing' | 'unpaid' | 'paid'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Payment Modal
  const [payStudent, setPayStudent] = useState<Student | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('EcoCash');
  const [payReference, setPayReference] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Rejection Modal
  const [rejectingReq, setRejectingReq] = useState<PaymentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const [latestReceipt, setLatestReceipt] = useState<{ payment: Payment; student: Student } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, c, p, prq, a, tt] = await Promise.all([
        fetchAllStudents(),
        fetchClasses(),
        fetchAllPayments(),
        fetchAllPaymentRequests().catch(() => [] as PaymentRequest[]),
        fetchAnnouncements(false),
        fetchTimetables(),
      ]);
      setStudents(s);
      setClasses(c);
      setPayments(p);
      setPaymentRequests(prq);
      setAnnouncements(a);
      setTimetables(tt);

      if (!embedded) {
        const [inv, msg, enq] = await Promise.all([
          fetchInventoryItems().catch(() => [] as InventoryItem[]),
          fetchMessagesForStaff().catch(() => [] as DirectMessage[]),
          fetchEnquiries().catch(() => [] as Enquiry[]),
        ]);
        setInventoryItems(inv);
        setMessages(msg);
        setEnquiries(enq);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const totalCollected = useMemo(() => students.reduce((a, s) => a + s.feePaid, 0), [students]);
  const totalBalance = useMemo(
    () => students.reduce((a, s) => a + Math.max(0, s.balance), 0),
    [students],
  );
  const owingStudents = useMemo(() => students.filter((s) => s.balance > 0), [students]);
  const pendingRequests = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending'),
    [paymentRequests],
  );
  const pendingBursarEnrolments = useMemo(
    () => enquiries.filter((e) => e.type === 'admission' && getEnquiryStage(e) === 'bursar'),
    [enquiries],
  );

  // Real financial period breakdown derived from immutable payments ledger
  const periodTotals = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const year = school.academicYear;
    let todayTotal = 0;
    let monthTotal = 0;
    let termTotal = 0;
    let yearTotal = 0;
    payments.forEach((p) => {
      if (p.date === today) todayTotal += p.amount;
      if (p.date?.startsWith(month)) monthTotal += p.amount;
      if (p.term === school.currentTerm && p.academicYear === year) termTotal += p.amount;
      if (p.academicYear === year || p.date?.startsWith(year)) yearTotal += p.amount;
    });
    return { todayTotal, monthTotal, termTotal, yearTotal };
  }, [payments, school.currentTerm, school.academicYear]);

  const filteredStudents = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (statusFilter === 'owing' && s.balance <= 0) return false;
      if (statusFilter === 'unpaid' && (s.feePaid > 0 || s.balance <= 0)) return false;
      if (statusFilter === 'paid' && s.balance > 0) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, statusFilter, effectiveSearch]);

  const filteredPayments = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (classFilter !== 'all' && p.classId !== classFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.admissionNumber.toLowerCase().includes(q) ||
        p.receiptNumber.toLowerCase().includes(q) ||
        p.method.toLowerCase().includes(q)
      );
    });
  }, [payments, classFilter, effectiveSearch]);

  const openPayModal = (s: Student) => {
    setPayStudent(s);
    setPayAmount(s.balance > 0 ? String(s.balance) : '');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod('EcoCash');
    setPayReference('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payStudent) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;

    setSavingPayment(true);
    try {
      const payment = await recordFeePayment({
        student: payStudent,
        amount: amt,
        date: payDate,
        method: payMethod,
        reference: payReference,
        term: school.currentTerm,
        academicYear: school.academicYear,
        recordedByUid: user.uid,
        recordedByName: user.fullName,
        existingCount: payments.length,
        actorEmail: user.email,
      });

      const discount = Math.max(0, Number(payStudent.discount) || 0);
      const updatedStudent: Student = {
        ...payStudent,
        feePaid: payStudent.feePaid + amt,
        balance: Math.round((payStudent.feeCharged - discount - (payStudent.feePaid + amt)) * 100) / 100,
      };
      setLatestReceipt({ payment, student: updatedStudent });
      setPayStudent(null);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showToast((err as Error).message || 'Could not record payment.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleVerifyRequest = async (req: PaymentRequest) => {
    const stu = students.find((s) => s.id === req.studentId);
    if (!stu) {
      showToast(`Student record not found for ${req.admissionNumber}.`);
      return;
    }
    setVerifyingId(req.id);
    try {
      const payment = await verifyPaymentRequest({
        request: req,
        student: stu,
        existingPayments: payments,
        verifier: { uid: user.uid, fullName: user.fullName, email: user.email },
      });
      const discount = Math.max(0, Number(stu.discount) || 0);
      setLatestReceipt({
        payment,
        student: {
          ...stu,
          feePaid: stu.feePaid + req.amount,
          balance: Math.round((stu.feeCharged - discount - (stu.feePaid + req.amount)) * 100) / 100,
        },
      });
      await loadAll();
      onDataChanged?.();
      showToast(`Verified ${req.method} payment for ${req.studentName}. Receipt ${payment.receiptNumber} issued.`);
    } catch (err) {
      showToast((err as Error).message || 'Verification failed.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleRejectRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingReq) return;
    try {
      await rejectPaymentRequest(rejectingReq.id, rejectReason, {
        uid: user.uid,
        fullName: user.fullName,
        email: user.email,
      });
      setRejectingReq(null);
      setRejectReason('');
      await loadAll();
      onDataChanged?.();
      showToast(`Rejected payment submission for ${rejectingReq.studentName}.`);
    } catch (err) {
      showToast((err as Error).message || 'Could not reject submission.');
    }
  };

  const tabs: NavTab[] = [
    { id: 'fees', label: 'Fees & Balances', shortLabel: 'Fees', icon: <DollarSign className="w-5 h-5" /> },
    {
      id: 'verifications',
      label: 'Verify Payments',
      shortLabel: 'Verify',
      badge: pendingRequests.length,
      icon: <Clock className="w-5 h-5" />,
    },
    {
      id: 'enrolments',
      label: 'Enrolments & Fees',
      shortLabel: 'Enrol',
      badge: pendingBursarEnrolments.length,
      icon: <UserCheck className="w-5 h-5" />,
    },
    { id: 'receipts', label: 'Receipts History', shortLabel: 'Receipts', icon: <Receipt className="w-5 h-5" /> },
    { id: 'inventory', label: 'Inventory', icon: <Package className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
  ];

  const innerContent = (
    <>
      {embedded && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('fees')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'fees'
                  ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                  : 'text-[#4F635B] dark:text-[#9EB8AA]'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              Fees &amp; Balances
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('verifications')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'verifications'
                  ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                  : 'text-[#4F635B] dark:text-[#9EB8AA]'
              }`}
            >
              <Clock className="w-4 h-4" />
              Verify ({pendingRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('receipts')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'receipts'
                  ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                  : 'text-[#4F635B] dark:text-[#9EB8AA]'
              }`}
            >
              <Receipt className="w-4 h-4" />
              Receipts ({payments.length})
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] dark:bg-[#173628] border border-[#BBD6C6] dark:border-[#2C5A44] text-[#0B3D2E] dark:text-[#E7F2EC] text-sm font-semibold">
          {toast}
        </div>
      )}

      {latestReceipt && (
        <div className="mb-6 bg-[#E5F1EA] dark:bg-[#173628] border border-[#0F5132]/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-[#0F5132] dark:text-[#86EFAC] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0B3D2E] dark:text-white">
                Payment Saved · Receipt {latestReceipt.payment.receiptNumber}
              </p>
              <p className="text-sm text-[#3B4E46] dark:text-[#C4D8CD]">
                {latestReceipt.student.fullName} paid {formatUsd(latestReceipt.payment.amount)} via {latestReceipt.payment.method}. Remaining balance: {formatUsd(Math.max(0, latestReceipt.payment.balanceAfter))}.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadFeeReceiptPdf(school, latestReceipt.payment, latestReceipt.student, 'print')
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#0F5132] text-[#0F5132] text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFeeReceiptPdf(school, latestReceipt.payment, latestReceipt.student, 'download')
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] animate-pulse" />
      ) : (
        <>
          {activeTab === 'fees' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                    Bursar Fees Desk
                  </h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                    Record USD payments, print receipts, statements, and send WhatsApp fee reminders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportFeesReportToExcel(students, payments, school.schoolName)}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Export Excel
                </button>
              </div>

              {/* Financial Overview & Period Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Collected (Ledger)</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0F5132] dark:text-[#86EFAC] tabular-nums mt-1.5">
                    {formatUsd(totalCollected)}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Total Balance Owing</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#996B0C] dark:text-[#EBD8A2] tabular-nums mt-1.5">
                    {formatUsd(totalBalance)}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">Students With Balance</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white tabular-nums mt-1.5">
                    {owingStudents.length}
                  </p>
                </div>
              </div>

              {/* Real Period Breakdown */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#F2F7F4] dark:bg-[#10231B] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F635B] dark:text-[#9EB8AA]">Today</p>
                  <p className="text-lg font-bold tabular-nums text-[#0B3D2E] dark:text-white mt-1">
                    {formatUsd(periodTotals.todayTotal)}
                  </p>
                </div>
                <div className="bg-[#F2F7F4] dark:bg-[#10231B] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F635B] dark:text-[#9EB8AA]">This Month</p>
                  <p className="text-lg font-bold tabular-nums text-[#0B3D2E] dark:text-white mt-1">
                    {formatUsd(periodTotals.monthTotal)}
                  </p>
                </div>
                <div className="bg-[#F2F7F4] dark:bg-[#10231B] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F635B] dark:text-[#9EB8AA]">{school.currentTerm}</p>
                  <p className="text-lg font-bold tabular-nums text-[#0B3D2E] dark:text-white mt-1">
                    {formatUsd(periodTotals.termTotal)}
                  </p>
                </div>
                <div className="bg-[#F2F7F4] dark:bg-[#10231B] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F635B] dark:text-[#9EB8AA]">Year {school.academicYear}</p>
                  <p className="text-lg font-bold tabular-nums text-[#0B3D2E] dark:text-white mt-1">
                    {formatUsd(periodTotals.yearTotal)}
                  </p>
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg">
                  {(
                    [
                      ['all', 'All'],
                      ['owing', 'With Balance'],
                      ['unpaid', 'Not Paid'],
                      ['paid', 'Paid'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStatusFilter(id)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === id
                          ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                          : 'text-[#4F635B] dark:text-[#9EB8AA]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm font-medium"
                >
                  <option value="all">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Student Fees Table */}
              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Class</th>
                      <th className="py-3.5 px-4 text-right">Charged</th>
                      <th className="py-3.5 px-4 text-right">Discount</th>
                      <th className="py-3.5 px-4 text-right">Paid</th>
                      <th className="py-3.5 px-4 text-right">Balance</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {filteredStudents.map((s) => {
                      const stuPayments = payments.filter((p) => p.studentId === s.id);
                      const waUrl = buildWhatsAppReminderUrl(
                        s.parentPhone,
                        s.fullName,
                        s.balance,
                        school.schoolName,
                      );
                      return (
                        <tr key={s.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#183328]">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[#0B3D2E] dark:text-white">{s.fullName}</p>
                            <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                              {s.admissionNumber} · {s.parentName}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">{s.className}</td>
                          <td className="py-3.5 px-4 text-right tabular-nums">{formatUsd(s.feeCharged)}</td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#7C5607] dark:text-[#EBD8A2]">
                            {s.discount && s.discount > 0 ? formatUsd(s.discount) : '-'}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#0F5132] dark:text-[#86EFAC] font-medium">
                            {formatUsd(s.feePaid)}
                          </td>
                          <td
                            className={`py-3.5 px-4 text-right tabular-nums font-bold ${
                              s.balance > 0 ? 'text-[#996B0C] dark:text-[#EBD8A2]' : 'text-[#0F5132] dark:text-[#86EFAC]'
                            }`}
                          >
                            {formatUsd(Math.max(0, s.balance))}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openPayModal(s)}
                                className="px-3 py-2 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                              >
                                Add Payment
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadFeeStatementPdf(school, s, stuPayments)}
                                title="Download Parent Fee Statement PDF"
                                className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white hover:bg-[#F2F7F4] dark:hover:bg-[#1D3B2F] text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Statement
                              </button>
                              {s.balance > 0 && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Send WhatsApp fee reminder"
                                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#0B5D2B] dark:text-[#86EFAC] text-xs font-semibold rounded-lg whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredStudents.length === 0 && (
                  <div className="p-10 text-center text-[#4F635B] dark:text-[#9EB8AA]">No students found.</div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'verifications' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                  Online &amp; Mobile Payment Verifications
                </h1>
                <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                  Review parent EcoCash, InnBucks, OneMoney, Bank, and Paynow submissions before issuing official receipts.
                </p>
              </div>

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Method &amp; Reference</th>
                      <th className="py-3.5 px-4 text-right">Amount</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {paymentRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#183328]">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0B3D2E] dark:text-white">{req.studentName}</p>
                          <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                            {req.admissionNumber} · {req.className}
                          </p>
                          <p className="text-xs text-[#5A6E65] dark:text-[#9EB8AA]">
                            Submitted by {req.submittedByName}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0B3D2E] dark:text-white">{req.method}</p>
                          <p className="text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                            Ref: {req.reference}
                          </p>
                          {req.payerPhone && (
                            <p className="text-xs text-[#5A6E65] dark:text-[#9EB8AA]">{req.payerPhone}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold tabular-nums text-[#0F5132] dark:text-[#86EFAC]">
                          {formatUsd(req.amount)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-xs font-bold uppercase px-2 py-1 rounded ${
                              req.status === 'verified'
                                ? 'bg-[#E5F1EA] text-[#0F5132]'
                                : req.status === 'rejected'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-[#FCF8EE] text-[#996B0C]'
                            }`}
                          >
                            {req.status}
                          </span>
                          {req.notes && (
                            <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] mt-1">{req.notes}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {req.status === 'pending' ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={verifyingId === req.id}
                                onClick={() => handleVerifyRequest(req)}
                                className="inline-flex items-center gap-1 px-3 py-2 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {verifyingId === req.id ? 'Verifying...' : 'Verify & Receipt'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingReq(req);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2 border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#5A6E65] dark:text-[#9EB8AA]">
                              {req.verifiedByName || 'Processed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {paymentRequests.length === 0 && (
                  <div className="p-10 text-center text-[#4F635B] dark:text-[#9EB8AA] text-sm">
                    No online or mobile money payment submissions yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'receipts' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                    Payment Receipts
                  </h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                    Print or download any official PDF fee receipt.
                  </p>
                </div>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm font-medium"
                >
                  <option value="all">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Receipt No.</th>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Method</th>
                      <th className="py-3.5 px-4 text-right">Amount</th>
                      <th className="py-3.5 px-4 text-right">Balance After</th>
                      <th className="py-3.5 px-4 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {filteredPayments.map((p) => {
                      const stu = students.find((s) => s.id === p.studentId) || null;
                      return (
                        <tr key={p.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#183328]">
                          <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B3D2E] dark:text-white">
                            {p.receiptNumber}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">{p.date}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[#0B3D2E] dark:text-white">{p.studentName}</p>
                            <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                              {p.admissionNumber} · {p.className}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span>{p.method}</span>
                            {p.reference && (
                              <span className="block text-xs font-mono text-[#4F635B] dark:text-[#9EB8AA]">
                                {p.reference}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#0F5132] dark:text-[#86EFAC]">
                            {formatUsd(p.amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums">
                            {formatUsd(Math.max(0, p.balanceAfter))}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => downloadFeeReceiptPdf(school, p, stu, 'print')}
                                className="p-2 text-[#0B3D2E] dark:text-white hover:bg-[#E5F1EA] dark:hover:bg-[#1D3B2F] rounded-lg cursor-pointer"
                                title="Print Receipt"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadFeeReceiptPdf(school, p, stu, 'download')}
                                className="p-2 text-[#0F5132] dark:text-[#86EFAC] hover:bg-[#E5F1EA] dark:hover:bg-[#1D3B2F] rounded-lg cursor-pointer"
                                title="Download Receipt PDF"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'enrolments' && !embedded && (
            <EnrollmentPipelinePanel
              school={school}
              user={user}
              classes={classes}
              enquiries={enquiries}
              existingStudentsCount={students.length}
              existingPaymentsCount={payments.length}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'inventory' && !embedded && (
            <InventoryPanel
              items={inventoryItems}
              canManage
              globalSearch={effectiveSearch}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'messages' && !embedded && (
            <MessagingPanel
              user={user}
              messages={messages}
              students={students}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsPage
              user={user}
              classes={classes}
              announcements={announcements}
              globalSearch={globalSearch}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetablePage
              user={user}
              classes={classes}
              timetables={timetables}
              onRefresh={loadAll}
            />
          )}
        </>
      )}

      {/* Record Payment Modal */}
      {payStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white dark:bg-[#132920] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E] dark:text-white">Record Fee Payment</h2>
              <button type="button" onClick={() => setPayStudent(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F2F7F4] dark:bg-[#0D1E17] rounded-lg p-3.5 text-sm">
              <p className="font-bold text-[#0B3D2E] dark:text-white">{payStudent.fullName}</p>
              <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                {payStudent.admissionNumber} · {payStudent.className}
              </p>
              <p className="mt-1.5 font-semibold text-[#996B0C] dark:text-[#EBD8A2] tabular-nums">
                Current Balance: {formatUsd(Math.max(0, payStudent.balance))}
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
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-12 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-base font-semibold tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Date *</span>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full h-12 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Payment Method *</span>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full h-12 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-base"
              >
                <option value="EcoCash">EcoCash</option>
                <option value="Innbucks">InnBucks</option>
                <option value="OneMoney">OneMoney</option>
                <option value="Cash">Cash</option>
                <option value="Bank">Bank Transfer</option>
                <option value="Paynow">Paynow</option>
                <option value="Card">Card</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Reference / Transaction Code</span>
              <input
                type="text"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="Enter transaction reference"
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm font-mono"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayStudent(null)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPayment}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {savingPayment ? 'Saving...' : 'Save Payment & Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Request Modal */}
      {rejectingReq && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectRequest}
            className="bg-white dark:bg-[#132920] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E] dark:text-white">
                Reject Payment Submission
              </h2>
              <button type="button" onClick={() => setRejectingReq(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA]">
              {rejectingReq.studentName} · {rejectingReq.method} · {formatUsd(rejectingReq.amount)} (Ref: {rejectingReq.reference})
            </p>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Reason (visible to parent) *</span>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Reference not found on EcoCash statement"
                className="w-full p-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                className="px-4 py-2 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-bold cursor-pointer"
              >
                Confirm Rejection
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
