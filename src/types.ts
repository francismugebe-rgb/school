export type UserRole = 'admin' | 'bursar' | 'teacher' | 'parent' | 'student';
export type TermName = 'Term 1' | 'Term 2' | 'Term 3';
export type PaymentMethod = 'Cash' | 'EcoCash' | 'Bank' | 'Paynow';
export type AttendanceStatus = 'Present' | 'Absent' | 'Late';
export type AudienceType = 'all' | 'class' | 'balance';

export interface SchoolSettings {
  schoolName: string;
  motto: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  ecocashNumber: string;
  ecocashMerchant: string;
  bankDetails: string;
  currentTerm: TermName;
  academicYear: string;
  headmasterName: string;
  welcomeTitle: string;
  welcomeMessage: string;
  aboutText: string;
  admissionsText: string;
  logoUrl: string;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  admissionNumber?: string;
  childAdmissionNumbers: string[];
  assignedClassId?: string;
  assignedClassName?: string;
  subject?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: number;
  stream?: string;
  termFeeUsd: number;
  classTeacherId?: string;
  classTeacherName?: string;
  subjects: string[];
  updatedAt?: unknown;
}

export interface Teacher {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  assignedClassId: string;
  assignedClassName: string;
  qualification?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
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
  feePaid: number;
  balance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  receiptNumber: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  classId: string;
  className: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  term: TermName;
  academicYear: string;
  balanceAfter: number;
  reference?: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  classId: string;
  className: string;
  date: string;
  status: AttendanceStatus;
  term: TermName;
  recordedByUid: string;
  recordedByName: string;
  updatedAt?: unknown;
}

export interface SubjectResult {
  id: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  classId: string;
  className: string;
  subject: string;
  term: TermName;
  academicYear: string;
  test1: number;
  test2: number;
  exam: number;
  total: number;
  grade: string;
  teacherComment?: string;
  recordedByUid: string;
  recordedByName: string;
  updatedAt?: unknown;
}

export interface ReportSummary {
  id: string;
  studentId: string;
  admissionNumber: string;
  classId: string;
  term: TermName;
  academicYear: string;
  average: number;
  overallGrade: string;
  classPosition: number;
  classSize: number;
  teacherComment: string;
  headComment: string;
  updatedAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  audience: AudienceType;
  targetClassId?: string;
  targetClassName?: string;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
}

export interface Timetable {
  classId: string;
  className: string;
  periods: string[];
  schedule: Record<string, string[]>;
  updatedAt?: unknown;
}

export interface Enquiry {
  id: string;
  type: 'admission' | 'contact';
  fullName: string;
  phone: string;
  email: string;
  classApplied?: string;
  studentName?: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt?: unknown;
}
