export type UserRole =
  | 'admin'
  | 'headmaster'
  | 'bursar'
  | 'accountant'
  | 'secretary'
  | 'teacher'
  | 'librarian'
  | 'parent'
  | 'student';

export type TermName = 'Term 1' | 'Term 2' | 'Term 3';
export type PaymentMethod = 'Cash' | 'EcoCash' | 'Innbucks' | 'OneMoney' | 'Bank' | 'Paynow' | 'Card';
export type AttendanceStatus = 'Present' | 'Absent' | 'Late';
export type AudienceType = 'all' | 'class' | 'balance';
export type GradingScaleType = 'olevel' | 'alevel';
export type StudentStatus = 'active' | 'promoted' | 'transferred' | 'withdrawn' | 'graduated';
export type EnquiryStatus =
  | 'new'
  | 'reviewing'
  | 'teacher_accepted'
  | 'headmaster_accepted'
  | 'bursar_accepted'
  | 'waiting_list'
  | 'approved'
  | 'rejected'
  | 'enrolled'
  | 'reviewed';

export type ApprovalStage = 'teacher' | 'headmaster' | 'bursar' | 'completed' | 'rejected';

export interface ApprovalDecision {
  status: 'pending' | 'accepted' | 'rejected';
  byUid: string;
  byName: string;
  at: string;
  note?: string;
}

export interface FeeBreakdown {
  tuition: number;
  levy: number;
  transport: number;
  boarding: number;
  uniform: number;
  other: number;
}

export interface SchoolSettings {
  schoolName: string;
  motto: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  ecocashNumber: string;
  ecocashMerchant: string;
  innbucksNumber?: string;
  onemoneyNumber?: string;
  bankDetails: string;
  currentTerm: TermName;
  academicYear: string;
  headmasterName: string;
  gradingScale?: GradingScaleType;
  rankingsEnabled?: boolean;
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
  firstName?: string;
  surname?: string;
  email: string;
  phone: string;
  address?: string;
  role: UserRole;
  admissionNumber?: string;
  childAdmissionNumbers: string[];
  assignedClassId?: string;
  assignedClassName?: string;
  subject?: string;
  department?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: number;
  stream?: string;
  termFeeUsd: number;
  feeBreakdown?: FeeBreakdown;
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

export interface PaymentRequest {
  id: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  classId: string;
  className: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  payerPhone?: string;
  term: TermName;
  academicYear: string;
  status: 'pending' | 'verified' | 'rejected';
  notes?: string;
  submittedByUid: string;
  submittedByName: string;
  verifiedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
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
  published?: boolean;
  approvedBy?: string;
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
  referenceNumber?: string;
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
  status: EnquiryStatus;
  approvalStage?: ApprovalStage;
  teacherApproval?: ApprovalDecision;
  headmasterApproval?: ApprovalDecision;
  bursarApproval?: ApprovalDecision;
  enrolledStudentId?: string;
  enrolledAdmissionNumber?: string;
  initialFeeAmount?: number;
  initialFeePaid?: number;
  feeBalance?: number;
  attendanceGenerated?: boolean;
  reportInitialized?: boolean;
  examScore?: number;
  adminNotes?: string;
  createdAt?: unknown;
}

export interface Assignment {
  id: string;
  classId: string;
  className: string;
  subject: string;
  title: string;
  description: string;
  dueDate: string;
  resourceUrl?: string;
  kind: 'homework' | 'material' | 'lesson_plan';
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
}

export interface ExamSchedule {
  id: string;
  classId: string;
  className: string;
  subject: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  term: TermName;
  academicYear: string;
  createdAt?: unknown;
}

export interface SchoolEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  category: 'academic' | 'sports' | 'meeting' | 'holiday' | 'emergency';
  location?: string;
  createdAt?: unknown;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  isbn?: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  borrowedByAdmission?: string;
  borrowedByName?: string;
  dueDate?: string;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'uniform' | 'stationery' | 'equipment' | 'sport' | 'other';
  quantity: number;
  unitPriceUsd: number;
  reorderLevel: number;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  recipientRole: 'staff' | 'parent';
  studentAdmissionNumber?: string;
  subject: string;
  body: string;
  readByStaff?: boolean;
  readByParent?: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt?: unknown;
}
