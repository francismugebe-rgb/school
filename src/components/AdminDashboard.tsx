import { useEffect, useMemo, useState } from 'react';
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
  Bell,
  BookOpen,
  CalendarDays,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  Pencil,
  Plus,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  createUserProfile,
  deleteClass,
  deleteStudent,
  deleteTeacher,
  fetchAllPayments,
  fetchAllResults,
  fetchAllStudents,
  fetchAllUsers,
  fetchAnnouncements,
  fetchClasses,
  fetchEnquiries,
  fetchTeachers,
  fetchTimetables,
  markEnquiryReviewed,
  saveClass,
  saveSchoolSettings,
  saveStudent,
  saveTeacher,
  syncClassFeeToStudents,
} from '../lib/db';
import { exportFeesReportToExcel, exportStudentsToExcel } from '../lib/excel';
import { createAuthUserAsAdmin } from '../lib/firebase';
import { formatUsd } from '../lib/grading';
import {
  Announcement,
  Enquiry,
  Payment,
  SchoolClass,
  SchoolSettings,
  Student,
  SubjectResult,
  Teacher,
  TermName,
  Timetable,
  UserProfile,
} from '../types';
import { AdminUsersPanel } from './AdminUsersPanel';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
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

  const [classFilter, setClassFilter] = useState('all');
  const [notice, setNotice] = useState<string | null>(null);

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
    subjectsText: 'Mathematics, English Language, Combined Science, Shona, Heritage Studies',
    syncToStudents: true,
  });

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<SchoolSettings>(school);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, t, u, c, p, r, a, tt, enq] = await Promise.all([
        fetchAllStudents(),
        fetchTeachers(),
        fetchAllUsers(),
        fetchClasses(),
        fetchAllPayments(),
        fetchAllResults(),
        fetchAnnouncements('staff'),
        fetchTimetables(),
        fetchEnquiries(),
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
  const totalCollected = useMemo(
    () => students.reduce((sum, s) => sum + s.feePaid, 0),
    [students],
  );
  const totalOutstanding = useMemo(
    () => students.reduce((sum, s) => sum + Math.max(0, s.balance), 0),
    [students],
  );
  const unpaidCount = useMemo(
    () => students.filter((s) => s.feePaid === 0 && s.balance > 0).length,
    [students],
  );
  const owingCount = useMemo(
    () => students.filter((s) => s.balance > 0).length,
    [students],
  );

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
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, globalSearch]);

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
      createLogin: false,
      loginEmail: '',
      loginPassword: '',
    });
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
      createLogin: false,
      loginEmail: '',
      loginPassword: '',
    });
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
      },
      !editingStudent,
    );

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
    await saveClass({
      id,
      name: clsForm.name.trim() || `Form ${clsForm.level}${clsForm.stream.toUpperCase()}`,
      level: clsForm.level,
      stream: clsForm.stream,
      termFeeUsd: Number(clsForm.termFeeUsd) || 0,
      classTeacherId: editingClass?.classTeacherId || '',
      classTeacherName: editingClass?.classTeacherName || '',
      subjects,
    });
    if (clsForm.syncToStudents && editingClass) {
      await syncClassFeeToStudents(id, Number(clsForm.termFeeUsd) || 0, students);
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
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'users', label: 'Users & Accounts', shortLabel: 'Users', icon: <UserCheck className="w-5 h-5" /> },
    { id: 'students', label: 'Students', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'classes', label: 'Teachers & Classes', shortLabel: 'Classes', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports & Excel', shortLabel: 'Reports', icon: <FileSpreadsheet className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'settings', label: 'School Settings', shortLabel: 'Settings', icon: <Settings className="w-5 h-5" /> },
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
          {/* Fresh School Setup Card */}
          {(classes.length === 0 || students.length === 0) && activeTab === 'overview' && (
            <div className="mb-6 bg-[#0B3D2E] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Set up your school records</h2>
                <p className="text-sm text-[#D6E5DD] mt-1">
                  Start by creating your classes (Form 1–6), adding teachers and staff accounts, and enrolling students.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('classes')}
                  className="px-4 py-2.5 bg-white text-[#0B3D2E] font-semibold text-sm rounded-lg cursor-pointer"
                >
                  Add Classes &amp; Teachers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="px-4 py-2.5 bg-[#C9972C] hover:bg-[#B8860B] text-[#06281E] font-bold text-sm rounded-lg cursor-pointer"
                >
                  Add User Accounts
                </button>
              </div>
            </div>
          )}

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

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
                    Admin Overview
                  </h1>
                  <p className="text-sm text-[#4F635B] mt-1">
                    {school.currentTerm} {school.academicYear} snapshot for {school.schoolName}.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => exportStudentsToExcel(students, school.schoolName)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#C8D8D0] hover:bg-[#F2F7F4] text-[#0B3D2E] text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Export Students
                  </button>
                  <button
                    type="button"
                    onClick={openAddStudent}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Student
                  </button>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Total Students</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] tabular-nums mt-2">
                    {students.length}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Total Teachers</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] tabular-nums mt-2">
                    {teachers.length}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Fees Collected</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0F5132] tabular-nums mt-2">
                    {formatUsd(totalCollected)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Outstanding Balance</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#996B0C] tabular-nums mt-2">
                    {formatUsd(totalOutstanding)}
                  </p>
                </div>
                <div className="col-span-2 lg:col-span-1 bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#4F635B]">Not Paid Yet</p>
                  <p className="text-2xl sm:text-3xl font-bold text-red-700 tabular-nums mt-2">
                    {unpaidCount}
                  </p>
                  <p className="text-xs text-[#4F635B] mt-0.5 tabular-nums">
                    {owingCount} total owing
                  </p>
                </div>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5">
                  <h2 className="text-lg font-bold text-[#0B3D2E] mb-4">
                    Fees Collected vs Outstanding (USD)
                  </h2>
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
                  <h2 className="text-lg font-bold text-[#0B3D2E] mb-4">
                    Class Academic Performance (%)
                  </h2>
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

              {/* Enquiries Preview */}
              {enquiries.length > 0 && (
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-5 sm:p-6">
                  <h2 className="text-lg font-bold text-[#0B3D2E] mb-4">
                    Recent Admissions &amp; Contact Enquiries
                  </h2>
                  <div className="divide-y divide-[#E6EFEA]">
                    {enquiries.slice(0, 5).map((enq) => (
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
                              await markEnquiryReviewed(enq.id);
                              await loadAll();
                            }}
                            className="px-3.5 py-2 bg-[#E5F1EA] text-[#0B3D2E] text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
                          >
                            Mark Reviewed
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-[#4F635B] shrink-0">Reviewed</span>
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">Students</h1>
                  <p className="text-sm text-[#4F635B] mt-1">
                    {filteredStudents.length} student records shown
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="h-11 px-3 rounded-lg border border-[#C8D8D0] bg-white text-sm font-medium"
                  >
                    <option value="all">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => exportStudentsToExcel(filteredStudents, school.schoolName)}
                    className="inline-flex items-center gap-2 h-11 px-4 bg-white border border-[#C8D8D0] text-[#0B3D2E] text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={openAddStudent}
                    className="inline-flex items-center gap-2 h-11 px-4 bg-[#0F5132] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Student
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
                      <th className="py-3.5 px-4">Admission No.</th>
                      <th className="py-3.5 px-4">Student Name</th>
                      <th className="py-3.5 px-4">Class</th>
                      <th className="py-3.5 px-4">Parent &amp; Phone</th>
                      <th className="py-3.5 px-4 text-right">Charged</th>
                      <th className="py-3.5 px-4 text-right">Paid</th>
                      <th className="py-3.5 px-4 text-right">Balance</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EFEA] text-sm">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F7FAF8]">
                        <td className="py-3.5 px-4 font-mono text-xs text-[#0B3D2E]">
                          {s.admissionNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#0B3D2E]">{s.fullName}</p>
                          <p className="text-xs text-[#4F635B]">
                            {s.gender} · DOB {s.dob}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-[#17241F]">{s.className}</td>
                        <td className="py-3.5 px-4">
                          <p className="text-[#17241F]">{s.parentName}</p>
                          <p className="text-xs text-[#4F635B] tabular-nums">{s.parentPhone}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums">{formatUsd(s.feeCharged)}</td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-[#0F5132] font-medium">
                          {formatUsd(s.feePaid)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right tabular-nums font-bold ${
                            s.balance > 0 ? 'text-[#996B0C]' : 'text-[#0F5132]'
                          }`}
                        >
                          {formatUsd(Math.max(0, s.balance))}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditStudent(s)}
                              className="p-2 text-[#0F5132] hover:bg-[#E5F1EA] rounded-lg cursor-pointer"
                              aria-label={`Edit ${s.fullName}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(s)}
                              className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                              aria-label={`Delete ${s.fullName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredStudents.length === 0 && (
                  <div className="p-10 text-center text-[#4F635B]">
                    No students match your search.
                  </div>
                )}
              </div>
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

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-6 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    {savingSettings ? 'Saving...' : 'Save School Settings'}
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
            {editingClass && (
              <label className="flex items-center gap-2 text-sm text-[#3B4E46]">
                <input
                  type="checkbox"
                  checked={clsForm.syncToStudents}
                  onChange={(e) => setClsForm({ ...clsForm, syncToStudents: e.target.checked })}
                />
                Update term fee charged for existing students in this class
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
    </DashboardShell>
  );
}
