import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Announcement,
  Assignment,
  AttendanceRecord,
  AttendanceStatus,
  AudienceType,
  AuditLog,
  DirectMessage,
  Enquiry,
  EnquiryStatus,
  ExamSchedule,
  GradingScaleType,
  InventoryItem,
  LibraryBook,
  Payment,
  PaymentMethod,
  PaymentRequest,
  ReportSummary,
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
} from '../types';
import { DEFAULT_SCHOOL_SETTINGS } from './defaults';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateGrade,
  calculateWeightedTotal,
  getDefaultHeadComment,
  getDefaultTeacherComment,
  sanitizeId,
} from './grading';

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── Audit Trail ────────────────────────────────────────────────────────────
export async function logAuditEvent(params: {
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  action: string;
  target: string;
  details: string;
}): Promise<void> {
  try {
    const id = makeId('aud');
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.actor.uid,
      actorName: params.actor.fullName.slice(0, 120),
      actorEmail: params.actor.email.slice(0, 160),
      action: params.action.slice(0, 80),
      target: params.target.slice(0, 120),
      details: params.details.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging should never crash a completed user action
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(150)));
    return snap.docs
      .map((d) => d.data() as AuditLog)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

// ─── School Settings ────────────────────────────────────────────────────────
export async function fetchSchoolSettings(): Promise<SchoolSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'school'));
    if (snap.exists()) {
      const data = snap.data() as SchoolSettings;
      const isLegacyDefault =
        !data.schoolName ||
        data.schoolName.trim().toLowerCase() === 'emerald crest college';
      if (isLegacyDefault) {
        return {
          ...DEFAULT_SCHOOL_SETTINGS,
          ...data,
          schoolName: DEFAULT_SCHOOL_SETTINGS.schoolName,
          motto:
            !data.motto || data.motto.toLowerCase().includes('knowledge, integrity')
              ? DEFAULT_SCHOOL_SETTINGS.motto
              : data.motto,
          phone:
            !data.phone || data.phone.includes('701 482')
              ? DEFAULT_SCHOOL_SETTINGS.phone
              : data.phone,
          email:
            !data.email || data.email.toLowerCase().includes('emeraldcrest')
              ? DEFAULT_SCHOOL_SETTINGS.email
              : data.email,
          ecocashMerchant:
            !data.ecocashMerchant || data.ecocashMerchant.toLowerCase().includes('emerald crest')
              ? DEFAULT_SCHOOL_SETTINGS.ecocashMerchant
              : data.ecocashMerchant,
          welcomeTitle:
            !data.welcomeTitle || data.welcomeTitle.includes('tomorrow’s leaders')
              ? DEFAULT_SCHOOL_SETTINGS.welcomeTitle
              : data.welcomeTitle,
          welcomeMessage:
            !data.welcomeMessage || data.welcomeMessage.toLowerCase().includes('emerald crest')
              ? DEFAULT_SCHOOL_SETTINGS.welcomeMessage
              : data.welcomeMessage,
          aboutText:
            !data.aboutText || data.aboutText.toLowerCase().includes('emerald crest')
              ? DEFAULT_SCHOOL_SETTINGS.aboutText
              : data.aboutText,
          logoUrl:
            !data.logoUrl || data.logoUrl.includes('school_crest_logo')
              ? 'fifc-crest'
              : data.logoUrl,
        };
      }
      return { ...DEFAULT_SCHOOL_SETTINGS, ...data };
    }
    return DEFAULT_SCHOOL_SETTINGS;
  } catch {
    return DEFAULT_SCHOOL_SETTINGS;
  }
}

export async function saveSchoolSettings(settings: SchoolSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'school'), {
      schoolName: settings.schoolName.trim().slice(0, 120),
      motto: settings.motto.trim().slice(0, 160),
      city: settings.city.trim().slice(0, 80),
      address: settings.address.trim().slice(0, 200),
      phone: settings.phone.trim().slice(0, 40),
      email: settings.email.trim().slice(0, 120),
      ecocashNumber: settings.ecocashNumber.trim().slice(0, 40),
      ecocashMerchant: settings.ecocashMerchant.trim().slice(0, 80),
      innbucksNumber: (settings.innbucksNumber || '').trim().slice(0, 40),
      onemoneyNumber: (settings.onemoneyNumber || '').trim().slice(0, 40),
      bankDetails: settings.bankDetails.trim().slice(0, 240),
      currentTerm: settings.currentTerm,
      academicYear: settings.academicYear.trim().slice(0, 10),
      headmasterName: settings.headmasterName.trim().slice(0, 100),
      gradingScale: settings.gradingScale || 'olevel',
      rankingsEnabled: settings.rankingsEnabled !== false,
      welcomeTitle: settings.welcomeTitle.trim().slice(0, 160),
      welcomeMessage: settings.welcomeMessage.trim().slice(0, 1200),
      aboutText: settings.aboutText.trim().slice(0, 2000),
      admissionsText: settings.admissionsText.trim().slice(0, 2000),
      logoUrl: settings.logoUrl.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/school');
  }
}

