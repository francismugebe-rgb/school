import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  Crown,
  DatabaseBackup,
  DollarSign,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  IdCard,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  createUserProfile,
  deleteClass,
  deleteStudent,
  deleteTeacher,
  exportSchoolBackupSnapshot,
  fetchAllPayments,
  fetchAllResults,
  fetchAllStudents,
  fetchAllUsers,
  fetchAnnouncements,
  fetchAssignments,
  fetchAuditLogs,
  fetchClasses,
  fetchEnquiries,
  fetchEvents,
  fetchExams,
  fetchInventoryItems,
  fetchLibraryBooks,
  fetchMessagesForStaff,
  fetchTeachers,
  fetchTimetables,
  promoteStudentsBatch,
  saveClass,
  saveSchoolSettings,
  saveStudent,
  saveTeacher,
  syncClassFeeToStudents,
  updateEnquiryStatus,
} from '../lib/db';
import { BOOTSTRAPPED_ADMIN_EMAIL, ROLE_LABELS } from '../lib/defaults';
import {
  downloadStudentImportTemplate,
  exportFeesReportToExcel,
  exportStudentsToExcel,
  parseStudentsFromExcel,
} from '../lib/excel';
import { createAuthUserAsAdmin } from '../lib/firebase';
import { formatUsd } from '../lib/grading';
import {
  downloadAdmissionLetterPdf,
  downloadCertificatePdf,
  downloadStudentIdCardPdf,
} from '../lib/pdf';
import {
  Announcement,
  Assignment,
  AuditLog,
  DirectMessage,
  Enquiry,
  EnquiryStatus,
  ExamSchedule,
  FeeBreakdown,
  GradingScaleType,
  InventoryItem,
  LibraryBook,
  Payment,
  PaymentMethod,
  SchoolClass,
  SchoolEvent,
  SchoolSettings,
  Student,
  StudentStatus,
  SubjectResult,
  Teacher,
  TermName,
  Timetable,
  UserProfile,
  UserRole,
} from '../types';
import { AcademicsExtraPanel } from './AcademicsExtraPanel';
import { AdminUsersPanel } from './AdminUsersPanel';
import { AnnouncementsPage } from './AnnouncementsPage';
import { AuditLogPanel } from './AuditLogPanel';
import { BursarDashboard } from './BursarDashboard';
import { DashboardShell, NavTab } from './DashboardShell';
import { EventsPanel } from './EventsPanel';
import { InventoryPanel } from './InventoryPanel';
import { LibraryPanel } from './LibraryPanel';
import { MessagingPanel } from './MessagingPanel';
import { TeacherDashboard } from './TeacherDashboard';
import { TimetablePage } from './TimetablePage';

interface AdminDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onSchoolUpdated: (s: SchoolSettings) => void;
  onSignOut: () => void;
  onViewPublicSite: () => void;
}

