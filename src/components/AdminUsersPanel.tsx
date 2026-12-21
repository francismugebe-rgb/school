import { useMemo, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Crown,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  createUserProfile,
  deleteUserProfile,
  saveTeacher,
  updateUserProfileByAdmin,
} from '../lib/db';
import { BOOTSTRAPPED_ADMIN_EMAIL, ROLE_LABELS } from '../lib/defaults';
import { auth, createAuthUserAsAdmin } from '../lib/firebase';
import { SchoolClass, Student, UserProfile, UserRole } from '../types';

const ALL_ROLES: UserRole[] = [
  'admin',
  'headmaster',
  'bursar',
  'accountant',
  'secretary',
  'teacher',
  'librarian',
  'parent',
  'student',
];

interface AdminUsersPanelProps {
  currentAdminUid: string;
  users: UserProfile[];
  classes: SchoolClass[];
  students: Student[];
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AdminUsersPanel({
  currentAdminUid,
  users,
  classes,
  students,
  globalSearch,
  onRefresh,
  onToast,
}: AdminUsersPanelProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '+263 77',
    role: 'teacher' as UserRole,
    admissionNumber: '',
    childAdmissions: '',
    assignedClassId: '',
    subject: '',
    department: '',
    addToTeacherDirectory: true,
  });

  const filteredUsers = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.admissionNumber || '').toLowerCase().includes(q) ||
        (u.assignedClassName || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, globalSearch]);

  const roleCounts = useMemo(() => {
    const counts: Record<UserRole, number> = {
      admin: 0,
      headmaster: 0,
      bursar: 0,
      accountant: 0,
      secretary: 0,
      teacher: 0,
      librarian: 0,
      parent: 0,
      student: 0,
    };
    users.forEach((u) => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [users]);

  const openAdd = (defaultRole: UserRole = 'teacher') => {
    setEditingUser(null);
    setFormError(null);
    setForm({
      fullName: '',
      email: '',
      password: '',
      phone: '+263 77',
      role: defaultRole,
      admissionNumber: '',
      childAdmissions: '',
      assignedClassId: classes[0]?.id || '',
      subject: '',
      department: '',
      addToTeacherDirectory: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u: UserProfile) => {
    setEditingUser(u);
    setFormError(null);
    setForm({
      fullName: u.fullName,
      email: u.email,
      password: '',
      phone: u.phone || '',
      role: u.role,
      admissionNumber: u.admissionNumber || '',
      childAdmissions: (u.childAdmissionNumbers || []).join(', '),
      assignedClassId: u.assignedClassId || classes[0]?.id || '',
      subject: u.subject || '',
      department: u.department || '',
      addToTeacherDirectory: false,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.fullName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (form.role === 'student' && !form.admissionNumber.trim()) {
      setFormError('Please enter or select the student Admission Number.');
      return;
    }
    if (form.role === 'parent' && !form.childAdmissions.trim()) {
      setFormError('Please enter at least one child Admission Number.');
      return;
    }
    if (!editingUser && form.password.length < 6) {
      setFormError('Initial password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedClass = classes.find((c) => c.id === form.assignedClassId);
      const childList =
        form.role === 'parent'
          ? form.childAdmissions
              .split(',')
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean)
          : [];

      if (editingUser) {
        await updateUserProfileByAdmin(editingUser.uid, {
          fullName: form.fullName,
          phone: form.phone,
          role: form.role,
          admissionNumber: form.role === 'student' ? form.admissionNumber.toUpperCase() : '',
          childAdmissionNumbers: childList,
          assignedClassId: form.role === 'teacher' ? selectedClass?.id || '' : '',
          assignedClassName: form.role === 'teacher' ? selectedClass?.name || '' : '',
          subject: form.role === 'teacher' ? form.subject : '',
          department: form.department,
        });
        setModalOpen(false);
        await onRefresh();
        onToast(`Updated account for ${form.fullName}.`);
      } else {
        const newUid = await createAuthUserAsAdmin(form.email, form.password);
        await createUserProfile({
          uid: newUid,
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          role: form.role,
          admissionNumber: form.role === 'student' ? form.admissionNumber.toUpperCase() : undefined,
          childAdmissionNumbers: childList,
          assignedClassId: form.role === 'teacher' ? selectedClass?.id : undefined,
          assignedClassName: form.role === 'teacher' ? selectedClass?.name : undefined,
          subject: form.role === 'teacher' ? form.subject : undefined,
          department: form.department || undefined,
        });

        if (form.role === 'teacher' && form.addToTeacherDirectory) {
          await saveTeacher(
            {
              id: '',
              fullName: form.fullName,
              email: form.email,
              phone: form.phone,
              subject: form.subject || 'General',
              assignedClassId: selectedClass?.id || '',
              assignedClassName: selectedClass?.name || 'Unassigned',
              qualification: '',
            },
            true,
          );
        }

        setModalOpen(false);
        await onRefresh();
        onToast(
          `Created ${ROLE_LABELS[form.role]} login for ${form.fullName} (${form.email}).`,
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setFormError('That email already has a Firebase login account. Use a different email.');
      } else if (code === 'auth/operation-not-allowed') {
        setFormError('Please enable Email/Password sign-in in Firebase Console Authentication first.');
      } else if (code === 'auth/invalid-email') {
        setFormError('Please enter a valid email address.');
      } else {
        setFormError((err as Error)?.message || 'Could not save user account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (u: UserProfile) => {
    try {
      await sendPasswordResetEmail(auth, u.email);
      onToast(`Password reset email sent to ${u.email}.`);
    } catch {
      onToast(`Could not send password reset email to ${u.email}.`);
    }
  };

  const isSuperAdminAccount = (u: UserProfile) =>
    u.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const handleDelete = async (u: UserProfile) => {
    if (u.uid === currentAdminUid) {
      onToast('You cannot delete your own active Admin account.');
      return;
    }
    if (isSuperAdminAccount(u)) {
      onToast('The Super Admin owner account cannot be removed.');
      return;
    }
    await deleteUserProfile(u.uid);
    await onRefresh();
    onToast(`Removed user profile for ${u.fullName}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">
            Users &amp; Portal Accounts
          </h1>
          <p className="text-sm text-[#4F635B] mt-1">
            Add and manage login accounts for teachers, students, bursars, parents, and admins.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAdd('teacher')}
            className="inline-flex items-center gap-2 h-11 px-4 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add User Account
          </button>
        </div>
      </div>

      {/* Role Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {ALL_ROLES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(roleFilter === r ? 'all' : r)}
            className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
              roleFilter === r
                ? 'bg-[#0F5132] text-white border-[#0F5132]'
                : 'bg-white dark:bg-[#132920] text-[#0B3D2E] dark:text-white border-[#DDE8E2] dark:border-[#244336] hover:bg-[#F2F7F4] dark:hover:bg-[#183328]'
            }`}
          >
            <p className={`text-xs font-semibold ${roleFilter === r ? 'text-[#DCE9E2]' : 'text-[#4F635B] dark:text-[#9EB8AA]'}`}>
              {ROLE_LABELS[r]}s
            </p>
            <p className="text-xl font-bold tabular-nums mt-0.5">{roleCounts[r]}</p>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg w-fit overflow-x-auto max-w-full">
        {(['all', ...ALL_ROLES] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(r)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              roleFilter === r
                ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                : 'text-[#4F635B] dark:text-[#9EB8AA]'
            }`}
          >
            {r === 'all' ? 'All Users' : ROLE_LABELS[r]}
          </button>
        ))}
      </div>

      {/* Users Table */}
      <div className="bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="bg-[#F2F7F4] border-b border-[#DDE8E2] text-xs font-semibold text-[#4F635B]">
              <th className="py-3.5 px-4">Name &amp; Email</th>
              <th className="py-3.5 px-4">Role</th>
              <th className="py-3.5 px-4">Phone</th>
              <th className="py-3.5 px-4">Linked Record</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EFEA] text-sm">
            {filteredUsers.map((u) => (
              <tr key={u.uid} className="hover:bg-[#F7FAF8]">
                <td className="py-3.5 px-4">
                  <p className="font-semibold text-[#0B3D2E] flex items-center gap-1.5 flex-wrap">
                    <span>{u.fullName}</span>
                    {isSuperAdminAccount(u) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C5607]">
                        <Crown className="w-3.5 h-3.5 text-[#C9972C]" />
                        Super Admin
                      </span>
                    )}
                    {u.uid === currentAdminUid && (
                      <span className="text-xs font-normal text-[#4F635B]">· You</span>
                    )}
                  </p>
                  <p className="text-xs text-[#4F635B]">{u.email}</p>
                </td>
                <td className="py-3.5 px-4 font-semibold text-[#0F5132]">
                  {isSuperAdminAccount(u) ? 'Super Admin' : ROLE_LABELS[u.role]}
                </td>
                <td className="py-3.5 px-4 tabular-nums text-[#3B4E46]">
                  {u.phone || '-'}
                </td>
                <td className="py-3.5 px-4 text-xs text-[#4F635B]">
                  {u.role === 'teacher' && (
                    <span>
                      {u.assignedClassName || 'No class'}
                      {u.subject ? ` · ${u.subject}` : ''}
                    </span>
                  )}
                  {u.role === 'student' && (
                    <span className="font-mono text-[#0B3D2E]">
                      {u.admissionNumber || 'Unlinked'}
                    </span>
                  )}
                  {u.role === 'parent' && (
                    <span className="font-mono text-[#0B3D2E]">
                      {(u.childAdmissionNumbers || []).join(', ') || 'No child linked'}
                    </span>
                  )}
                  {['admin', 'headmaster', 'bursar', 'accountant', 'secretary', 'librarian'].includes(u.role) && (
                    <span>{u.department || 'School Office'}</span>
                  )}
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handlePasswordReset(u)}
                      title="Send password reset email"
                      className="p-2 text-[#7C5607] hover:bg-[#FCF8EE] rounded-lg cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      title={`Edit ${u.fullName}`}
                      className="p-2 text-[#0F5132] hover:bg-[#E5F1EA] rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {u.uid !== currentAdminUid && !isSuperAdminAccount(u) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(u)}
                        title={`Remove ${u.fullName}`}
                        className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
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
        {filteredUsers.length === 0 && (
          <div className="p-10 text-center text-[#4F635B]">
            <UserCheck className="w-8 h-8 mx-auto mb-2 text-[#8AAEA0]" />
            <p className="font-semibold text-[#0B3D2E]">No accounts match this filter</p>
          </div>
        )}
      </div>

      {/* Add / Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E]">
                {editingUser ? `Edit ${editingUser.fullName}` : 'Add Portal User Account'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Full Name *</span>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Full name"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Role *</span>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Email *</span>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingUser)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="user@school.ac.zw"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm disabled:bg-[#F2F7F4]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Phone Number</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
              </label>
            </div>

            {!editingUser && (
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Initial Password *</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 6 characters"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                />
                <span className="text-xs text-[#4F635B]">
                  Share this email and password with the user. You stay signed in as Admin.
                </span>
              </label>
            )}

            {form.role === 'teacher' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-sm font-semibold">Assigned Class</span>
                    <select
                      value={form.assignedClassId}
                      onChange={(e) => setForm({ ...form, assignedClassId: e.target.value })}
                      className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                    >
                      <option value="">Unassigned</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-semibold">Main Subject</span>
                    <input
                      type="text"
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="e.g. Mathematics"
                      className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  </label>
                </div>
                {!editingUser && (
                  <label className="flex items-center gap-2 text-sm text-[#3B4E46]">
                    <input
                      type="checkbox"
                      checked={form.addToTeacherDirectory}
                      onChange={(e) =>
                        setForm({ ...form, addToTeacherDirectory: e.target.checked })
                      }
                    />
                    Also add to Teachers Directory
                  </label>
                )}
              </div>
            )}

            {form.role === 'student' && (
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Student Admission Number *</span>
                <input
                  type="text"
                  required
                  list="enrolled-students-list"
                  value={form.admissionNumber}
                  onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                  placeholder="Enter or pick admission number"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm font-mono"
                />
                <datalist id="enrolled-students-list">
                  {students.map((s) => (
                    <option key={s.id} value={s.admissionNumber}>
                      {s.fullName} ({s.className})
                    </option>
                  ))}
                </datalist>
              </label>
            )}

            {form.role === 'parent' && (
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Child Admission Number(s) *</span>
                <input
                  type="text"
                  required
                  value={form.childAdmissions}
                  onChange={(e) => setForm({ ...form, childAdmissions: e.target.value })}
                  placeholder="Comma-separate multiple admission numbers"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm font-mono"
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Saving...'
                  : editingUser
                    ? 'Save Changes'
                    : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
