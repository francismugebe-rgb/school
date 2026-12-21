import { GradingScaleType } from '../types';

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function calculateWeightedTotal(test1: number, test2: number, exam: number): number {
  const t1 = Math.max(0, Math.min(100, Number(test1) || 0));
  const t2 = Math.max(0, Math.min(100, Number(test2) || 0));
  const ex = Math.max(0, Math.min(100, Number(exam) || 0));
  // Weighted: Test 1 (20%) + Test 2 (20%) + Exam (60%) = 100%
  return Math.round(t1 * 0.2 + t2 * 0.2 + ex * 0.6);
}

export function calculateGrade(score: number, scale: GradingScaleType = 'olevel'): string {
  if (scale === 'alevel') {
    if (score >= 75) return 'A';
    if (score >= 65) return 'B';
    if (score >= 55) return 'C';
    if (score >= 45) return 'D';
    if (score >= 38) return 'E';
    if (score >= 30) return 'O';
    return 'F';
  }
  // Standard ZIMSEC O-Level grading
  if (score >= 75) return 'A';
  if (score >= 65) return 'B';
  if (score >= 50) return 'C';
  if (score >= 40) return 'D';
  if (score >= 30) return 'E';
  return 'U';
}

export function getGradeLabel(grade: string): string {
  switch (grade) {
    case 'A':
      return 'Distinction';
    case 'B':
      return 'Merit';
    case 'C':
      return 'Credit / Pass';
    case 'D':
      return 'Marginal Pass';
    case 'E':
      return 'Weak Pass';
    case 'O':
      return 'Subsidiary Pass';
    default:
      return 'Needs Improvement';
  }
}

export function getDefaultTeacherComment(average: number): string {
  if (average >= 75) return 'Outstanding effort and mastery across subjects. Keep aiming high.';
  if (average >= 65) return 'Very good progress this term. Consistent revision will achieve distinctions.';
  if (average >= 50) return 'Satisfactory performance. Greater focus on exam technique is encouraged.';
  if (average >= 40) return 'Shows potential but needs more consistent study and homework completion.';
  return 'Requires extra attention and closer supervision in key subjects next term.';
}

export function getDefaultHeadComment(average: number): string {
  if (average >= 75) return 'An exemplary term result. Well done to the student and family.';
  if (average >= 65) return 'Commendable work. Keep up the discipline and school spirit.';
  if (average >= 50) return 'A steady result. Aim higher next term with dedicated preparation.';
  return 'We recommend a parent-teacher consultation to support academic recovery.';
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64);
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('0')) {
    return `263${digits.slice(1)}`;
  }
  if (digits.startsWith('263')) {
    return digits;
  }
  return digits.length >= 9 ? digits : `263${digits}`;
}

export function buildWhatsAppReminderUrl(
  parentPhone: string,
  studentName: string,
  balance: number,
  schoolName: string,
): string {
  const formattedBalance = Number(Math.max(0, balance)).toFixed(2);
  const message = `Dear Parent, ${studentName} balance is $${formattedBalance} for this term at ${schoolName}. Please pay via EcoCash. Thank you.`;
  const cleanPhone = normalizePhoneForWhatsApp(parentPhone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function ordinalSuffix(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}