// ─── Users ──────────────────────────────────────────────────────────────────
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(400)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.role.localeCompare(b.role) || a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function createUserProfile(
  profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      uid: profile.uid,
      fullName: profile.fullName.trim().slice(0, 120),
      email: profile.email.trim().toLowerCase().slice(0, 160),
      phone: profile.phone.trim().slice(0, 40),
      role: profile.role,
      childAdmissionNumbers: (profile.childAdmissionNumbers || [])
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (profile.firstName) payload.firstName = profile.firstName.trim().slice(0, 64);
    if (profile.surname) payload.surname = profile.surname.trim().slice(0, 64);
    if (profile.address) payload.address = profile.address.trim().slice(0, 240);
    if (profile.admissionNumber) {
      payload.admissionNumber = profile.admissionNumber.trim().toUpperCase().slice(0, 40);
    }
    if (profile.assignedClassId) payload.assignedClassId = profile.assignedClassId.slice(0, 64);
    if (profile.assignedClassName) payload.assignedClassName = profile.assignedClassName.slice(0, 64);
    if (profile.subject) payload.subject = profile.subject.slice(0, 80);
    if (profile.department) payload.department = profile.department.slice(0, 80);
    await setDoc(doc(db, 'users', profile.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${profile.uid}`);
  }
}

export async function updateUserProfileByAdmin(
  uid: string,
  updates: {
    fullName: string;
    phone: string;
    role: UserProfile['role'];
    admissionNumber?: string;
    childAdmissionNumbers?: string[];
    assignedClassId?: string;
    assignedClassName?: string;
    subject?: string;
    department?: string;
  },
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      fullName: updates.fullName.trim().slice(0, 120),
      phone: updates.phone.trim().slice(0, 40),
      role: updates.role,
      childAdmissionNumbers: (updates.childAdmissionNumbers || [])
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 10),
      admissionNumber: (updates.admissionNumber || '').trim().toUpperCase().slice(0, 40),
      assignedClassId: (updates.assignedClassId || '').slice(0, 64),
      assignedClassName: (updates.assignedClassName || '').slice(0, 64),
      subject: (updates.subject || '').slice(0, 80),
      department: (updates.department || '').slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteUserProfile(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function updateUserChildAdmissions(
  uid: string,
  childAdmissionNumbers: string[],
): Promise<void> {
  try {
    const clean = Array.from(
      new Set(
        childAdmissionNumbers
          .map((x) => x.trim().toUpperCase())
          .filter(Boolean)
          .slice(0, 10),
      ),
    );
    await updateDoc(doc(db, 'users', uid), {
      childAdmissionNumbers: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// ─── Classes ────────────────────────────────────────────────────────────────
export async function fetchClasses(): Promise<SchoolClass[]> {
  try {
    const snap = await getDocs(query(collection(db, 'classes'), limit(50)));
    return snap.docs
      .map((d) => d.data() as SchoolClass)
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes');
  }
}

export async function saveClass(cls: Omit<SchoolClass, 'updatedAt'>): Promise<void> {
  try {
    const id = sanitizeId(cls.id || cls.name.toLowerCase());
    const payload: Record<string, unknown> = {
      id,
      name: cls.name.trim().slice(0, 64),
      level: Math.max(1, Math.min(6, Number(cls.level) || 1)),
      stream: (cls.stream || 'A').trim().slice(0, 32),
      termFeeUsd: Math.max(0, Number(cls.termFeeUsd) || 0),
      classTeacherId: (cls.classTeacherId || '').slice(0, 64),
      classTeacherName: (cls.classTeacherName || '').slice(0, 120),
      subjects: cls.subjects.map((s) => s.trim()).filter(Boolean).slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    if (cls.feeBreakdown) {
      payload.feeBreakdown = {
        tuition: Math.max(0, Number(cls.feeBreakdown.tuition) || 0),
        levy: Math.max(0, Number(cls.feeBreakdown.levy) || 0),
        transport: Math.max(0, Number(cls.feeBreakdown.transport) || 0),
        boarding: Math.max(0, Number(cls.feeBreakdown.boarding) || 0),
        uniform: Math.max(0, Number(cls.feeBreakdown.uniform) || 0),
        other: Math.max(0, Number(cls.feeBreakdown.other) || 0),
      };
    }
    await setDoc(doc(db, 'classes', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'classes');
  }
}

export async function deleteClass(classId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
  }
}

// ─── Teachers ───────────────────────────────────────────────────────────────
export async function fetchTeachers(): Promise<Teacher[]> {
  try {
    const snap = await getDocs(query(collection(db, 'teachers'), limit(100)));
    return snap.docs
      .map((d) => d.data() as Teacher)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teachers');
  }
}

export async function saveTeacher(
  teacher: Omit<Teacher, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  try {
    const id = isNew ? makeId('tch') : sanitizeId(teacher.id);
    if (isNew) {
      await setDoc(doc(db, 'teachers', id), {
        id,
        fullName: teacher.fullName.trim().slice(0, 120),
        email: teacher.email.trim().slice(0, 160),
        phone: teacher.phone.trim().slice(0, 40),
        subject: teacher.subject.trim().slice(0, 80),
        assignedClassId: teacher.assignedClassId.trim().slice(0, 64),
        assignedClassName: teacher.assignedClassName.trim().slice(0, 64),
        qualification: (teacher.qualification || '').trim().slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'teachers', id), {
        fullName: teacher.fullName.trim().slice(0, 120),
        email: teacher.email.trim().slice(0, 160),
        phone: teacher.phone.trim().slice(0, 40),
        subject: teacher.subject.trim().slice(0, 80),
        assignedClassId: teacher.assignedClassId.trim().slice(0, 64),
        assignedClassName: teacher.assignedClassName.trim().slice(0, 64),
        qualification: (teacher.qualification || '').trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teachers');
  }
}

export async function deleteTeacher(teacherId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teachers', teacherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teachers/${teacherId}`);
  }
}

// ─── Students ───────────────────────────────────────────────────────────────
export async function fetchAllStudents(): Promise<Student[]> {
  try {
    const snap = await getDocs(query(collection(db, 'students'), limit(400)));
    return snap.docs
      .map((d) => d.data() as Student)
      .sort((a, b) => a.admissionNumber.localeCompare(b.admissionNumber));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'students');
  }
}

export async function fetchStudentsByAdmissions(admissionNumbers: string[]): Promise<Student[]> {
  const results: Student[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'students'), where('admissionNumber', '==', clean), limit(5)),
      );
      snap.docs.forEach((d) => results.push(d.data() as Student));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  }
  return results;
}

