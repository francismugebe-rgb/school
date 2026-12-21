import * as XLSX from 'xlsx';
import { Payment, Student } from '../types';

export function exportStudentsToExcel(students: Student[], schoolName: string): void {
  const rows = students.map((s) => ({
    'Admission Number': s.admissionNumber,
    'Full Name': s.fullName,
    Class: s.className,
    Status: s.status || 'active',
    Gender: s.gender,
    'Date of Birth': s.dob,
    Boarding: s.boardingType || 'Day',
    House: s.house || '',
    'Parent Name': s.parentName,
    'Parent Phone': s.parentPhone,
    'Parent Email': s.parentEmail,
    'Emergency Contact': s.emergencyContact || '',
    'Medical Notes': s.medicalNotes || '',
    'Fees Charged (USD)': s.feeCharged,
    'Discount (USD)': s.discount || 0,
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
    'Discount (USD)': s.discount || 0,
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

export function downloadStudentImportTemplate(): void {
  const sampleRows = [
    {
      'Admission Number': 'ADM-2026-101',
      'Full Name': 'Full Student Name',
      Class: 'Form 1A',
      Gender: 'Female',
      'Date of Birth': '2012-04-15',
      'Parent Name': 'Parent Full Name',
      'Parent Phone': '+263 772 000 000',
      'Parent Email': 'parent@example.co.zw',
      Boarding: 'Day',
      House: '',
      'Medical Notes': '',
      'Discount (USD)': 0,
    },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sampleRows), 'ImportTemplate');
  XLSX.writeFile(workbook, 'Student_Import_Template.xlsx');
}

export interface ImportedStudentRow {
  admissionNumber: string;
  fullName: string;
  className: string;
  gender: 'Male' | 'Female';
  dob: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  boardingType: 'Day' | 'Boarding';
  house: string;
  medicalNotes: string;
  discount: number;
}

export async function parseStudentsFromExcel(file: File): Promise<ImportedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName]);
  const results: ImportedStudentRow[] = [];

  for (const r of rawRows) {
    const admissionNumber = String(r['Admission Number'] || r.admissionNumber || '').trim().toUpperCase();
    const fullName = String(r['Full Name'] || r.fullName || '').trim();
    if (!admissionNumber || !fullName) continue;
    const rawGender = String(r.Gender || r.gender || 'Male').trim().toLowerCase();
    const rawBoarding = String(r.Boarding || r.boardingType || 'Day').trim().toLowerCase();
    const parsedDiscount = Number(r['Discount (USD)'] ?? r.Discount ?? r.discount ?? 0);

    results.push({
      admissionNumber,
      fullName,
      className: String(r.Class || r.className || '').trim(),
      gender: rawGender.startsWith('f') ? 'Female' : 'Male',
      dob: String(r['Date of Birth'] || r.dob || '2012-01-01').trim().slice(0, 20),
      parentName: String(r['Parent Name'] || r.parentName || 'Parent/Guardian').trim(),
      parentPhone: String(r['Parent Phone'] || r.parentPhone || '').trim(),
      parentEmail: String(r['Parent Email'] || r.parentEmail || '').trim(),
      boardingType: rawBoarding.startsWith('b') ? 'Boarding' : 'Day',
      house: String(r.House || r.house || '').trim(),
      medicalNotes: String(r['Medical Notes'] || r.medicalNotes || '').trim(),
      discount: Number.isFinite(parsedDiscount) && parsedDiscount > 0 ? parsedDiscount : 0,
    });
  }

  return results;
}
