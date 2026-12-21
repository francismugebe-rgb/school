import { SchoolSettings, UserRole } from '../types';
import { SCHOOL_ASSETS } from './assets';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'Emerald Crest College',
  motto: 'Knowledge, Integrity & Service',
  city: 'Harare, Zimbabwe',
  address: '14 Borrowdale Road, Mount Pleasant, Harare',
  phone: '+263 242 701 482',
  email: 'info@emeraldcrest.ac.zw',
  ecocashNumber: '0772 418 905',
  ecocashMerchant: 'Emerald Crest College',
  innbucksNumber: '',
  onemoneyNumber: '',
  bankDetails: 'CBZ Bank · Account 02421988410018 · Borrowdale Branch',
  currentTerm: 'Term 1',
  academicYear: '2026',
  headmasterName: 'Headmaster',
  gradingScale: 'olevel',
  rankingsEnabled: true,
  welcomeTitle: 'Raising tomorrow’s leaders with discipline and care',
  welcomeMessage:
    'Welcome to Emerald Crest College in Harare. We nurture academic excellence from Form 1 to Form 6 alongside strong character, modern science laboratories, and vibrant sport in a safe green campus.',
  aboutText:
    'Located in Harare, Emerald Crest College prepares learners for ZIMSEC and Cambridge examinations through focused classes, qualified teachers, and close partnership with every family. Our values of Knowledge, Integrity, and Service guide daily life in classrooms, laboratories, and on the sports field.',
  admissionsText:
    'Applications for Form 1 to Form 6 are open throughout the year. Bring a certified birth certificate, latest school report, and two passport photos to our Admissions Office, or send an online enrolment request below.',
  logoUrl: SCHOOL_ASSETS.logo,
};

export const BOOTSTRAPPED_ADMIN_EMAIL = 'francismugebe@gmail.com';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  headmaster: 'Headmaster',
  bursar: 'Bursar',
  accountant: 'Accountant',
  secretary: 'Secretary',
  teacher: 'Teacher',
  librarian: 'Librarian',
  parent: 'Parent',
  student: 'Student',
};

export const FINANCE_ROLES: UserRole[] = ['admin', 'bursar', 'accountant'];
export const STAFF_ROLES: UserRole[] = [
  'admin',
  'headmaster',
  'bursar',
  'accountant',
  'secretary',
  'teacher',
  'librarian',
];
