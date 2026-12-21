import { SchoolSettings, UserRole } from '../types';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'Forward In Faith Christian College',
  motto: 'Kaizen — Forward in Faith',
  city: 'Harare, Zimbabwe',
  address: 'Harare, Zimbabwe',
  phone: '+263 77 268 4963',
  email: 'info@fifc.ac.zw',
  ecocashNumber: '077 268 4963',
  ecocashMerchant: 'Forward In Faith Christian College',
  innbucksNumber: '',
  onemoneyNumber: '',
  bankDetails: 'Contact Bursar Office (+263 77 268 4963) for banking details',
  currentTerm: 'Term 1',
  academicYear: '2026',
  headmasterName: 'Headmaster',
  gradingScale: 'olevel',
  rankingsEnabled: true,
  welcomeTitle: 'Forward In Faith Christian College — Excellence through Kaizen',
  welcomeMessage:
    'Welcome to Forward In Faith Christian College. Grounded in Christian faith and the spirit of Kaizen (continuous improvement), we nurture academic excellence from Form 1 to Form 6 alongside strong character, discipline, and servant leadership.',
  aboutText:
    'Forward In Faith Christian College prepares learners for ZIMSEC and Cambridge examinations through dedicated teaching, small focused classes, Christian values, and close partnership with every family. Inspired by our motto "Kaizen — Forward in Faith", we pursue continuous growth in academics, faith, and character.',
  admissionsText:
    'Applications for Form 1 to Form 6 are open throughout the year. Office hours are Monday – Friday, 8:00 AM – 4:00 PM. Submit your online enrolment below for Class Teacher, Headmaster, and Bursar review, or call +263 77 268 4963.',
  logoUrl: 'fifc-crest',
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
