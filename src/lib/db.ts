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
  AttendanceRecord,
  AttendanceStatus,
  AudienceType,
  Enquiry,
  Payment,
  PaymentMethod,
  ReportSummary,
  SchoolClass,
  SchoolSettings,
  Student,
  SubjectResult,
  Teacher,
  TermName,
  Timetable,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateGrade,
  calculateWeightedTotal,
  getDefaultHeadComment,
  getDefaultTeacherComment,
  sanitizeId,
} from './grading';
import { DEFAULT_SCHOOL_SETTINGS } from './defaults';

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── School Settings ────────────────────────────────────────────────────────
export async function fetchSchoolSettings(): Promise<SchoolSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'school'));
    if (snap.exists()) {
      return { ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as SchoolSettings) };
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
      bankDetails: settings.bankDetails.trim().slice(0, 240),
      currentTerm: settings.currentTerm,
      academicYear: settings.academicYear.trim().slice(0, 10),
      headmasterName: settings.headmasterName.trim().slice(0, 100),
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
    const snap = await getDocs(query(collection(db, 'users'), limit(300)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.role.localeCompare(b.role) || a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function createUserProfile(profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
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
    if (profile.admissionNumber) {
      payload.admissionNumber = profile.admissionNumber.trim().toUpperCase().slice(0, 40);
    }
    if (profile.assignedClassId) payload.assignedClassId = profile.assignedClassId.slice(0, 64);
    if (profile.assignedClassName) payload.assignedClassName = profile.assignedClassName.slice(0, 64);
    if (profile.subject) payload.subject = profile.subject.slice(0, 80);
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
    await setDoc(doc(db, 'classes', id), {
      id,
      name: cls.name.trim().slice(0, 64),
      level: Math.max(1, Math.min(6, Number(cls.level) || 1)),
      stream: (cls.stream || 'A').trim().slice(0, 32),
      termFeeUsd: Math.max(0, Number(cls.termFeeUsd) || 0),
      classTeacherId: (cls.classTeacherId || '').slice(0, 64),
      classTeacherName: (cls.classTeacherName || '').slice(0, 120),
      subjects: cls.subjects.map((s) => s.trim()).filter(Boolean).slice(0, 20),
      updatedAt: serverTimestamp(),
    });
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
    const snap = await getDocs(query(collection(db, 'students'), limit(300)));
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
  },
  isNew: boolean,
): Promise<string> {
  try {
    const id = isNew ? makeId('stu') : sanitizeId(data.id!);
    const feeCharged = Math.max(0, Number(data.feeCharged) || 0);
    const feePaid = Math.max(0, Number(data.feePaid) || 0);
    const balance = feeCharged - feePaid;

    if (isNew) {
      await setDoc(doc(db, 'students', id), {
        id,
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
        balance,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'students', id), {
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
        balance,
        updatedAt: serverTimestamp(),
      });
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

export async function syncClassFeeToStudents(classId: string, newFeeUsd: number, students: Student[]): Promise<void> {
  const target = students.filter((s) => s.classId === classId);
  if (target.length === 0) return;
  try {
    const batch = writeBatch(db);
    target.forEach((s) => {
      batch.update(doc(db, 'students', s.id), {
        feeCharged: newFeeUsd,
        balance: newFeeUsd - s.feePaid,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

// ─── Payments ───────────────────────────────────────────────────────────────
export async function fetchAllPayments(): Promise<Payment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(300)));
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
}): Promise<Payment> {
  const { student, amount, date, method, reference, term, academicYear, recordedByUid, recordedByName, existingCount } = params;
  const cleanAmount = Math.max(0.01, Math.round(amount * 100) / 100);
  const newPaid = Math.round((student.feePaid + cleanAmount) * 100) / 100;
  const newBalance = Math.round((student.feeCharged - newPaid) * 100) / 100;
  const payId = makeId('pay');
  const receiptNumber = `RCT-${academicYear}-${String(existingCount + 1).padStart(3, '0')}`;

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
      feePaid: newPaid,
      balance: newBalance,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return paymentDoc as unknown as Payment;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'payments');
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

export async function fetchAttendanceByAdmissions(admissionNumbers: string[]): Promise<AttendanceRecord[]> {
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

export async function fetchReportSummariesByAdmissions(admissionNumbers: string[]): Promise<ReportSummary[]> {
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
  } = params;

  try {
    const batch = writeBatch(db);
    const updatedMap = new Map<string, SubjectResult>();
    existingClassResults
      .filter((r) => r.term === term && r.academicYear === academicYear)
      .forEach((r) => updatedMap.set(r.id, r));

    marks.forEach(({ student, test1, test2, exam, comment }) => {
      const total = calculateWeightedTotal(test1, test2, exam);
      const grade = calculateGrade(total);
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

    // Recompute class averages & positions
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
      const overallGrade = calculateGrade(item.avg);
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
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'results');
  }
}

export async function saveReportComments(summary: ReportSummary, teacherComment: string, headComment: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'reportSummaries', summary.id), {
      teacherComment: teacherComment.trim().slice(0, 400),
      headComment: headComment.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reportSummaries/${summary.id}`);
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
    const snap = await getDocs(query(collection(db, 'timetables'), limit(30)));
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

// ─── Public Enquiries ───────────────────────────────────────────────────────
export async function submitEnquiry(params: {
  type: 'admission' | 'contact';
  fullName: string;
  phone: string;
  email: string;
  classApplied?: string;
  studentName?: string;
  message: string;
}): Promise<void> {
  try {
    const id = makeId('enq');
    await setDoc(doc(db, 'enquiries', id), {
      id,
      type: params.type,
      fullName: params.fullName.trim().slice(0, 120),
      phone: params.phone.trim().slice(0, 40),
      email: params.email.trim().slice(0, 160),
      classApplied: (params.classApplied || '').trim().slice(0, 64),
      studentName: (params.studentName || '').trim().slice(0, 120),
      message: params.message.trim().slice(0, 1500),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'enquiries');
  }
}

export async function fetchEnquiries(): Promise<Enquiry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'enquiries'), limit(100)));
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
  try {
    await updateDoc(doc(db, 'enquiries', id), { status: 'reviewed' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${id}`);
  }
}