export function AdminDashboard({
  school,
  user,
  onSchoolUpdated,
  onSignOut,
  onViewPublicSite,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [portalUsers, setPortalUsers] = useState<UserProfile[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [results, setResults] = useState<SubjectResult[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<ExamSchedule[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [studentPage, setStudentPage] = useState(1);
  const [enquiryFilter, setEnquiryFilter] = useState<'all' | EnquiryStatus>('all');
  const [academicsInitialTab, setAcademicsInitialTab] = useState<'attendance' | 'marks' | 'reports' | 'students'>('attendance');
  const [feesInitialTab, setFeesInitialTab] = useState<'fees' | 'verifications' | 'receipts'>('fees');
  const [notice, setNotice] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const isSuperAdmin =
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const isAdminRole = user.role === 'admin';
  const isHeadmasterOrAdmin = user.role === 'admin' || user.role === 'headmaster';

  // Promotion Modal
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteFromId, setPromoteFromId] = useState('');
  const [promoteToId, setPromoteToId] = useState('');
  const [promoteResetFees, setPromoteResetFees] = useState(true);

  // Enquiry Edit State
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [enqDraft, setEnqDraft] = useState<{ status: EnquiryStatus; examScore: string; adminNotes: string }>({
    status: 'reviewing',
    examScore: '',
    adminNotes: '',
  });
  const [enrollingEnquiryId, setEnrollingEnquiryId] = useState<string | null>(null);

  // Student Modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stuForm, setStuForm] = useState({
    admissionNumber: '',
    fullName: '',
    classId: '',
    gender: 'Male' as 'Male' | 'Female',
    dob: '2011-01-15',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    status: 'active' as StudentStatus,
    boardingType: 'Day' as 'Day' | 'Boarding',
    house: '',
    discount: 0,
    medicalNotes: '',
    emergencyContact: '',
    disciplineNotes: '',
    createLogin: false,
    loginEmail: '',
    loginPassword: '',
  });

  // Teacher Modal
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [tchForm, setTchForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    assignedClassId: '',
    qualification: '',
    createLogin: true,
    loginPassword: '',
  });

  // Class Modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [clsForm, setClsForm] = useState({
    name: '',
    level: 1,
    stream: 'A',
    termFeeUsd: 350,
    feeBreakdown: { tuition: 350, levy: 0, transport: 0, boarding: 0, uniform: 0, other: 0 } as FeeBreakdown,
    useBreakdown: false,
    subjectsText: 'Mathematics, English Language, Combined Science, Shona, Heritage Studies',
    syncToStudents: true,
  });

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<SchoolSettings>(school);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, t, u, c, p, r, a, tt, enq, asg, exm, evt, lib, inv, msg, aud] = await Promise.all([
        fetchAllStudents().catch(() => [] as Student[]),
        fetchTeachers().catch(() => [] as Teacher[]),
        isHeadmasterOrAdmin ? fetchAllUsers().catch(() => [] as UserProfile[]) : Promise.resolve([] as UserProfile[]),
        fetchClasses().catch(() => [] as SchoolClass[]),
        isHeadmasterOrAdmin ? fetchAllPayments().catch(() => [] as Payment[]) : Promise.resolve([] as Payment[]),
        isHeadmasterOrAdmin ? fetchAllResults().catch(() => [] as SubjectResult[]) : Promise.resolve([] as SubjectResult[]),
        fetchAnnouncements('staff').catch(() => [] as Announcement[]),
        fetchTimetables().catch(() => [] as Timetable[]),
        fetchEnquiries().catch(() => [] as Enquiry[]),
        fetchAssignments().catch(() => [] as Assignment[]),
        fetchExams().catch(() => [] as ExamSchedule[]),
        fetchEvents().catch(() => [] as SchoolEvent[]),
        fetchLibraryBooks().catch(() => [] as LibraryBook[]),
        fetchInventoryItems().catch(() => [] as InventoryItem[]),
        fetchMessagesForStaff().catch(() => [] as DirectMessage[]),
        isHeadmasterOrAdmin ? fetchAuditLogs().catch(() => [] as AuditLog[]) : Promise.resolve([] as AuditLog[]),
      ]);
      setStudents(s);
      setTeachers(t);
      setPortalUsers(u);
      setClasses(c);
      setPayments(p);
      setResults(r);
      setAnnouncements(a);
      setTimetables(tt);
      setEnquiries(enq);
      setAssignments(asg);
      setExams(exm);
      setEvents(evt);
      setLibraryBooks(lib);
      setInventoryItems(inv);
      setMessages(msg);
      setAuditLogs(aud);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setSettingsDraft(school);
  }, [school]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  // KPI Metrics
  const totalCharged = useMemo(
    () => students.reduce((sum, s) => sum + s.feeCharged, 0),
    [students],
  );
  const totalCollected = useMemo(
    () => students.reduce((sum, s) => sum + s.feePaid, 0),
    [students],
  );
  const totalOutstanding = useMemo(
    () => students.reduce((sum, s) => sum + Math.max(0, s.balance), 0),
    [students],
  );
  const collectionRate = totalCharged > 0 ? Math.min(100, Math.round((totalCollected / totalCharged) * 100)) : 0;
  const unpaidCount = useMemo(
    () => students.filter((s) => s.feePaid === 0 && s.balance > 0).length,
    [students],
  );
  const owingCount = useMemo(
    () => students.filter((s) => s.balance > 0).length,
    [students],
  );
  const newEnquiriesCount = useMemo(
    () => enquiries.filter((e) => e.status === 'new').length,
    [enquiries],
  );
  const paymentMethodTotals = useMemo(() => {
    const methods: PaymentMethod[] = ['EcoCash', 'Innbucks', 'OneMoney', 'Cash', 'Bank', 'Paynow', 'Card'];
    return methods.map((method) => {
      const list = payments.filter((p) => p.method === method);
      const total = list.reduce((acc, p) => acc + p.amount, 0);
      return { method, count: list.length, total };
    });
  }, [payments]);
  const totalReceiptsAmount = useMemo(
    () => payments.reduce((acc, p) => acc + p.amount, 0),
    [payments],
  );
  const roleBreakdown = useMemo(() => {
    const counts: Record<UserRole, number> = {
      admin: 0,
      headmaster: 0,
      bursar: 0,
      accountant: 0,
      secretary: 0,
      teacher: 0,
      librarian: 0,
      student: 0,
      parent: 0,
    };
    portalUsers.forEach((u) => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [portalUsers]);
  const filteredEnquiries = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (enquiryFilter !== 'all' && e.status !== enquiryFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q) ||
        (e.studentName || '').toLowerCase().includes(q) ||
        (e.classApplied || '').toLowerCase().includes(q) ||
        e.message.toLowerCase().includes(q)
      );
    });
  }, [enquiries, enquiryFilter, globalSearch]);

  // Charts Data
  const feesByClassData = useMemo(() => {
    return classes.map((cls) => {
      const list = students.filter((s) => s.classId === cls.id);
      return {
        name: cls.name,
        Collected: list.reduce((a, s) => a + s.feePaid, 0),
        Outstanding: list.reduce((a, s) => a + Math.max(0, s.balance), 0),
      };
    });
  }, [classes, students]);

  const performanceByClassData = useMemo(() => {
    return classes.map((cls) => {
      const list = results.filter((r) => r.classId === cls.id);
      const avg =
        list.length > 0 ? Math.round(list.reduce((a, r) => a + r.total, 0) / list.length) : 0;
      return {
        name: cls.name,
        Average: avg,
      };
    });
  }, [classes, results]);

  const filteredStudents = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (statusFilter !== 'all' && (s.status || 'active') !== statusFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, statusFilter, globalSearch]);

  const PAGE_SIZE = 15;
  const totalStudentPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const pagedStudents = filteredStudents.slice(
    (studentPage - 1) * PAGE_SIZE,
    studentPage * PAGE_SIZE,
  );

  // Student CRUD Handlers
  const openAddStudent = () => {
    if (classes.length === 0) {
      setActiveTab('classes');
      showToast('Please add at least one class (Form 1–6) before adding students.');
      return;
    }
    setEditingStudent(null);
    const nextNum = students.length + 1;
    setStuForm({
      admissionNumber: `ADM-${school.academicYear}-${String(nextNum).padStart(3, '0')}`,
      fullName: '',
      classId: classes[0]?.id || '',
      gender: 'Male',
      dob: '2011-05-10',
      parentName: '',
      parentPhone: '+263 77',
      parentEmail: '',
      status: 'active',
      boardingType: 'Day',
      house: '',
      discount: 0,
      medicalNotes: '',
      emergencyContact: '',
      disciplineNotes: '',
      createLogin: false,
      loginEmail: '',
      loginPassword: '',
    });
    setEnrollingEnquiryId(null);
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setStuForm({
      admissionNumber: s.admissionNumber,
      fullName: s.fullName,
      classId: s.classId,
      gender: s.gender,
      dob: s.dob,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      parentEmail: s.parentEmail,
      status: s.status || 'active',
      boardingType: s.boardingType || 'Day',
      house: s.house || '',
      discount: s.discount || 0,
      medicalNotes: s.medicalNotes || '',
      emergencyContact: s.emergencyContact || '',
      disciplineNotes: s.disciplineNotes || '',
      createLogin: false,
      loginEmail: '',
      loginPassword: '',
    });
    setEnrollingEnquiryId(null);
    setStudentModalOpen(true);
  };

  const submitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === stuForm.classId);
    if (!cls) return;
    await saveStudent(
      {
        id: editingStudent?.id,
        admissionNumber: stuForm.admissionNumber,
        fullName: stuForm.fullName,
        classId: cls.id,
        className: cls.name,
        gender: stuForm.gender,
        dob: stuForm.dob,
        parentName: stuForm.parentName,
        parentPhone: stuForm.parentPhone,
        parentEmail: stuForm.parentEmail,
        feeCharged: editingStudent ? editingStudent.feeCharged : cls.termFeeUsd,
        feePaid: editingStudent ? editingStudent.feePaid : 0,
        discount: Number(stuForm.discount) || 0,
        status: stuForm.status,
        boardingType: stuForm.boardingType,
        house: stuForm.house,
        medicalNotes: stuForm.medicalNotes,
        emergencyContact: stuForm.emergencyContact,
        disciplineNotes: stuForm.disciplineNotes,
      },
      !editingStudent,
    );

    if (enrollingEnquiryId) {
      await updateEnquiryStatus(enrollingEnquiryId, 'enrolled');
      setEnrollingEnquiryId(null);
    }

    let loginNote = '';
    if (!editingStudent && stuForm.createLogin && stuForm.loginEmail.trim() && stuForm.loginPassword.length >= 6) {
      try {
        const uid = await createAuthUserAsAdmin(stuForm.loginEmail, stuForm.loginPassword);
        await createUserProfile({
          uid,
          fullName: stuForm.fullName,
          email: stuForm.loginEmail,
          phone: stuForm.parentPhone,
          role: 'student',
          admissionNumber: stuForm.admissionNumber.toUpperCase(),
          childAdmissionNumbers: [],
        });
        loginNote = ` Student portal login created (${stuForm.loginEmail}).`;
      } catch (err) {
        loginNote = ` Student saved, but login creation failed: ${(err as Error).message}`;
      }
    }

    setStudentModalOpen(false);
    await loadAll();
    showToast((editingStudent ? 'Student updated.' : 'Student added successfully.') + loginNote);
  };

  const handleBulkImport = async (file: File) => {
    try {
      const rows = await parseStudentsFromExcel(file);
      if (rows.length === 0) {
        showToast('No student rows found in that file.');
        return;
      }
      let imported = 0;
      for (const row of rows) {
        const matchedClass =
          classes.find((c) => c.name.toLowerCase() === row.className.toLowerCase()) || classes[0];
        if (!matchedClass) continue;
        await saveStudent(
          {
            admissionNumber: row.admissionNumber,
            fullName: row.fullName,
            classId: matchedClass.id,
            className: matchedClass.name,
            gender: row.gender,
            dob: row.dob,
            parentName: row.parentName,
            parentPhone: row.parentPhone,
            parentEmail: row.parentEmail,
            feeCharged: matchedClass.termFeeUsd,
            feePaid: 0,
            discount: row.discount,
            boardingType: row.boardingType,
            house: row.house,
            medicalNotes: row.medicalNotes,
          },
          true,
        );
        imported += 1;
      }
      await loadAll();
      showToast(`Imported ${imported} students from ${file.name}.`);
    } catch (err) {
      showToast(`Import failed: ${(err as Error).message}`);
    }
  };

  const handlePromoteBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass = classes.find((c) => c.id === promoteToId);
    if (!targetClass || !promoteFromId || promoteFromId === promoteToId) {
      showToast('Select two different classes.');
      return;
    }
    const ids = students
      .filter((s) => s.classId === promoteFromId && (s.status || 'active') === 'active')
      .map((s) => s.id);
    if (ids.length === 0) {
      showToast('No active students in the source class.');
      return;
    }
    await promoteStudentsBatch({
      studentIds: ids,
      students,
      targetClass,
      resetFeesForNewYear: promoteResetFees,
      actor: { uid: user.uid, fullName: user.fullName, email: user.email },
    });
    setPromoteOpen(false);
    await loadAll();
    showToast(`Promoted ${ids.length} students to ${targetClass.name}.`);
  };

  const handleDeleteStudent = async (s: Student) => {
    await deleteStudent(s.id);
    await loadAll();
    showToast(`Deleted ${s.fullName}.`);
  };

  // Teacher CRUD Handlers
  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTchForm({
      fullName: '',
      email: '',
      phone: '+263 77',
      subject: '',
      assignedClassId: classes[0]?.id || '',
      qualification: '',
      createLogin: true,
      loginPassword: '',
    });
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: Teacher) => {
    setEditingTeacher(t);
    setTchForm({
      fullName: t.fullName,
      email: t.email,
      phone: t.phone,
      subject: t.subject,
      assignedClassId: t.assignedClassId,
      qualification: t.qualification || '',
      createLogin: false,
      loginPassword: '',
    });
    setTeacherModalOpen(true);
  };

  const submitTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classes.find((c) => c.id === tchForm.assignedClassId);
    await saveTeacher(
      {
        id: editingTeacher?.id || '',
        fullName: tchForm.fullName,
        email: tchForm.email,
        phone: tchForm.phone,
        subject: tchForm.subject,
        assignedClassId: cls?.id || '',
        assignedClassName: cls?.name || 'Unassigned',
        qualification: tchForm.qualification,
      },
      !editingTeacher,
    );

    let loginNote = '';
    if (!editingTeacher && tchForm.createLogin && tchForm.loginPassword.length >= 6) {
      try {
        const uid = await createAuthUserAsAdmin(tchForm.email, tchForm.loginPassword);
        await createUserProfile({
          uid,
          fullName: tchForm.fullName,
          email: tchForm.email,
          phone: tchForm.phone,
          role: 'teacher',
          childAdmissionNumbers: [],
          assignedClassId: cls?.id,
          assignedClassName: cls?.name,
          subject: tchForm.subject,
        });
        loginNote = ` Teacher portal login created (${tchForm.email}).`;
      } catch (err) {
        loginNote = ` Teacher saved, but login creation failed: ${(err as Error).message}`;
      }
    }

    setTeacherModalOpen(false);
    await loadAll();
    showToast((editingTeacher ? 'Teacher updated.' : 'Teacher added.') + loginNote);
  };

  // Class CRUD Handlers
  const openAddClass = () => {
    setEditingClass(null);
    setClsForm({
      name: '',
      level: 1,
      stream: 'B',
      termFeeUsd: 350,
      feeBreakdown: { tuition: 350, levy: 0, transport: 0, boarding: 0, uniform: 0, other: 0 },
      useBreakdown: false,
      subjectsText: 'Mathematics, English Language, Combined Science, Shona, Heritage Studies',
      syncToStudents: true,
    });
    setClassModalOpen(true);
  };

  const openEditClass = (c: SchoolClass) => {
    setEditingClass(c);
    setClsForm({
      name: c.name,
      level: c.level,
      stream: c.stream || 'A',
      termFeeUsd: c.termFeeUsd,
      feeBreakdown: c.feeBreakdown || {
        tuition: c.termFeeUsd,
        levy: 0,
        transport: 0,
        boarding: 0,
        uniform: 0,
        other: 0,
      },
      useBreakdown: Boolean(c.feeBreakdown),
      subjectsText: c.subjects.join(', '),
      syncToStudents: true,
    });
    setClassModalOpen(true);
  };

  const submitClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const subjects = clsForm.subjectsText
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const id = editingClass?.id || `form_${clsForm.level}${clsForm.stream.toLowerCase()}`;
    const computedFee = clsForm.useBreakdown
      ? clsForm.feeBreakdown.tuition +
        clsForm.feeBreakdown.levy +
        clsForm.feeBreakdown.transport +
        clsForm.feeBreakdown.boarding +
        clsForm.feeBreakdown.uniform +
        clsForm.feeBreakdown.other
      : Number(clsForm.termFeeUsd) || 0;
    await saveClass({
      id,
      name: clsForm.name.trim() || `Form ${clsForm.level}${clsForm.stream.toUpperCase()}`,
      level: clsForm.level,
      stream: clsForm.stream,
      termFeeUsd: computedFee,
      feeBreakdown: clsForm.useBreakdown ? clsForm.feeBreakdown : undefined,
      classTeacherId: editingClass?.classTeacherId || '',
      classTeacherName: editingClass?.classTeacherName || '',
      subjects,
    });
    if (clsForm.syncToStudents && editingClass) {
      await syncClassFeeToStudents(id, computedFee, students);
    }
    setClassModalOpen(false);
    await loadAll();
    showToast(editingClass ? 'Class fees & subjects updated.' : 'Class created.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveSchoolSettings(settingsDraft);
      onSchoolUpdated(settingsDraft);
      showToast('School settings saved and updated across all pages.');
    } finally {
      setSavingSettings(false);
    }
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', section: 'Command Center', icon: <LayoutDashboard className="w-5 h-5" /> },
    ...(isHeadmasterOrAdmin
      ? [{ id: 'users', label: 'Users & Accounts', shortLabel: 'Users', section: 'People & Access', icon: <UserCheck className="w-5 h-5" /> }]
      : []),
    { id: 'students', label: 'Students', section: 'People & Access', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'classes', label: 'Teachers & Classes', shortLabel: 'Classes', section: 'People & Access', icon: <BookOpen className="w-5 h-5" /> },
    ...(isHeadmasterOrAdmin
      ? [
          { id: 'fees', label: 'Fees & Payments', shortLabel: 'Fees', section: 'Bursar & Finance', icon: <DollarSign className="w-5 h-5" /> },
          { id: 'academics', label: 'Attendance & Marks', shortLabel: 'Marks', section: 'Academics', icon: <CheckSquare className="w-5 h-5" /> },
        ]
      : []),
    { id: 'homework', label: 'Homework & Exams', shortLabel: 'Exams', section: 'Academics', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', section: 'Academics', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'enquiries', label: 'Admissions & Inbox', shortLabel: 'Inbox', section: 'Operations', badge: newEnquiriesCount, icon: <Inbox className="w-5 h-5" /> },
    { id: 'library', label: 'Library', section: 'Operations', icon: <BookMarked className="w-5 h-5" /> },
    { id: 'inventory', label: 'Inventory', section: 'Operations', icon: <Package className="w-5 h-5" /> },
    { id: 'events', label: 'School Events', shortLabel: 'Events', section: 'Operations', icon: <Calendar className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', section: 'Operations', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports & Excel', shortLabel: 'Reports', section: 'Operations', icon: <FileSpreadsheet className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', section: 'Operations', icon: <Bell className="w-5 h-5" /> },
    ...(isHeadmasterOrAdmin
      ? [
          { id: 'audit', label: 'Audit Trail', shortLabel: 'Audit', section: 'Administration', icon: <ShieldCheck className="w-5 h-5" /> },
        ]
      : []),
    ...(isAdminRole
      ? [
          { id: 'settings', label: 'School Settings', shortLabel: 'Settings', section: 'Administration', icon: <Settings className="w-5 h-5" /> },
        ]
      : []),
  ];

  const openEnrollFromEnquiry = (enq: Enquiry) => {
    if (classes.length === 0) {
      setActiveTab('classes');
      showToast('Please create a class first before enrolling an applicant.');
      return;
    }
    const matchedClass =
      classes.find((c) => c.name.toLowerCase() === (enq.classApplied || '').toLowerCase()) ||
      classes[0];
    setEditingStudent(null);
    const nextNum = students.length + 1;
    setStuForm({
      admissionNumber: `ADM-${school.academicYear}-${String(nextNum).padStart(3, '0')}`,
      fullName: enq.studentName || enq.fullName,
      classId: matchedClass.id,
      gender: 'Male',
      dob: '2011-05-10',
      parentName: enq.fullName,
      parentPhone: enq.phone || '+263 77',
      parentEmail: enq.email || '',
      status: 'active',
      boardingType: 'Day',
      house: '',
      discount: 0,
      medicalNotes: '',
      emergencyContact: '',
      disciplineNotes: '',
      createLogin: false,
      loginEmail: '',
      loginPassword: '',
    });
    setEnrollingEnquiryId(enq.id);
    setStudentModalOpen(true);
  };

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
      {notice && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] border border-[#BBD6C6] text-[#0B3D2E] text-sm font-semibold">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-[#DDE8E2] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {activeTab === 'users' && (
            <AdminUsersPanel
              currentAdminUid={user.uid}
              users={portalUsers}
              classes={classes}
              students={students}
              globalSearch={globalSearch}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'fees' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                  Fees &amp; Payments Desk
                </h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Full Bursar controls: record USD payments (Cash, EcoCash, Bank, Paynow), print receipts &amp; statements, and send WhatsApp fee reminders.
                </p>
              </div>
              <BursarDashboard
                key={`bursar-${feesInitialTab}`}
                school={school}
                user={user}
                onSignOut={onSignOut}
                onViewPublicSite={onViewPublicSite}
                embedded
                embeddedSearch={globalSearch}
                initialTab={feesInitialTab}
                onDataChanged={loadAll}
              />
            </div>
          )}

          {activeTab === 'academics' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                  Attendance, Marks &amp; Report Cards
                </h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Full Teacher controls across every class: mark daily attendance, enter marks, auto-rank students, edit headmaster comments, and download PDF report cards.
                </p>
              </div>
              <TeacherDashboard
                key={`teacher-${academicsInitialTab}`}
                school={school}
                user={user}
                onSignOut={onSignOut}
                onViewPublicSite={onViewPublicSite}
                embedded
                embeddedSearch={globalSearch}
                initialTab={academicsInitialTab}
                onDataChanged={loadAll}
              />
            </div>
          )}

          {activeTab === 'homework' && (
            <AcademicsExtraPanel
              user={user}
              school={school}
              classes={classes}
              assignments={assignments}
              exams={exams}
              canManage
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'library' && (
            <LibraryPanel
              books={libraryBooks}
              students={students}
              canManage
              globalSearch={globalSearch}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryPanel
              items={inventoryItems}
              canManage
              globalSearch={globalSearch}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'events' && (
            <EventsPanel
              events={events}
              canManage
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'messages' && (
            <MessagingPanel
              user={user}
              messages={messages}
              students={students}
              onRefresh={loadAll}
              onToast={showToast}
            />
          )}

          {activeTab === 'audit' && isHeadmasterOrAdmin && (
            <AuditLogPanel logs={auditLogs} />
          )}

          {activeTab === 'enquiries' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
                    Admissions Pipeline &amp; Enquiries
                  </h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                    {newEnquiriesCount} new · {enquiries.length} total submissions from the public website.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg w-fit overflow-x-auto max-w-full">
                  {(['all', 'new', 'reviewing', 'waiting_list', 'approved', 'rejected', 'enrolled'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setEnquiryFilter(status)}
                      className={`px-3 py-2 text-xs font-semibold rounded-md capitalize cursor-pointer whitespace-nowrap ${
                        enquiryFilter === status
                          ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                          : 'text-[#4F635B] dark:text-[#9EB8AA]'
                      }`}
                    >
                      {status.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl divide-y divide-[#E6EFEA] dark:divide-[#203D31]">
                {filteredEnquiries.map((enq) => (
                  <div
                    key={enq.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[#0B3D2E] dark:text-white text-base">{enq.fullName}</p>
                        {enq.referenceNumber && (
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#E5F1EA] text-[#0F5132] font-semibold">
                            {enq.referenceNumber}
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2]">
                          {enq.type === 'admission' ? `Enrolment (${enq.classApplied || 'General'})` : 'Contact Message'}
                        </span>
                        <span className="text-xs font-bold uppercase text-[#0F5132] dark:text-[#86EFAC]">
                          · {enq.status.replace('_', ' ')}
                        </span>
                      </div>
                      {enq.studentName && (
                        <p className="text-sm font-medium text-[#17241F] dark:text-[#DCE9E2]">
                          Applicant: {enq.studentName}
                          {typeof enq.examScore === 'number' ? ` · Entrance Score: ${enq.examScore}%` : ''}
                        </p>
                      )}
                      <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] tabular-nums">
                        {enq.phone} · {enq.email}
                      </p>
                      <p className="text-sm text-[#3B4E46] dark:text-[#C4D8CD] leading-relaxed pt-1">{enq.message}</p>
                      {enq.adminNotes && (
                        <p className="text-xs text-[#7C5607] dark:text-[#EBD8A2] pt-0.5">
                          Notes: {enq.adminNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEnquiry(enq);
                          setEnqDraft({
                            status: enq.status,
                            examScore: typeof enq.examScore === 'number' ? String(enq.examScore) : '',
                            adminNotes: enq.adminNotes || '',
                          });
                        }}
                        className="px-3.5 py-2 border border-[#C8D8D0] dark:border-[#2B4B3E] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Update Status
                      </button>
                      {enq.type === 'admission' && (
                        <>
                          <button
                            type="button"
                            onClick={() => downloadAdmissionLetterPdf(school, enq)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C9972C] text-[#7C5607] dark:text-[#EBD8A2] text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Letter PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => openEnrollFromEnquiry(enq)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Enroll Student
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {filteredEnquiries.length === 0 && (
                  <div className="p-12 text-center text-sm text-[#4F635B] dark:text-[#9EB8AA]">
                    No enquiries match this filter yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Executive Command Hero Banner */}
              <section className="bg-[#0B3D2E] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-[#06281E]">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.08em] uppercase text-[#EBD8A2]">
                    {isSuperAdmin ? <Crown className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>{isSuperAdmin ? 'Super Admin Backend Console' : 'Admin Backend Console'}</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Welcome back, {user.fullName}
                  </h1>
                  <p className="text-sm text-[#D6E5DD] leading-relaxed">
                    Full control across {school.schoolName} ({school.currentTerm} {school.academicYear}) — users, students, classes, fees &amp; receipts, attendance, report cards, timetables, enquiries, and school branding.
                  </p>
                </div>

                {/* Collection Progress Summary */}
                <div className="bg-white/10 border border-white/15 rounded-xl p-5 min-w-[260px] lg:w-[300px] space-y-3 shrink-0">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#C6DCD0]">Term Fee Collection</p>
                      <p className="text-3xl font-bold tabular-nums text-[#EBD8A2]">
                        {collectionRate}%
                      </p>
                    </div>
                    <div className="text-right text-xs text-[#D6E5DD] tabular-nums">
                      <p className="font-semibold text-white">{formatUsd(totalCollected)}</p>
                      <p>of {formatUsd(totalCharged)}</p>
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-[#C9972C] rounded-full transition-all duration-500"
                      style={{ width: `${collectionRate}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#C6DCD0] tabular-nums">
                    {classes.length} classes · {portalUsers.length} portal accounts · {payments.length} receipts
                  </p>
                </div>
              </section>

              {/* Fresh School Setup Prompt */}
              {(classes.length === 0 || students.length === 0) && (
                <div className="bg-[#FCF8EE] border border-[#E5D29A] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0B3D2E]">Quick Setup Checklist</h2>
                    <p className="text-sm text-[#4F635B] mt-0.5">
                      Create your Form 1–6 classes first, add teacher and staff logins, then enroll students.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('classes')}
                      className="px-4 py-2 bg-[#0F5132] text-white font-semibold text-xs rounded-lg cursor-pointer"
                    >
                      Add Classes &amp; Teachers
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="px-4 py-2 bg-[#C9972C] text-[#06281E] font-bold text-xs rounded-lg cursor-pointer"
                    >
                      Add User Accounts
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Actions Bar */}
              <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {[
                  { label: 'Add User', icon: <UserCheck className="w-4 h-4" />, onClick: () => setActiveTab('users') },
                  { label: 'Add Student', icon: <Plus className="w-4 h-4" />, onClick: openAddStudent },
                  { label: 'Payments', icon: <DollarSign className="w-4 h-4" />, onClick: () => { setFeesInitialTab('fees'); setActiveTab('fees'); } },
                  { label: 'Attendance', icon: <CheckSquare className="w-4 h-4" />, onClick: () => { setAcademicsInitialTab('attendance'); setActiveTab('academics'); } },
                  { label: 'Enter Marks', icon: <BookOpen className="w-4 h-4" />, onClick: () => { setAcademicsInitialTab('marks'); setActiveTab('academics'); } },
                  { label: 'Enquiries', icon: <Inbox className="w-4 h-4" />, onClick: () => setActiveTab('enquiries') },
                  { label: 'Export Excel', icon: <FileSpreadsheet className="w-4 h-4" />, onClick: () => exportStudentsToExcel(students, school.schoolName) },
                  { label: 'Settings', icon: <Settings className="w-4 h-4" />, onClick: () => setActiveTab('settings') },
                ].map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 bg-white hover:bg-[#EBF3EE] border border-[#DDE8E2] rounded-xl text-xs font-semibold text-[#0B3D2E] transition-colors cursor-pointer"
                  >
                    <span className="text-[#0F5132]">{action.icon}</span>
                    <span className="truncate">{action.label}</span>
                  </button>
                ))}
              </section>

              {/* Executive KPI Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Total Students</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] tabular-nums mt-2">
                    {students.length}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Teachers</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] tabular-nums mt-2">
                    {teachers.length}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Portal Users</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] tabular-nums mt-2">
                    {portalUsers.length}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Fees Collected</p>
                  <p className="text-xl sm:text-2xl font-bold text-[#0F5132] tabular-nums mt-2">
                    {formatUsd(totalCollected)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Outstanding</p>
                  <p className="text-xl sm:text-2xl font-bold text-[#996B0C] tabular-nums mt-2">
                    {formatUsd(totalOutstanding)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Not Paid Yet</p>
                  <p className="text-2xl sm:text-3xl font-bold text-red-700 tabular-nums mt-2">
                    {unpaidCount}
                  </p>
                  <p className="text-xs text-[#4F635B] mt-0.5 tabular-nums">
                    {owingCount} total owing
                  </p>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-lg font-bold text-[#0B3D2E]">
                      Fees Collected vs Outstanding (USD)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('fees')}
                      className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      Open Fees Desk
                    </button>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={feesByClassData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6EFEA" />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4F635B' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#4F635B' }} />
                        <Tooltip formatter={(val) => formatUsd(Number(val))} />
                        <Legend />
                        <Bar dataKey="Collected" fill="#0F5132" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Outstanding" fill="#C9972C" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-lg font-bold text-[#0B3D2E]">
                      Class Academic Performance (%)
                    </h2>
                    <button
                      type="button"
                      onClick={() => { setAcademicsInitialTab('marks'); setActiveTab('academics'); }}
                      className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      Open Marks Desk
                    </button>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={performanceByClassData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6EFEA" />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4F635B' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#4F635B' }} />
                        <Tooltip formatter={(val) => `${val}%`} />
                        <Bar dataKey="Average" fill="#146C43" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* 3-Column Operations Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Payment Methods Breakdown */}
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0B3D2E]">Payment Channels</h2>
                    <span className="text-xs font-semibold text-[#4F635B] tabular-nums">
                      {payments.length} receipts
                    </span>
                  </div>
                  <div className="space-y-3.5">
                    {paymentMethodTotals.map((item) => {
                      const pct =
                        totalReceiptsAmount > 0
                          ? Math.round((item.total / totalReceiptsAmount) * 100)
                          : 0;
                      return (
                        <div key={item.method} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-semibold text-[#17241F]">
                              {item.method}{' '}
                              <span className="text-xs font-normal text-[#4F635B]">
                                ({item.count})
                              </span>
                            </span>
                            <span className="font-bold text-[#0F5132] tabular-nums">
                              {formatUsd(item.total)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EBF3EE] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0F5132]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Fee Receipts */}
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0B3D2E]">Recent Payments</h2>
                    <button
                      type="button"
                      onClick={() => { setFeesInitialTab('receipts'); setActiveTab('fees'); }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      All receipts <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {payments.length === 0 ? (
                    <p className="text-sm text-[#4F635B] py-6 text-center">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6EFEA]">
                      {payments.slice(0, 5).map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0B3D2E] truncate">{p.studentName}</p>
                            <p className="text-xs text-[#4F635B] truncate">
                              {p.receiptNumber} · {p.method} · {p.date}
                            </p>
                          </div>
                          <p className="font-bold text-[#0F5132] tabular-nums shrink-0">
                            {formatUsd(p.amount)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Portal Users Breakdown */}
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0B3D2E]">Portal Accounts</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      Manage <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                      <div key={role} className="py-2 flex items-center justify-between">
                        <span className="text-[#3B4E46] dark:text-[#C4D8CD] font-medium">
                          {ROLE_LABELS[role]}
                        </span>
                        <span className="font-bold text-[#0B3D2E] dark:text-white tabular-nums">
                          {roleBreakdown[role]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Enquiries Preview */}
              {enquiries.length > 0 && (
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-lg font-bold text-[#0B3D2E]">
                      Recent Admissions &amp; Contact Enquiries
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('enquiries')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      View Inbox ({enquiries.length}) <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-[#E6EFEA]">
                    {enquiries.slice(0, 4).map((enq) => (
                      <div key={enq.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#0B3D2E]">
                            {enq.fullName}{' '}
                            <span className="text-xs font-normal text-[#7C5607]">
                              · {enq.type === 'admission' ? `Enrolment (${enq.classApplied || 'General'})` : 'Contact'}
                            </span>
                          </p>
                          <p className="text-sm text-[#4F635B]">
                            {enq.phone} · {enq.email}
                          </p>
                          <p className="text-sm text-[#3B4E46] mt-1">{enq.message}</p>
                        </div>
                        {enq.status === 'new' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateEnquiryStatus(enq.id, 'reviewing');
                              await loadAll();
                            }}
                            className="px-3.5 py-2 bg-[#E5F1EA] text-[#0B3D2E] text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
                          >
                            Start Review
                          </button>
                        ) : (
                          <span className="text-xs font-semibold uppercase text-[#4F635B] shrink-0">
                            {enq.status.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'students' && (
            <div className="space-y-5">
              <input
                ref={importFileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleBulkImport(file);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">Students</h1>
                  <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
                    {filteredStudents.length} student records · Page {studentPage} of {totalStudentPages}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={classFilter}
                    onChange={(e) => { setClassFilter(e.target.value); setStudentPage(1); }}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm font-medium"
                  >
                    <option value="all">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value as 'all' | StudentStatus); setStudentPage(1); }}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm font-medium"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="promoted">Promoted</option>
                    <option value="transferred">Transferred</option>
                    <option value="withdrawn">Withdrawn</option>
                    <option value="graduated">Graduated</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => downloadStudentImportTemplate()}
                    className="inline-flex items-center gap-1.5 h-11 px-3 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Template
                  </button>
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-11 px-3 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Import Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPromoteFromId(classes[0]?.id || '');
                      setPromoteToId(classes[1]?.id || classes[0]?.id || '');
                      setPromoteOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-11 px-3 bg-[#C9972C] text-[#06281E] text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    Promote Class
                  </button>
                  <button
                    type="button"
                    onClick={() => exportStudentsToExcel(filteredStudents, school.schoolName)}
                    className="inline-flex items-center gap-1.5 h-11 px-3 bg-white dark:bg-[#132920] border border-[#C8D8D0] dark:border-[#2B4B3E] text-[#0B3D2E] dark:text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={openAddStudent}
                    className="inline-flex items-center gap-1.5 h-11 px-4 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Student
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[860px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                      <th className="py-3.5 px-4">Admission No.</th>
                      <th className="py-3.5 px-4">Student Name</th>
                      <th className="py-3.5 px-4">Class &amp; Status</th>
                      <th className="py-3.5 px-4">Parent &amp; Phone</th>
                      <th className="py-3.5 px-4 text-right">Balance</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
                    {pagedStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#183328]">
                        <td className="py-3.5 px-4 font-mono text-xs text-[#0B3D2E] dark:text-white">
                          {s.admissionNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0B3D2E] dark:text-white">{s.fullName}</p>
                          <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                            {s.gender} · {s.boardingType || 'Day'}
                            {s.house ? ` · ${s.house}` : ''}
                            {s.discount ? ` · Disc ${formatUsd(s.discount)}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-[#17241F] dark:text-white font-medium">{s.className}</p>
                          <span className="text-[11px] font-bold uppercase text-[#0F5132] dark:text-[#86EFAC]">
                            {s.status || 'active'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-[#17241F] dark:text-white">{s.parentName}</p>
                          <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA] tabular-nums">{s.parentPhone}</p>
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right tabular-nums font-bold ${
                            s.balance > 0 ? 'text-[#996B0C] dark:text-[#EBD8A2]' : 'text-[#0F5132] dark:text-[#86EFAC]'
                          }`}
                        >
                          {formatUsd(Math.max(0, s.balance))}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => downloadStudentIdCardPdf(school, s)}
                              className="p-2 text-[#0B3D2E] dark:text-white hover:bg-[#E5F1EA] dark:hover:bg-[#1D3B2F] rounded-lg cursor-pointer"
                              title="Download Student ID Card PDF"
                            >
                              <IdCard className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadCertificatePdf(
                                  school,
                                  s,
                                  'Certificate of Good Standing & Enrolment',
                                  `${s.fullName} (${s.admissionNumber}) is an enrolled learner in ${s.className} during ${school.currentTerm} ${school.academicYear}.`,
                                )
                              }
                              className="p-2 text-[#7C5607] dark:text-[#EBD8A2] hover:bg-[#FCF8EE] dark:hover:bg-[#2A2616] rounded-lg cursor-pointer"
                              title="Download Certificate PDF"
                            >
                              <Award className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStudent(s)}
                              className="p-2 text-[#0F5132] dark:text-[#86EFAC] hover:bg-[#E5F1EA] dark:hover:bg-[#1D3B2F] rounded-lg cursor-pointer"
                              aria-label={`Edit ${s.fullName}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {isAdminRole && (
                              <button
                                type="button"
                                onClick={() => handleDeleteStudent(s)}
                                className="p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                                aria-label={`Delete ${s.fullName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredStudents.length === 0 && (
                  <div className="p-10 text-center text-[#4F635B] dark:text-[#9EB8AA]">
                    No students match your search.
                  </div>
                )}
              </div>

              {totalStudentPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={studentPage <= 1}
                    onClick={() => setStudentPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 rounded-lg border border-[#C8D8D0] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">
                    Page {studentPage} of {totalStudentPages}
                  </span>
                  <button
                    type="button"
                    disabled={studentPage >= totalStudentPages}
                    onClick={() => setStudentPage((p) => Math.min(totalStudentPages, p + 1))}
                    className="px-3.5 py-2 rounded-lg border border-[#C8D8D0] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'classes' && (
            <div className="space-y-8">
              {/* Classes & Fees Section */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                      Classes &amp; Term Fees (USD)
                    </h1>
                    <p className="text-sm text-[#4F635B] mt-1">
                      Set Form 1 to Form 6 school fees per term and manage subjects.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openAddClass}
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Class
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {classes.map((cls) => {
                    const count = students.filter((s) => s.classId === cls.id).length;
                    return (
                      <div key={cls.id} className="bg-white border border-[#DDE8E2] rounded-xl p-5 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-lg font-bold text-[#0B3D2E]">{cls.name}</h3>
                              <p className="text-xs text-[#4F635B]">
                                {count} students · {cls.classTeacherName || 'No teacher assigned'}
                              </p>
                            </div>
                            <p className="text-xl font-bold text-[#0F5132] tabular-nums">
                              {formatUsd(cls.termFeeUsd)}
                            </p>
                          </div>
                          <p className="text-sm text-[#3B4E46] mt-3 leading-relaxed">
                            Subjects: {cls.subjects.join(', ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-3 border-t border-[#E6EFEA]">
                          <button
                            type="button"
                            onClick={() => openEditClass(cls)}
                            className="flex-1 py-2 text-sm font-semibold text-[#0F5132] hover:bg-[#E5F1EA] rounded-lg cursor-pointer"
                          >
                            Edit Fees &amp; Subjects
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteClass(cls.id);
                              await loadAll();
                            }}
                            className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            aria-label={`Delete ${cls.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Teachers Section */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold text-[#0B3D2E]">Teachers Directory</h2>
                    <p className="text-sm text-[#4F635B] mt-1">
                      {teachers.length} active teaching staff
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openAddTeacher}
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Teacher
                  </button>
                </div>

                <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
                        <th className="py-3.5 px-4">Teacher Name</th>
                        <th className="py-3.5 px-4">Subject</th>
                        <th className="py-3.5 px-4">Assigned Class</th>
                        <th className="py-3.5 px-4">Contact</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6EFEA] text-sm">
                      {teachers.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F7FAF8]">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[#0B3D2E]">{t.fullName}</p>
                            <p className="text-xs text-[#4F635B]">{t.qualification}</p>
                          </td>
                          <td className="py-3.5 px-4">{t.subject}</td>
                          <td className="py-3.5 px-4 font-medium">{t.assignedClassName}</td>
                          <td className="py-3.5 px-4">
                            <p className="tabular-nums">{t.phone}</p>
                            <p className="text-xs text-[#4F635B]">{t.email}</p>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditTeacher(t)}
                              className="p-2 text-[#0F5132] hover:bg-[#E5F1EA] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTeacher(t.id);
                                await loadAll();
                              }}
                              className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                  Reports &amp; Excel Export
                </h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Download clean Excel spreadsheets of students, balances, and payments.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-3 text-[#0F5132]">
                    <Users className="w-6 h-6" />
                    <h2 className="text-xl font-bold text-[#0B3D2E]">Students Register (Excel)</h2>
                  </div>
                  <p className="text-sm text-[#4F635B] leading-relaxed">
                    Exports admission numbers, names, classes, gender, date of birth, parent phone numbers, emails, and current USD balances for all {students.length} students.
                  </p>
                  <button
                    type="button"
                    onClick={() => exportStudentsToExcel(students, school.schoolName)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Download Students.xlsx
                  </button>
                </div>

                <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-3 text-[#996B0C]">
                    <FileSpreadsheet className="w-6 h-6" />
                    <h2 className="text-xl font-bold text-[#0B3D2E]">Fees &amp; Payments Report (Excel)</h2>
                  </div>
                  <p className="text-sm text-[#4F635B] leading-relaxed">
                    Exports two sheets: student fee balances summary and the complete ledger of {payments.length} recorded USD receipts across Cash, EcoCash, Bank, and Paynow.
                  </p>
                  <button
                    type="button"
                    onClick={() => exportFeesReportToExcel(students, payments, school.schoolName)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#C9972C] hover:bg-[#B8860B] text-[#06281E] font-bold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Download Fees_Report.xlsx
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#0B3D2E]">
                  Students Who Have Not Paid ({unpaidCount})
                </h2>
                {unpaidCount === 0 ? (
                  <p className="text-sm text-[#4F635B]">Every student has made at least one payment.</p>
                ) : (
                  <div className="divide-y divide-[#E6EFEA]">
                    {students
                      .filter((s) => s.feePaid === 0 && s.balance > 0)
                      .map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                          <div>
                            <p className="font-semibold text-[#0B3D2E]">
                              {s.fullName} · <span className="font-normal text-[#4F635B]">{s.className}</span>
                            </p>
                            <p className="text-xs text-[#4F635B]">
                              Parent: {s.parentName} · {s.parentPhone}
                            </p>
                          </div>
                          <p className="font-bold text-red-700 tabular-nums">{formatUsd(s.balance)}</p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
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

          {activeTab === 'settings' && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">School Settings</h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Customize your school name, motto, Harare contact details, EcoCash number, and current term. Updates show everywhere including PDF receipts and report cards.
                </p>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">School Name</span>
                    <input
                      type="text"
                      required
                      value={settingsDraft.schoolName}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, schoolName: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Motto</span>
                    <input
                      type="text"
                      value={settingsDraft.motto}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, motto: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Current Term</span>
                    <select
                      value={settingsDraft.currentTerm}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, currentTerm: e.target.value as TermName })
                      }
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                    >
                      <option value="Term 1">Term 1</option>
                      <option value="Term 2">Term 2</option>
                      <option value="Term 3">Term 3</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Academic Year</span>
                    <input
                      type="text"
                      value={settingsDraft.academicYear}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, academicYear: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Phone</span>
                    <input
                      type="text"
                      value={settingsDraft.phone}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, phone: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Email</span>
                    <input
                      type="email"
                      value={settingsDraft.email}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, email: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold">Physical Address</span>
                  <input
                    type="text"
                    value={settingsDraft.address}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, address: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">EcoCash Number</span>
                    <input
                      type="text"
                      value={settingsDraft.ecocashNumber}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, ecocashNumber: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Headmaster Name</span>
                    <input
                      type="text"
                      value={settingsDraft.headmasterName}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, headmasterName: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold">Bank Details</span>
                  <input
                    type="text"
                    value={settingsDraft.bankDetails}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, bankDetails: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                  />
                </label>

                <div className="pt-3 border-t border-[#E6EFEA] space-y-4">
                  <h2 className="text-base font-bold text-[#0B3D2E]">Public Website Content</h2>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Home Headline</span>
                    <input
                      type="text"
                      value={settingsDraft.welcomeTitle}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, welcomeTitle: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Welcome Message</span>
                    <textarea
                      rows={3}
                      value={settingsDraft.welcomeMessage}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, welcomeMessage: e.target.value })}
                      className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">About Page Text</span>
                    <textarea
                      rows={3}
                      value={settingsDraft.aboutText}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, aboutText: e.target.value })}
                      className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Admissions Page Text</span>
                    <textarea
                      rows={3}
                      value={settingsDraft.admissionsText}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, admissionsText: e.target.value })}
                      className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">InnBucks Number (optional)</span>
                    <input
                      type="text"
                      value={settingsDraft.innbucksNumber || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, innbucksNumber: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">OneMoney Number (optional)</span>
                    <input
                      type="text"
                      value={settingsDraft.onemoneyNumber || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, onemoneyNumber: e.target.value })}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6EFEA]">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold">Grading Scale</span>
                    <select
                      value={settingsDraft.gradingScale || 'olevel'}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          gradingScale: e.target.value as GradingScaleType,
                        })
                      }
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                    >
                      <option value="olevel">ZIMSEC O-Level (A–U)</option>
                      <option value="alevel">ZIMSEC A-Level (A–F)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2.5 pt-6 text-sm font-semibold text-[#0B3D2E]">
                    <input
                      type="checkbox"
                      checked={settingsDraft.rankingsEnabled !== false}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, rankingsEnabled: e.target.checked })
                      }
                    />
                    Show Class Positions / Rankings on Reports
                  </label>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-6 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    {savingSettings ? 'Saving...' : 'Save School Settings'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await exportSchoolBackupSnapshot(school.schoolName);
                      showToast('School JSON backup snapshot downloaded.');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 border border-[#C9972C] text-[#7C5607] font-bold rounded-lg cursor-pointer"
                  >
                    <DatabaseBackup className="w-4 h-4" />
                    Download JSON Backup
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* Student Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={submitStudent}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E]">
                {editingStudent ? 'Edit Student' : 'Add New Student'}
              </h2>
              <button type="button" onClick={() => setStudentModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Admission Number *</span>
                <input
                  type="text"
                  required
                  value={stuForm.admissionNumber}
                  onChange={(e) => setStuForm({ ...stuForm, admissionNumber: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Class *</span>
                <select
                  required
                  value={stuForm.classId}
                  onChange={(e) => setStuForm({ ...stuForm, classId: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatUsd(c.termFeeUsd)})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Full Name *</span>
              <input
                type="text"
                required
                value={stuForm.fullName}
                onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Gender</span>
                <select
                  value={stuForm.gender}
                  onChange={(e) => setStuForm({ ...stuForm, gender: e.target.value as 'Male' | 'Female' })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Date of Birth</span>
                <input
                  type="date"
                  value={stuForm.dob}
                  onChange={(e) => setStuForm({ ...stuForm, dob: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Parent Name *</span>
              <input
                type="text"
                required
                value={stuForm.parentName}
                onChange={(e) => setStuForm({ ...stuForm, parentName: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Parent Phone *</span>
                <input
                  type="tel"
                  required
                  value={stuForm.parentPhone}
                  onChange={(e) => setStuForm({ ...stuForm, parentPhone: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Parent Email</span>
                <input
                  type="email"
                  value={stuForm.parentEmail}
                  onChange={(e) => setStuForm({ ...stuForm, parentEmail: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E6EFEA]">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Status</span>
                <select
                  value={stuForm.status}
                  onChange={(e) => setStuForm({ ...stuForm, status: e.target.value as StudentStatus })}
                  className="w-full h-10 px-2 rounded-lg border border-[#C8D8D0] text-xs bg-white"
                >
                  <option value="active">Active</option>
                  <option value="promoted">Promoted</option>
                  <option value="transferred">Transferred</option>
                  <option value="withdrawn">Withdrawn</option>
                  <option value="graduated">Graduated</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Boarding</span>
                <select
                  value={stuForm.boardingType}
                  onChange={(e) => setStuForm({ ...stuForm, boardingType: e.target.value as 'Day' | 'Boarding' })}
                  className="w-full h-10 px-2 rounded-lg border border-[#C8D8D0] text-xs bg-white"
                >
                  <option value="Day">Day</option>
                  <option value="Boarding">Boarding</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">House</span>
                <input
                  type="text"
                  value={stuForm.house}
                  onChange={(e) => setStuForm({ ...stuForm, house: e.target.value })}
                  placeholder="Optional"
                  className="w-full h-10 px-2.5 rounded-lg border border-[#C8D8D0] text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Discount (USD)</span>
                <input
                  type="number"
                  min={0}
                  value={stuForm.discount}
                  onChange={(e) => setStuForm({ ...stuForm, discount: Number(e.target.value) || 0 })}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#C8D8D0] text-xs tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Emergency Contact</span>
                <input
                  type="text"
                  value={stuForm.emergencyContact}
                  onChange={(e) => setStuForm({ ...stuForm, emergencyContact: e.target.value })}
                  placeholder="Name & phone"
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Medical Notes / Allergies</span>
                <input
                  type="text"
                  value={stuForm.medicalNotes}
                  onChange={(e) => setStuForm({ ...stuForm, medicalNotes: e.target.value })}
                  placeholder="Optional"
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-xs"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Discipline / Conduct Notes</span>
              <input
                type="text"
                value={stuForm.disciplineNotes}
                onChange={(e) => setStuForm({ ...stuForm, disciplineNotes: e.target.value })}
                placeholder="Optional internal note"
                className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-xs"
              />
            </label>
            {!editingStudent && (
              <div className="pt-3 border-t border-[#E6EFEA] space-y-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-[#0B3D2E]">
                  <input
                    type="checkbox"
                    checked={stuForm.createLogin}
                    onChange={(e) => setStuForm({ ...stuForm, createLogin: e.target.checked })}
                  />
                  Also create Student Portal login account
                </label>
                {stuForm.createLogin && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-sm font-semibold">Student Email *</span>
                      <input
                        type="email"
                        required
                        value={stuForm.loginEmail}
                        onChange={(e) => setStuForm({ ...stuForm, loginEmail: e.target.value })}
                        placeholder="student@school.ac.zw"
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-sm font-semibold">Initial Password *</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={stuForm.loginPassword}
                        onChange={(e) => setStuForm({ ...stuForm, loginPassword: e.target.value })}
                        placeholder="Min 6 characters"
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer"
              >
                Save Student
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher Modal */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={submitTeacher}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E]">
                {editingTeacher ? 'Edit Teacher' : 'Add Teacher'}
              </h2>
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Full Name *</span>
              <input
                type="text"
                required
                value={tchForm.fullName}
                onChange={(e) => setTchForm({ ...tchForm, fullName: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Email *</span>
                <input
                  type="email"
                  required
                  value={tchForm.email}
                  onChange={(e) => setTchForm({ ...tchForm, email: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Phone *</span>
                <input
                  type="tel"
                  required
                  value={tchForm.phone}
                  onChange={(e) => setTchForm({ ...tchForm, phone: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Subject *</span>
                <input
                  type="text"
                  required
                  value={tchForm.subject}
                  onChange={(e) => setTchForm({ ...tchForm, subject: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Assigned Class</span>
                <select
                  value={tchForm.assignedClassId}
                  onChange={(e) => setTchForm({ ...tchForm, assignedClassId: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Qualification</span>
              <input
                type="text"
                value={tchForm.qualification}
                onChange={(e) => setTchForm({ ...tchForm, qualification: e.target.value })}
                placeholder="e.g. BSc Ed (UZ)"
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            {!editingTeacher && (
              <div className="pt-3 border-t border-[#E6EFEA] space-y-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-[#0B3D2E]">
                  <input
                    type="checkbox"
                    checked={tchForm.createLogin}
                    onChange={(e) => setTchForm({ ...tchForm, createLogin: e.target.checked })}
                  />
                  Also create Teacher Portal login account (uses email above)
                </label>
                {tchForm.createLogin && (
                  <label className="block space-y-1">
                    <span className="text-sm font-semibold">Initial Password *</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={tchForm.loginPassword}
                      onChange={(e) => setTchForm({ ...tchForm, loginPassword: e.target.value })}
                      placeholder="Min 6 characters"
                      className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer">
                Save Teacher
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Class Modal */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={submitClass}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E]">
                {editingClass ? `Edit ${editingClass.name}` : 'Add Class'}
              </h2>
              <button type="button" onClick={() => setClassModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1 col-span-1">
                <span className="text-sm font-semibold">Form (1–6)</span>
                <select
                  value={clsForm.level}
                  onChange={(e) => setClsForm({ ...clsForm, level: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      Form {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Stream</span>
                <input
                  type="text"
                  value={clsForm.stream}
                  onChange={(e) => setClsForm({ ...clsForm, stream: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Term Fee (USD)</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={clsForm.termFeeUsd}
                  onChange={(e) => setClsForm({ ...clsForm, termFeeUsd: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Class Display Name</span>
              <input
                type="text"
                value={clsForm.name}
                onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })}
                placeholder={`Form ${clsForm.level}${clsForm.stream.toUpperCase()}`}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Subjects (comma-separated)</span>
              <textarea
                rows={3}
                value={clsForm.subjectsText}
                onChange={(e) => setClsForm({ ...clsForm, subjectsText: e.target.value })}
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#0B3D2E]">
              <input
                type="checkbox"
                checked={clsForm.useBreakdown}
                onChange={(e) => setClsForm({ ...clsForm, useBreakdown: e.target.checked })}
              />
              Use itemized fee breakdown (Tuition, Levy, Transport, Boarding, Uniform)
            </label>
            {clsForm.useBreakdown && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-[#F2F7F4]">
                {(['tuition', 'levy', 'transport', 'boarding', 'uniform', 'other'] as const).map((k) => (
                  <label key={k} className="block space-y-0.5">
                    <span className="text-[11px] font-semibold capitalize">{k}</span>
                    <input
                      type="number"
                      min={0}
                      value={clsForm.feeBreakdown[k]}
                      onChange={(e) =>
                        setClsForm({
                          ...clsForm,
                          feeBreakdown: {
                            ...clsForm.feeBreakdown,
                            [k]: Math.max(0, Number(e.target.value) || 0),
                          },
                        })
                      }
                      className="w-full h-9 px-2 rounded border border-[#C8D8D0] text-xs tabular-nums bg-white"
                    />
                  </label>
                ))}
              </div>
            )}
            {editingClass && (
              <label className="flex items-center gap-2 text-sm text-[#3B4E46]">
                <input
                  type="checkbox"
                  checked={clsForm.syncToStudents}
                  onChange={(e) => setClsForm({ ...clsForm, syncToStudents: e.target.checked })}
                />
                Update term fee charged for existing active students in this class
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setClassModalOpen(false)} className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer">
                Save Class
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Promote Class Batch Modal */}
      {promoteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handlePromoteBatch} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E]">Promote Class Batch</h2>
              <button type="button" onClick={() => setPromoteOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#4F635B]">
              Moves all active students from one class into the next class and records the promotion in the audit log.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">From Class</span>
                <select
                  value={promoteFromId}
                  onChange={(e) => setPromoteFromId(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">To Class</span>
                <select
                  value={promoteToId}
                  onChange={(e) => setPromoteToId(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#3B4E46]">
              <input
                type="checkbox"
                checked={promoteResetFees}
                onChange={(e) => setPromoteResetFees(e.target.checked)}
              />
              Reset fees to target class term fee for new academic year
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromoteOpen(false)} className="px-4 py-2 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#C9972C] text-[#06281E] text-sm font-bold cursor-pointer">
                Promote Students
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Enquiry Pipeline Status Modal */}
      {editingEnquiry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateEnquiryStatus(
                editingEnquiry.id,
                enqDraft.status,
                enqDraft.examScore !== '' ? Number(enqDraft.examScore) : undefined,
                enqDraft.adminNotes,
              );
              setEditingEnquiry(null);
              await loadAll();
              showToast(`Updated application status for ${editingEnquiry.fullName}.`);
            }}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">Update Application Status</h2>
              <button type="button" onClick={() => setEditingEnquiry(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Status</span>
                <select
                  value={enqDraft.status}
                  onChange={(e) => setEnqDraft({ ...enqDraft, status: e.target.value as EnquiryStatus })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  <option value="new">New</option>
                  <option value="reviewing">Reviewing</option>
                  <option value="waiting_list">Waiting List</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="enrolled">Enrolled</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Entrance Exam (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={enqDraft.examScore}
                  onChange={(e) => setEnqDraft({ ...enqDraft, examScore: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Internal Admissions Notes</span>
              <textarea
                rows={3}
                value={enqDraft.adminNotes}
                onChange={(e) => setEnqDraft({ ...enqDraft, adminNotes: e.target.value })}
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingEnquiry(null)} className="px-4 py-2 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer">
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