export async function saveStudent(
  data: {
    id?: string;
    admissionNumber: string;
    fullName: string;
    classId: string;
    className: string;
    gender: 'Male' | 'Female';
    dob: string;
    parentName: string;
    parentPhone: string;
    parentEmail: string;
    feeCharged: number;
    feePaid?: number;
    discount?: number;
    status?: StudentStatus;
    boardingType?: 'Day' | 'Boarding';
    house?: string;
    medicalNotes?: string;
    emergencyContact?: string;
    disciplineNotes?: string;
    address?: string;
    subjects?: string[];
    photoUrl?: string;
  },
  isNew: boolean,
): Promise<string> {
  try {
    const id = isNew ? makeId('stu') : sanitizeId(data.id!);
    const feeCharged = Math.max(0, Number(data.feeCharged) || 0);
    const feePaid = Math.max(0, Number(data.feePaid) || 0);
    const discount = Math.max(0, Math.min(feeCharged, Number(data.discount) || 0));
    const balance = Math.round((feeCharged - discount - feePaid) * 100) / 100;

    const basePayload: Record<string, unknown> = {
      admissionNumber: sanitizeId(data.admissionNumber.toUpperCase()),
      fullName: data.fullName.trim().slice(0, 120),
      classId: sanitizeId(data.classId),
      className: data.className.trim().slice(0, 64),
      gender: data.gender,
      dob: data.dob.trim().slice(0, 20),
      parentName: data.parentName.trim().slice(0, 120),
      parentPhone: data.parentPhone.trim().slice(0, 40),
      parentEmail: data.parentEmail.trim().slice(0, 160),
      feeCharged,
      feePaid,
      discount,
      balance,
      status: data.status || 'active',
      boardingType: data.boardingType || 'Day',
      house: (data.house || '').trim().slice(0, 64),
      medicalNotes: (data.medicalNotes || '').trim().slice(0, 400),
      emergencyContact: (data.emergencyContact || '').trim().slice(0, 120),
      disciplineNotes: (data.disciplineNotes || '').trim().slice(0, 600),
      address: (data.address || '').trim().slice(0, 240),
      subjects: (data.subjects || []).map((s) => s.trim()).filter(Boolean).slice(0, 20),
      photoUrl: (data.photoUrl || '').trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(doc(db, 'students', id), {
        id,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'students', id), basePayload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function deleteStudent(studentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
  }
}

export async function updateStudentSubjects(studentId: string, subjects: string[]): Promise<void> {
  try {
    const clean = Array.from(new Set(subjects.map((s) => s.trim()).filter(Boolean))).slice(0, 20);
    await updateDoc(doc(db, 'students', studentId), {
      subjects: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
  }
}

export async function syncClassFeeToStudents(
  classId: string,
  newFeeUsd: number,
  students: Student[],
): Promise<void> {
  const target = students.filter((s) => s.classId === classId && (s.status || 'active') === 'active');
  if (target.length === 0) return;
  try {
    const batch = writeBatch(db);
    target.forEach((s) => {
      const discount = Math.max(0, Number(s.discount) || 0);
      batch.update(doc(db, 'students', s.id), {
        feeCharged: newFeeUsd,
        balance: Math.round((newFeeUsd - discount - s.feePaid) * 100) / 100,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function promoteStudentsBatch(params: {
  studentIds: string[];
  students: Student[];
  targetClass: SchoolClass;
  resetFeesForNewYear: boolean;
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
}): Promise<void> {
  const targets = params.students.filter((s) => params.studentIds.includes(s.id));
  if (targets.length === 0) return;
  try {
    const batch = writeBatch(db);
    targets.forEach((s) => {
      const nextCharged = params.resetFeesForNewYear
        ? params.targetClass.termFeeUsd
        : s.feeCharged;
      const nextPaid = params.resetFeesForNewYear ? 0 : s.feePaid;
      const discount = params.resetFeesForNewYear ? 0 : Math.max(0, Number(s.discount) || 0);
      batch.update(doc(db, 'students', s.id), {
        classId: params.targetClass.id,
        className: params.targetClass.name,
        status: 'active',
        feeCharged: nextCharged,
        feePaid: nextPaid,
        discount,
        balance: Math.round((nextCharged - discount - nextPaid) * 100) / 100,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    await logAuditEvent({
      actor: params.actor,
      action: 'PROMOTE_STUDENTS',
      target: params.targetClass.name,
      details: `Promoted ${targets.length} students to ${params.targetClass.name}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

// ─── Payments & Pending Payment Requests ────────────────────────────────────
export async function fetchAllPayments(): Promise<Payment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(400)));
    return snap.docs
      .map((d) => d.data() as Payment)
      .sort((a, b) => (a.date < b.date ? 1 : b.receiptNumber.localeCompare(a.receiptNumber)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function fetchPaymentsByAdmissions(admissionNumbers: string[]): Promise<Payment[]> {
  const out: Payment[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'payments'), where('admissionNumber', '==', clean), limit(100)),
      );
      snap.docs.forEach((d) => out.push(d.data() as Payment));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'payments');
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function recordFeePayment(params: {
  student: Student;
  amount: number;
  date: string;
  method: PaymentMethod;
  reference: string;
  term: TermName;
  academicYear: string;
  recordedByUid: string;
  recordedByName: string;
  existingCount: number;
  actorEmail?: string;
}): Promise<Payment> {
  const {
    student,
    amount,
    date,
    method,
    reference,
    term,
    academicYear,
    recordedByUid,
    recordedByName,
    existingCount,
  } = params;
  const cleanAmount = Math.max(0.01, Math.round(amount * 100) / 100);
  const discount = Math.max(0, Number(student.discount) || 0);
  const newPaid = Math.round((student.feePaid + cleanAmount) * 100) / 100;
  const newBalance = Math.round((student.feeCharged - discount - newPaid) * 100) / 100;
  const payId = makeId('pay');
  const receiptNumber = `RCT-${academicYear}-${String(existingCount + 1).padStart(4, '0')}`;

  try {
    const batch = writeBatch(db);
    const paymentDoc = {
      id: payId,
      receiptNumber,
      studentId: student.id,
      admissionNumber: student.admissionNumber,
      studentName: student.fullName,
      classId: student.classId,
      className: student.className,
      amount: cleanAmount,
      date,
      method,
      term,
      academicYear,
      balanceAfter: newBalance,
      reference: reference.trim().slice(0, 80),
      recordedByUid,
      recordedByName: recordedByName.slice(0, 120),
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'payments', payId), paymentDoc);
    batch.update(doc(db, 'students', student.id), {
      feeCharged: student.feeCharged,
      discount,
      feePaid: newPaid,
      balance: newBalance,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAuditEvent({
      actor: { uid: recordedByUid, fullName: recordedByName, email: params.actorEmail || 'staff@school' },
      action: 'RECORD_PAYMENT',
      target: `${student.admissionNumber} (${receiptNumber})`,
      details: `${method} payment of $${cleanAmount.toFixed(2)} recorded. Balance after: $${newBalance.toFixed(2)}.`,
    });
    return paymentDoc as unknown as Payment;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'payments');
  }
}

export async function fetchAllPaymentRequests(): Promise<PaymentRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'paymentRequests'), limit(200)));
    return snap.docs
      .map((d) => d.data() as PaymentRequest)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentRequests');
  }
}

export async function fetchPaymentRequestsByAdmissions(
  admissionNumbers: string[],
): Promise<PaymentRequest[]> {
  const out: PaymentRequest[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'paymentRequests'), where('admissionNumber', '==', clean), limit(50)),
      );
      snap.docs.forEach((d) => out.push(d.data() as PaymentRequest));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'paymentRequests');
    }
  }
  return out.sort((a, b) => {
    const at = (a.createdAt as { seconds?: number })?.seconds || 0;
    const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
    return bt - at;
  });
}

export async function submitPaymentRequest(params: {
  student: Student;
  amount: number;
  method: PaymentMethod;
  reference: string;
  payerPhone?: string;
  term: TermName;
  academicYear: string;
  submittedBy: Pick<UserProfile, 'uid' | 'fullName'>;
}): Promise<void> {
  const id = makeId('prq');
  try {
    await setDoc(doc(db, 'paymentRequests', id), {
      id,
      studentId: params.student.id,
      admissionNumber: params.student.admissionNumber,
      studentName: params.student.fullName,
      classId: params.student.classId,
      className: params.student.className,
      amount: Math.max(0.01, Math.round(params.amount * 100) / 100),
      method: params.method,
      reference: params.reference.trim().slice(0, 80),
      payerPhone: (params.payerPhone || '').trim().slice(0, 40),
      term: params.term,
      academicYear: params.academicYear,
      status: 'pending',
      submittedByUid: params.submittedBy.uid,
      submittedByName: params.submittedBy.fullName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'paymentRequests');
  }
}

export async function verifyPaymentRequest(params: {
  request: PaymentRequest;
  student: Student;
  existingPayments: Payment[];
  verifier: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
}): Promise<Payment> {
  const { request, student, existingPayments, verifier } = params;
  const cleanRef = request.reference.trim().toLowerCase();
  if (
    cleanRef &&
    existingPayments.some((p) => (p.reference || '').trim().toLowerCase() === cleanRef)
  ) {
    throw new Error(`Duplicate reference "${request.reference}" already exists in the ledger.`);
  }

  const payment = await recordFeePayment({
    student,
    amount: request.amount,
    date: new Date().toISOString().slice(0, 10),
    method: request.method,
    reference: request.reference,
    term: request.term,
    academicYear: request.academicYear,
    recordedByUid: verifier.uid,
    recordedByName: verifier.fullName,
    existingCount: existingPayments.length,
    actorEmail: verifier.email,
  });

  await updateDoc(doc(db, 'paymentRequests', request.id), {
    status: 'verified',
    verifiedByName: verifier.fullName.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
  return payment;
}

export async function rejectPaymentRequest(
  reqId: string,
  reason: string,
  verifier: Pick<UserProfile, 'uid' | 'fullName' | 'email'>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'paymentRequests', reqId), {
      status: 'rejected',
      notes: reason.trim().slice(0, 300),
      verifiedByName: verifier.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      actor: verifier,
      action: 'REJECT_PAYMENT_REQUEST',
      target: reqId,
      details: reason.trim() || 'Rejected by finance office.',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `paymentRequests/${reqId}`);
  }
}

// ─── Attendance ─────────────────────────────────────────────────────────────
export async function fetchAttendanceByClass(classId: string): Promise<AttendanceRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'attendanceRecords'), where('classId', '==', classId), limit(400)),
    );
    return snap.docs.map((d) => d.data() as AttendanceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attendanceRecords');
  }
}

export async function fetchAttendanceByAdmissions(
  admissionNumbers: string[],
): Promise<AttendanceRecord[]> {
  const out: AttendanceRecord[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'attendanceRecords'), where('admissionNumber', '==', clean), limit(150)),
      );
      snap.docs.forEach((d) => out.push(d.data() as AttendanceRecord));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'attendanceRecords');
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function saveClassAttendance(params: {
  classId: string;
  className: string;
  date: string;
  term: TermName;
  entries: { student: Student; status: AttendanceStatus }[];
  recordedByUid: string;
  recordedByName: string;
}): Promise<void> {
  const { classId, className, date, term, entries, recordedByUid, recordedByName } = params;
  try {
    const batch = writeBatch(db);
    entries.forEach(({ student, status }) => {
      const recId = sanitizeId(`${date}_${student.id}`);
      batch.set(doc(db, 'attendanceRecords', recId), {
        id: recId,
        studentId: student.id,
        admissionNumber: student.admissionNumber,
        studentName: student.fullName,
        classId,
        className,
        date,
        status,
        term,
        recordedByUid,
        recordedByName: recordedByName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'attendanceRecords');
  }
}

// ─── Results & Report Summaries ─────────────────────────────────────────────
export async function fetchAllResults(): Promise<SubjectResult[]> {
  try {
    const snap = await getDocs(query(collection(db, 'results'), limit(500)));
    return snap.docs.map((d) => d.data() as SubjectResult);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'results');
  }
}

export async function fetchResultsByClass(classId: string): Promise<SubjectResult[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'results'), where('classId', '==', classId), limit(400)),
    );
    return snap.docs.map((d) => d.data() as SubjectResult);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'results');
  }
}

export async function fetchResultsByAdmissions(admissionNumbers: string[]): Promise<SubjectResult[]> {
  const out: SubjectResult[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'results'), where('admissionNumber', '==', clean), limit(100)),
      );
      snap.docs.forEach((d) => out.push(d.data() as SubjectResult));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'results');
    }
  }
  return out;
}

export async function fetchReportSummariesByClass(classId: string): Promise<ReportSummary[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'reportSummaries'), where('classId', '==', classId), limit(150)),
    );
    return snap.docs.map((d) => d.data() as ReportSummary);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reportSummaries');
  }
}

export async function fetchReportSummariesByAdmissions(
  admissionNumbers: string[],
): Promise<ReportSummary[]> {
  const out: ReportSummary[] = [];
  for (const adm of admissionNumbers) {
    const clean = adm.trim().toUpperCase();
    if (!clean) continue;
    try {
      const snap = await getDocs(
        query(collection(db, 'reportSummaries'), where('admissionNumber', '==', clean), limit(20)),
      );
      snap.docs.forEach((d) => out.push(d.data() as ReportSummary));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'reportSummaries');
    }
  }
  return out;
}

export async function saveSubjectMarksAndRecalculate(params: {
  classId: string;
  className: string;
  subject: string;
  term: TermName;
  academicYear: string;
  marks: { student: Student; test1: number; test2: number; exam: number; comment: string }[];
  existingClassResults: SubjectResult[];
  classStudents: Student[];
  existingSummaries: ReportSummary[];
  recordedByUid: string;
  recordedByName: string;
  gradingScale?: GradingScaleType;
}): Promise<void> {
  const {
    classId,
    className,
    subject,
    term,
    academicYear,
    marks,
    existingClassResults,
    classStudents,
    existingSummaries,
    recordedByUid,
    recordedByName,
    gradingScale = 'olevel',
  } = params;

  try {
    const batch = writeBatch(db);
    const updatedMap = new Map<string, SubjectResult>();
    existingClassResults
      .filter((r) => r.term === term && r.academicYear === academicYear)
      .forEach((r) => updatedMap.set(r.id, r));

    marks.forEach(({ student, test1, test2, exam, comment }) => {
      const total = calculateWeightedTotal(test1, test2, exam);
      const grade = calculateGrade(total, gradingScale);
      const resId = sanitizeId(`${student.id}_${term}_${academicYear}_${subject}`);
      const docData = {
        id: resId,
        studentId: student.id,
        admissionNumber: student.admissionNumber,
        studentName: student.fullName,
        classId,
        className,
        subject,
        term,
        academicYear,
        test1: Math.max(0, Math.min(100, Number(test1) || 0)),
        test2: Math.max(0, Math.min(100, Number(test2) || 0)),
        exam: Math.max(0, Math.min(100, Number(exam) || 0)),
        total,
        grade,
        teacherComment: comment.trim().slice(0, 240),
        recordedByUid,
        recordedByName: recordedByName.slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'results', resId), docData);
      updatedMap.set(resId, docData as unknown as SubjectResult);
    });

    const allResultsForTerm = Array.from(updatedMap.values());
    const studentAverages = classStudents.map((stu) => {
      const mine = allResultsForTerm.filter((r) => r.studentId === stu.id);
      const avg = mine.length > 0 ? Math.round(mine.reduce((a, b) => a + b.total, 0) / mine.length) : 0;
      return { stu, avg };
    });

    const ranked = [...studentAverages].sort((a, b) => b.avg - a.avg);
    const existingById = new Map(existingSummaries.map((s) => [s.id, s]));

    ranked.forEach((item, idx) => {
      const summaryId = sanitizeId(`${item.stu.id}_${term}_${academicYear}`);
      const prev = existingById.get(summaryId);
      const overallGrade = calculateGrade(item.avg, gradingScale);
      batch.set(doc(db, 'reportSummaries', summaryId), {
        id: summaryId,
        studentId: item.stu.id,
        admissionNumber: item.stu.admissionNumber,
        classId,
        term,
        academicYear,
        average: item.avg,
        overallGrade,
        classPosition: idx + 1,
        classSize: Math.max(1, ranked.length),
        teacherComment: prev?.teacherComment || getDefaultTeacherComment(item.avg),
        headComment: prev?.headComment || getDefaultHeadComment(item.avg),
        published: prev?.published ?? true,
        approvedBy: prev?.approvedBy || '',
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'results');
  }
}

export async function saveReportComments(
  summary: ReportSummary,
  teacherComment: string,
  headComment: string,
  published?: boolean,
  approvedBy?: string,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      teacherComment: teacherComment.trim().slice(0, 400),
      headComment: headComment.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    };
    if (typeof published === 'boolean') payload.published = published;
    if (typeof approvedBy === 'string') payload.approvedBy = approvedBy.slice(0, 120);
    await updateDoc(doc(db, 'reportSummaries', summary.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reportSummaries/${summary.id}`);
  }
}

export async function publishAllClassReports(
  summaries: ReportSummary[],
  approverName: string,
  published: boolean,
): Promise<void> {
  if (summaries.length === 0) return;
  try {
    const batch = writeBatch(db);
    summaries.forEach((s) => {
      batch.update(doc(db, 'reportSummaries', s.id), {
        published,
        approvedBy: approverName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'reportSummaries');
  }
}

// ─── Announcements ──────────────────────────────────────────────────────────
export async function fetchAnnouncements(
  roleOrIsParent: boolean | 'staff' | 'parent' | 'student',
): Promise<Announcement[]> {
  try {
    const mode =
      roleOrIsParent === true
        ? 'parent'
        : roleOrIsParent === false
          ? 'staff'
          : roleOrIsParent;
    const q =
      mode === 'parent'
        ? query(
            collection(db, 'announcements'),
            where('audience', 'in', ['all', 'class', 'balance']),
            limit(50),
          )
        : mode === 'student'
          ? query(
              collection(db, 'announcements'),
              where('audience', 'in', ['all', 'class']),
              limit(50),
            )
          : query(collection(db, 'announcements'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Announcement)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function createAnnouncement(params: {
  title: string;
  message: string;
  audience: AudienceType;
  targetClassId: string;
  targetClassName: string;
  authorUid: string;
  authorName: string;
}): Promise<void> {
  try {
    const id = makeId('ann');
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: params.title.trim().slice(0, 140),
      message: params.message.trim().slice(0, 1500),
      audience: params.audience,
      targetClassId: params.targetClassId.slice(0, 64),
      targetClassName: params.targetClassName.slice(0, 64),
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

// ─── Timetables ─────────────────────────────────────────────────────────────
export async function fetchTimetables(): Promise<Timetable[]> {
  try {
    const snap = await getDocs(query(collection(db, 'timetables'), limit(40)));
    return snap.docs.map((d) => d.data() as Timetable);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'timetables');
  }
}

export async function saveTimetable(tt: Omit<Timetable, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'timetables', tt.classId), {
      classId: tt.classId,
      className: tt.className,
      periods: tt.periods.slice(0, 12),
      schedule: tt.schedule,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `timetables/${tt.classId}`);
  }
}

// ─── Public Enquiries & Multi-Stage Admissions ─────────────────────────────
export async function submitEnquiry(params: {
  type: 'admission' | 'contact';
  fullName: string;
  parentFirstName?: string;
  parentSurname?: string;
  phone: string;
  email: string;
  address?: string;
  parentUid?: string;
  classApplied?: string;
  classId?: string;
  className?: string;
  formLevel?: string;
  studentName?: string;
  studentGender?: 'Male' | 'Female';
  studentDob?: string;
  selectedSubjects?: string[];
  message: string;
}): Promise<string> {
  try {
    const id = makeId('enq');
    const referenceNumber = `APP-${new Date().getFullYear()}-${Math.random()
      .toString(36)
      .slice(2, 7)
      .toUpperCase()}`;
    const payload: Record<string, unknown> = {
      id,
      referenceNumber,
      type: params.type,
      fullName: params.fullName.trim().slice(0, 120),
      phone: params.phone.trim().slice(0, 40),
      email: params.email.trim().slice(0, 160),
      classApplied: (params.classApplied || '').trim().slice(0, 64),
      studentName: (params.studentName || '').trim().slice(0, 120),
      message: params.message.trim().slice(0, 1500),
      status: 'new',
      createdAt: serverTimestamp(),
    };
    if (params.parentFirstName) payload.parentFirstName = params.parentFirstName.trim().slice(0, 64);
    if (params.parentSurname) payload.parentSurname = params.parentSurname.trim().slice(0, 64);
    if (params.address) payload.address = params.address.trim().slice(0, 240);
    if (params.parentUid) payload.parentUid = params.parentUid.slice(0, 128);
    if (params.classId) payload.classId = params.classId.slice(0, 64);
    if (params.className) payload.className = params.className.trim().slice(0, 64);
    if (params.formLevel) payload.formLevel = params.formLevel.trim().slice(0, 32);
    if (params.studentGender) payload.studentGender = params.studentGender;
    if (params.studentDob) payload.studentDob = params.studentDob.trim().slice(0, 20);
    if (params.selectedSubjects && params.selectedSubjects.length > 0) {
      payload.selectedSubjects = params.selectedSubjects
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (params.type === 'admission') {
      payload.approvalStage = 'teacher';
    }
    await setDoc(doc(db, 'enquiries', id), payload);
    return referenceNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'enquiries');
  }
}

export async function fetchEnquiries(): Promise<Enquiry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'enquiries'), limit(200)));
    return snap.docs
      .map((d) => d.data() as Enquiry)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

export async function fetchEnquiriesByParent(parentUid: string): Promise<Enquiry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'enquiries'), where('parentUid', '==', parentUid), limit(50)),
    );
    return snap.docs
      .map((d) => d.data() as Enquiry)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

export async function markEnquiryReviewed(id: string): Promise<void> {
  await updateEnquiryStatus(id, 'reviewed');
}

export async function updateEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  examScore?: number,
  adminNotes?: string,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { status };
    if (typeof examScore === 'number' && Number.isFinite(examScore)) {
      payload.examScore = Math.max(0, Math.min(100, examScore));
    }
    if (typeof adminNotes === 'string') {
      payload.adminNotes = adminNotes.trim().slice(0, 500);
    }
    await updateDoc(doc(db, 'enquiries', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${id}`);
  }
}

export async function approveEnrollmentByTeacher(params: {
  enquiry: Enquiry;
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  note?: string;
}): Promise<void> {
  const { enquiry, actor, note } = params;
  try {
    await updateDoc(doc(db, 'enquiries', enquiry.id), {
      status: 'teacher_accepted',
      approvalStage: 'headmaster',
      teacherApproval: {
        status: 'accepted',
        byUid: actor.uid,
        byName: actor.fullName.slice(0, 120),
        at: new Date().toISOString(),
        note: (note || '').trim().slice(0, 240),
      },
    });
    await logAuditEvent({
      actor,
      action: 'TEACHER_ACCEPT_ENROLMENT',
      target: enquiry.referenceNumber || enquiry.id,
      details: `Class teacher accepted ${enquiry.studentName || enquiry.fullName} for ${enquiry.className || enquiry.classApplied || 'class'}. Forwarded to Headmaster.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
  }
}

export async function approveEnrollmentByHeadmaster(params: {
  enquiry: Enquiry;
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  targetClass: SchoolClass;
  subjects: string[];
  note?: string;
}): Promise<void> {
  const { enquiry, actor, targetClass, subjects, note } = params;
  try {
    const cleanSubjects = Array.from(new Set(subjects.map((s) => s.trim()).filter(Boolean))).slice(0, 20);
    await updateDoc(doc(db, 'enquiries', enquiry.id), {
      status: 'headmaster_accepted',
      approvalStage: 'bursar',
      classId: targetClass.id,
      className: targetClass.name,
      classApplied: targetClass.name,
      formLevel: `Form ${targetClass.level}`,
      selectedSubjects: cleanSubjects,
      headmasterApproval: {
        status: 'accepted',
        byUid: actor.uid,
        byName: actor.fullName.slice(0, 120),
        at: new Date().toISOString(),
        note: (note || '').trim().slice(0, 240),
      },
    });
    await logAuditEvent({
      actor,
      action: 'HEADMASTER_ACCEPT_ENROLMENT',
      target: enquiry.referenceNumber || enquiry.id,
      details: `Headmaster accepted ${enquiry.studentName || enquiry.fullName} into ${targetClass.name} with ${cleanSubjects.length} subjects. Forwarded to Bursar.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
  }
}

export async function rejectEnrollmentStage(params: {
  enquiry: Enquiry;
  stage: 'teacher' | 'headmaster' | 'bursar';
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  reason: string;
}): Promise<void> {
  const { enquiry, stage, actor, reason } = params;
  const fieldMap = {
    teacher: 'teacherApproval',
    headmaster: 'headmasterApproval',
    bursar: 'bursarApproval',
  } as const;
  try {
    await updateDoc(doc(db, 'enquiries', enquiry.id), {
      status: 'rejected',
      approvalStage: 'rejected',
      [fieldMap[stage]]: {
        status: 'rejected',
        byUid: actor.uid,
        byName: actor.fullName.slice(0, 120),
        at: new Date().toISOString(),
        note: reason.trim().slice(0, 240),
      },
      adminNotes: reason.trim().slice(0, 500),
    });
    await logAuditEvent({
      actor,
      action: `${stage.toUpperCase()}_REJECT_ENROLMENT`,
      target: enquiry.referenceNumber || enquiry.id,
      details: reason.trim() || `Rejected at ${stage} stage.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
  }
}

export async function completeEnrollmentByBursar(params: {
  enquiry: Enquiry;
  actor: Pick<UserProfile, 'uid' | 'fullName' | 'email'>;
  school: SchoolSettings;
  targetClass: SchoolClass;
  subjects: string[];
  feeCharged: number;
  discount: number;
  initialPaid: number;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  existingStudentsCount: number;
  existingPaymentsCount: number;
  note?: string;
}): Promise<{ student: Student; admissionNumber: string; receiptNumber?: string }> {
  const {
    enquiry,
    actor,
    school,
    targetClass,
    subjects,
    feeCharged,
    discount,
    initialPaid,
    paymentMethod,
    paymentReference,
    existingStudentsCount,
    existingPaymentsCount,
    note,
  } = params;

  const cleanCharged = Math.max(0, Math.round(feeCharged * 100) / 100);
  const cleanDiscount = Math.max(0, Math.min(cleanCharged, Math.round(discount * 100) / 100));
  const cleanPaid = Math.max(0, Math.round(initialPaid * 100) / 100);
  const balance = Math.round((cleanCharged - cleanDiscount - cleanPaid) * 100) / 100;
  const cleanSubjects = Array.from(
    new Set((subjects.length > 0 ? subjects : targetClass.subjects).map((s) => s.trim()).filter(Boolean)),
  ).slice(0, 20);

  const studentId = makeId('stu');
  const uniqueSuffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  const admissionNumber = `ADM-${school.academicYear}-${String(existingStudentsCount + 1).padStart(3, '0')}-${uniqueSuffix}`;
  const today = new Date().toISOString().slice(0, 10);
  const studentName = (enquiry.studentName || enquiry.fullName).trim().slice(0, 120);
  const parentName = enquiry.fullName.trim().slice(0, 120);

  try {
    const batch = writeBatch(db);

    const studentDoc = {
      id: studentId,
      admissionNumber: sanitizeId(admissionNumber),
      fullName: studentName,
      classId: sanitizeId(targetClass.id),
      className: targetClass.name.trim().slice(0, 64),
      gender: enquiry.studentGender || 'Male',
      dob: (enquiry.studentDob || '2012-01-01').trim().slice(0, 20),
      parentName,
      parentPhone: (enquiry.phone || '').trim().slice(0, 40),
      parentEmail: (enquiry.email || '').trim().slice(0, 160),
      address: (enquiry.address || '').trim().slice(0, 240),
      subjects: cleanSubjects,
      feeCharged: cleanCharged,
      feePaid: cleanPaid,
      discount: cleanDiscount,
      balance,
      status: 'active' as StudentStatus,
      boardingType: 'Day' as const,
      house: '',
      medicalNotes: '',
      emergencyContact: (enquiry.phone || '').trim().slice(0, 120),
      disciplineNotes: '',
      photoUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'students', studentId), studentDoc);

    let receiptNumber: string | undefined;
    if (cleanPaid > 0) {
      const payId = makeId('pay');
      receiptNumber = `RCT-${school.academicYear}-${String(existingPaymentsCount + 1).padStart(4, '0')}`;
      batch.set(doc(db, 'payments', payId), {
        id: payId,
        receiptNumber,
        studentId,
        admissionNumber: studentDoc.admissionNumber,
        studentName,
        classId: studentDoc.classId,
        className: studentDoc.className,
        amount: cleanPaid,
        date: today,
        method: paymentMethod,
        term: school.currentTerm,
        academicYear: school.academicYear,
        balanceAfter: balance,
        reference: paymentReference.trim().slice(0, 80) || enquiry.referenceNumber || '',
        recordedByUid: actor.uid,
        recordedByName: actor.fullName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }

    // Generate initial attendance record so the student is live on the register immediately
    const attId = sanitizeId(`${today}_${studentId}`);
    batch.set(doc(db, 'attendanceRecords', attId), {
      id: attId,
      studentId,
      admissionNumber: studentDoc.admissionNumber,
      studentName,
      classId: studentDoc.classId,
      className: studentDoc.className,
      date: today,
      status: 'Present',
      term: school.currentTerm,
      recordedByUid: actor.uid,
      recordedByName: actor.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });

    // Initialize term report card draft summary so reports flow immediately
    const summaryId = sanitizeId(`${studentId}_${school.currentTerm}_${school.academicYear}`);
    batch.set(doc(db, 'reportSummaries', summaryId), {
      id: summaryId,
      studentId,
      admissionNumber: studentDoc.admissionNumber,
      classId: studentDoc.classId,
      term: school.currentTerm,
      academicYear: school.academicYear,
      average: 0,
      overallGrade: 'N/A',
      classPosition: 1,
      classSize: Math.max(1, existingStudentsCount + 1 > 500 ? 500 : 1),
      teacherComment: 'Newly enrolled — awaiting term subject assessments.',
      headComment: `Welcome to ${school.schoolName.slice(0, 80)}.`,
      published: false,
      approvedBy: '',
      updatedAt: serverTimestamp(),
    });

    // Update enquiry record to completed/enrolled
    batch.update(doc(db, 'enquiries', enquiry.id), {
      status: 'enrolled',
      approvalStage: 'completed',
      classId: targetClass.id,
      className: targetClass.name,
      formLevel: `Form ${targetClass.level}`,
      selectedSubjects: cleanSubjects,
      bursarApproval: {
        status: 'accepted',
        byUid: actor.uid,
        byName: actor.fullName.slice(0, 120),
        at: new Date().toISOString(),
        note: (note || '').trim().slice(0, 240),
      },
      enrolledStudentId: studentId,
      enrolledAdmissionNumber: studentDoc.admissionNumber,
      initialFeeAmount: cleanCharged,
      initialFeePaid: cleanPaid,
      feeBalance: balance,
      attendanceGenerated: true,
      reportInitialized: true,
    });

    await batch.commit();
    await logAuditEvent({
      actor,
      action: 'BURSAR_COMPLETE_ENROLMENT',
      target: studentDoc.admissionNumber,
      details: `Enrolled ${studentName} in ${targetClass.name}. Fees: $${cleanCharged.toFixed(2)} (Discount $${cleanDiscount.toFixed(2)}, Paid $${cleanPaid.toFixed(2)}, Balance $${balance.toFixed(2)}). Subjects (${cleanSubjects.length}), attendance & report draft initialized.`,
    });

    return {
      student: studentDoc as unknown as Student,
      admissionNumber: studentDoc.admissionNumber,
      receiptNumber,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'enquiries');
  }
}

export async function initializeClassTermReports(params: {
  classId: string;
  classStudents: Student[];
  existingResults: SubjectResult[];
  existingSummaries: ReportSummary[];
  term: TermName;
  academicYear: string;
  schoolName: string;
  gradingScale?: GradingScaleType;
}): Promise<number> {
  const {
    classId,
    classStudents,
    existingResults,
    existingSummaries,
    term,
    academicYear,
    schoolName,
    gradingScale = 'olevel',
  } = params;
  if (classStudents.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    const termResults = existingResults.filter((r) => r.term === term && r.academicYear === academicYear);
    const existingById = new Map(existingSummaries.map((s) => [s.id, s]));

    const ranked = classStudents
      .map((stu) => {
        const mine = termResults.filter((r) => r.studentId === stu.id);
        const avg = mine.length > 0 ? Math.round(mine.reduce((a, b) => a + b.total, 0) / mine.length) : 0;
        return { stu, avg, hasMarks: mine.length > 0 };
      })
      .sort((a, b) => b.avg - a.avg);

    ranked.forEach((item, idx) => {
      const summaryId = sanitizeId(`${item.stu.id}_${term}_${academicYear}`);
      const prev = existingById.get(summaryId);
      const overallGrade = item.hasMarks ? calculateGrade(item.avg, gradingScale) : 'N/A';
      batch.set(doc(db, 'reportSummaries', summaryId), {
        id: summaryId,
        studentId: item.stu.id,
        admissionNumber: item.stu.admissionNumber,
        classId,
        term,
        academicYear,
        average: item.avg,
        overallGrade,
        classPosition: idx + 1,
        classSize: Math.max(1, ranked.length),
        teacherComment:
          prev?.teacherComment ||
          (item.hasMarks
            ? getDefaultTeacherComment(item.avg)
            : 'Enrolled — awaiting term subject assessments.'),
        headComment:
          prev?.headComment ||
          (item.hasMarks
            ? getDefaultHeadComment(item.avg)
            : `Welcome to ${schoolName.slice(0, 80)}.`),
        published: prev?.published ?? false,
        approvedBy: prev?.approvedBy || '',
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return ranked.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'reportSummaries');
  }
}

// ─── Assignments / Homework / Lesson Plans ──────────────────────────────────
export async function fetchAssignments(): Promise<Assignment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'assignments'), limit(200)));
    return snap.docs
      .map((d) => d.data() as Assignment)
      .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assignments');
  }
}

export async function saveAssignment(
  item: Omit<Assignment, 'id' | 'createdAt'>,
): Promise<void> {
  try {
    const id = makeId('asg');
    await setDoc(doc(db, 'assignments', id), {
      id,
      classId: item.classId,
      className: item.className,
      subject: item.subject.trim().slice(0, 80),
      title: item.title.trim().slice(0, 140),
      description: item.description.trim().slice(0, 1500),
      dueDate: (item.dueDate || '').slice(0, 20),
      resourceUrl: (item.resourceUrl || '').trim().slice(0, 400),
      kind: item.kind,
      authorUid: item.authorUid,
      authorName: item.authorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'assignments');
  }
}

export async function deleteAssignment(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assignments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assignments/${id}`);
  }
}

// ─── Exam Schedules ─────────────────────────────────────────────────────────
export async function fetchExams(): Promise<ExamSchedule[]> {
  try {
    const snap = await getDocs(query(collection(db, 'exams'), limit(150)));
    return snap.docs
      .map((d) => d.data() as ExamSchedule)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function saveExam(item: Omit<ExamSchedule, 'id' | 'createdAt'>): Promise<void> {
  try {
    const id = makeId('exm');
    await setDoc(doc(db, 'exams', id), {
      id,
      classId: item.classId,
      className: item.className,
      subject: item.subject.trim().slice(0, 80),
      title: item.title.trim().slice(0, 140),
      date: item.date.slice(0, 20),
      time: item.time.trim().slice(0, 40),
      venue: item.venue.trim().slice(0, 80),
      term: item.term,
      academicYear: item.academicYear.slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'exams');
  }
}

export async function deleteExam(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'exams', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${id}`);
  }
}

// ─── School Events / Calendar ───────────────────────────────────────────────
export async function fetchEvents(): Promise<SchoolEvent[]> {
  try {
    const snap = await getDocs(query(collection(db, 'events'), limit(100)));
    return snap.docs
      .map((d) => d.data() as SchoolEvent)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch {
    return [];
  }
}

export async function saveEvent(item: Omit<SchoolEvent, 'id' | 'createdAt'>): Promise<void> {
  try {
    const id = makeId('evt');
    await setDoc(doc(db, 'events', id), {
      id,
      title: item.title.trim().slice(0, 140),
      description: item.description.trim().slice(0, 1000),
      date: item.date.slice(0, 20),
      category: item.category,
      location: (item.location || '').trim().slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'events');
  }
}

export async function deleteEvent(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${id}`);
  }
}

// ─── Library Management ─────────────────────────────────────────────────────
export async function fetchLibraryBooks(): Promise<LibraryBook[]> {
  try {
    const snap = await getDocs(query(collection(db, 'libraryBooks'), limit(250)));
    return snap.docs
      .map((d) => d.data() as LibraryBook)
      .sort((a, b) => a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'libraryBooks');
  }
}

export async function saveLibraryBook(
  book: Omit<LibraryBook, 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  try {
    const id = isNew ? makeId('bk') : sanitizeId(book.id);
    await setDoc(doc(db, 'libraryBooks', id), {
      id,
      title: book.title.trim().slice(0, 160),
      author: book.author.trim().slice(0, 120),
      isbn: (book.isbn || '').trim().slice(0, 40),
      category: book.category.trim().slice(0, 64),
      totalCopies: Math.max(0, Number(book.totalCopies) || 0),
      availableCopies: Math.max(0, Math.min(Number(book.totalCopies) || 0, Number(book.availableCopies) || 0)),
      borrowedByAdmission: (book.borrowedByAdmission || '').trim().toUpperCase().slice(0, 40),
      borrowedByName: (book.borrowedByName || '').trim().slice(0, 120),
      dueDate: (book.dueDate || '').trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'libraryBooks');
  }
}

export async function deleteLibraryBook(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'libraryBooks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `libraryBooks/${id}`);
  }
}

// ─── Inventory, Uniforms & Stationery ───────────────────────────────────────
export async function fetchInventoryItems(): Promise<InventoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'inventoryItems'), limit(200)));
    return snap.docs
      .map((d) => d.data() as InventoryItem)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventoryItems');
  }
}

export async function saveInventoryItem(
  item: Omit<InventoryItem, 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  try {
    const id = isNew ? makeId('inv') : sanitizeId(item.id);
    await setDoc(doc(db, 'inventoryItems', id), {
      id,
      name: item.name.trim().slice(0, 120),
      category: item.category,
      quantity: Math.max(0, Number(item.quantity) || 0),
      unitPriceUsd: Math.max(0, Number(item.unitPriceUsd) || 0),
      reorderLevel: Math.max(0, Number(item.reorderLevel) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventoryItems');
  }
}

export async function deleteInventoryItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inventoryItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventoryItems/${id}`);
  }
}

// ─── Parent ↔ Staff Direct Messaging ────────────────────────────────────────
export async function fetchMessagesForStaff(): Promise<DirectMessage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'messages'), limit(150)));
    return snap.docs
      .map((d) => d.data() as DirectMessage)
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'messages');
  }
}

export async function fetchMessagesForParent(
  uid: string,
  admissionNumbers: string[],
): Promise<DirectMessage[]> {
  const seen = new Map<string, DirectMessage>();
  try {
    const mineSnap = await getDocs(
      query(collection(db, 'messages'), where('senderUid', '==', uid), limit(80)),
    );
    mineSnap.docs.forEach((d) => seen.set(d.id, d.data() as DirectMessage));

    for (const adm of admissionNumbers) {
      const clean = adm.trim().toUpperCase();
      if (!clean) continue;
      const snap = await getDocs(
        query(collection(db, 'messages'), where('studentAdmissionNumber', '==', clean), limit(80)),
      );
      snap.docs.forEach((d) => seen.set(d.id, d.data() as DirectMessage));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'messages');
  }
  return Array.from(seen.values()).sort((a, b) => {
    const at = (a.createdAt as { seconds?: number })?.seconds || 0;
    const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
    return bt - at;
  });
}

export async function sendDirectMessage(
  msg: Omit<DirectMessage, 'id' | 'createdAt'>,
): Promise<void> {
  try {
    const id = makeId('msg');
    await setDoc(doc(db, 'messages', id), {
      id,
      senderUid: msg.senderUid,
      senderName: msg.senderName.slice(0, 120),
      senderRole: msg.senderRole,
      recipientRole: msg.recipientRole,
      studentAdmissionNumber: (msg.studentAdmissionNumber || '').trim().toUpperCase().slice(0, 40),
      subject: msg.subject.trim().slice(0, 140),
      body: msg.body.trim().slice(0, 1500),
      readByStaff: msg.senderRole !== 'parent',
      readByParent: msg.senderRole === 'parent',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'messages');
  }
}

export async function markMessageRead(id: string, by: 'staff' | 'parent'): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'messages', id),
      by === 'staff' ? { readByStaff: true } : { readByParent: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `messages/${id}`);
  }
}

// ─── Full School JSON Backup Export ─────────────────────────────────────────
export async function exportSchoolBackupSnapshot(schoolName: string): Promise<void> {
  const [settings, classes, teachers, students, payments, enquiries, events, libraryBooks, inventoryItems] =
    await Promise.all([
      fetchSchoolSettings(),
      fetchClasses(),
      fetchTeachers(),
      fetchAllStudents(),
      fetchAllPayments(),
      fetchEnquiries(),
      fetchEvents(),
      fetchLibraryBooks(),
      fetchInventoryItems(),
    ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    schoolName,
    settings,
    classes,
    teachers,
    students,
    payments,
    enquiries,
    events,
    libraryBooks,
    inventoryItems,
  };

  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
  link.href = url;
  link.download = `${safeName}_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
