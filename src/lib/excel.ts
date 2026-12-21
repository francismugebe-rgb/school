import * as XLSX from 'xlsx';
import { Payment, Student } from '../types';

export function exportStudentsToExcel(students: Student[], schoolName: string): void {
  const rows = students.map((s) => ({
    'Admission Number': s.admissionNumber,
    'Full Name': s.fullName,
    Class: s.className,
    Gender: s.gender,
    'Date of Birth': s.dob,
    'Parent Name': s.parentName,
    'Parent Phone': s.parentPhone,
    'Parent Email': s.parentEmail,
    'Fees Charged (USD)': s.feeCharged,
    'Fees Paid (USD)': s.feePaid,
    'Balance (USD)': Math.max(0, s.balance),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');

  const safeName = schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(workbook, `${safeName}_Students.xlsx`);
}

export function exportFeesReportToExcel(
  students: Student[],
  payments: Payment[],
  schoolName: string,
): void {
  const studentSummary = students.map((s) => ({
    'Admission Number': s.admissionNumber,
    'Student Name': s.fullName,
    Class: s.className,
    'Parent Name': s.parentName,
    'Parent Phone': s.parentPhone,
    'Charged (USD)': s.feeCharged,
    'Paid (USD)': s.feePaid,
    'Balance (USD)': Math.max(0, s.balance),
    Status: s.balance <= 0 ? 'Paid' : s.feePaid > 0 ? 'Partial' : 'Unpaid',
  }));

  const paymentRows = payments.map((p) => ({
    'Receipt Number': p.receiptNumber,
    Date: p.date,
    'Admission Number': p.admissionNumber,
    'Student Name': p.studentName,
    Class: p.className,
    Term: p.term,
    Method: p.method,
    Reference: p.reference || '',
    'Amount Paid (USD)': p.amount,
    'Balance After (USD)': Math.max(0, p.balanceAfter),
    'Recorded By': p.recordedByName,
  }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(studentSummary), 'Fee Balances');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(paymentRows), 'Payments Ledger');

  const safeName = schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(workbook, `${safeName}_Fees_Report.xlsx`);
}
