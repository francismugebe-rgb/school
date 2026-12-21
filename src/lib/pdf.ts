import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Enquiry,
  Payment,
  ReportSummary,
  SchoolSettings,
  Student,
  SubjectResult,
} from '../types';
import { formatUsd, getGradeLabel, ordinalSuffix } from './grading';

const CREST_GREEN: [number, number, number] = [0, 122, 51];
const ACCENT_GOLD: [number, number, number] = [198, 155, 51];
const LIGHT_SAGE: [number, number, number] = [243, 250, 245];
const INK_DARK: [number, number, number] = [17, 36, 25];
const INK_MUTED: [number, number, number] = [69, 95, 80];

function drawFifcCrestVector(doc: jsPDF, x: number, y: number, size: number): void {
  const s = size;
  // White rounded shield box
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, s, s, s * 0.1, s * 0.1, 'F');
  // Gold shield border
  doc.setDrawColor(...ACCENT_GOLD);
  doc.setLineWidth(Math.max(0.4, s * 0.04));
  doc.roundedRect(x + s * 0.18, y + s * 0.1, s * 0.64, s * 0.66, s * 0.1, s * 0.1, 'S');
  // Green cross
  doc.setFillColor(...CREST_GREEN);
  doc.rect(x + s * 0.47, y + s * 0.12, s * 0.06, s * 0.62, 'F');
  doc.rect(x + s * 0.2, y + s * 0.4, s * 0.6, s * 0.055, 'F');
  // F I / F C letters
  doc.setTextColor(...CREST_GREEN);
  doc.setFont('times', 'bold');
  doc.setFontSize(Math.max(4, s * 0.62));
  doc.text('F', x + s * 0.34, y + s * 0.34, { align: 'center' });
  doc.text('I', x + s * 0.65, y + s * 0.34, { align: 'center' });
  doc.text('F', x + s * 0.34, y + s * 0.64, { align: 'center' });
  doc.text('C', x + s * 0.65, y + s * 0.64, { align: 'center' });
  // Green KAIZEN ribbon
  doc.setFillColor(...CREST_GREEN);
  doc.roundedRect(x + s * 0.12, y + s * 0.78, s * 0.76, s * 0.16, s * 0.04, s * 0.04, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(Math.max(2.6, s * 0.31));
  doc.text('KAIZEN', x + s * 0.5, y + s * 0.895, { align: 'center' });
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 200;
    canvas.height = img.naturalHeight || 200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    return null;
  }
}

async function drawLetterhead(doc: jsPDF, school: SchoolSettings, documentTitle: string): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top forest green banner
  doc.setFillColor(...CREST_GREEN);
  doc.rect(0, 0, pageWidth, 34, 'F');
  // Gold bottom stripe
  doc.setFillColor(...ACCENT_GOLD);
  doc.rect(0, 34, pageWidth, 2, 'F');

  // Logo container
  const useVector = !school.logoUrl || school.logoUrl === 'fifc-crest' || school.logoUrl.includes('school_crest_logo');
  const logoData = useVector ? null : await loadImageAsDataUrl(school.logoUrl);
  if (logoData) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(14, 5, 24, 24, 2, 2, 'F');
    doc.addImage(logoData, 'JPEG', 15.5, 6.5, 21, 21);
  } else {
    drawFifcCrestVector(doc, 14, 5, 24);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(school.schoolName, 44, 15);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9.5);
  doc.setTextColor(245, 232, 194);
  doc.text(`"${school.motto}"`, 44, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(225, 238, 231);
  doc.text(`${school.address || school.city}  |  Tel: ${school.phone}  |  ${school.email}`, 44, 28);

  // Document title bar
  doc.setTextColor(...CREST_GREEN);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(documentTitle, 14, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK_MUTED);
  doc.text(`${school.currentTerm} ${school.academicYear}`, pageWidth - 14, 46, { align: 'right' });

  doc.setDrawColor(218, 229, 223);
  doc.line(14, 49.5, pageWidth - 14, 49.5);

  return 56;
}

export async function downloadFeeReceiptPdf(
  school: SchoolSettings,
  payment: Payment,
  student?: Student | null,
  action: 'download' | 'print' = 'download',
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawLetterhead(doc, school, 'OFFICIAL FEE RECEIPT');

  // Receipt meta box
  doc.setFillColor(...LIGHT_SAGE);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK_MUTED);
  doc.text('RECEIPT NUMBER', 19, y + 7);
  doc.text('PAYMENT DATE', 80, y + 7);
  doc.text('PAYMENT METHOD', 130, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...CREST_GREEN);
  doc.text(payment.receiptNumber, 19, y + 14.5);
  doc.setTextColor(...INK_DARK);
  doc.text(payment.date, 80, y + 14.5);
  doc.text(payment.method, 130, y + 14.5);

  if (payment.reference) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK_MUTED);
    doc.text(`Ref: ${payment.reference}`, 130, y + 20);
  }

  y += 32;

  // Student info
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3.5, textColor: INK_DARK, lineColor: [220, 230, 224] },
    headStyles: { fillColor: CREST_GREEN, textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Student Details', 'Payment Summary (USD)']],
    body: [
      [
        `Name: ${payment.studentName}\nAdmission No: ${payment.admissionNumber}\nClass: ${payment.className}\nParent: ${student?.parentName || 'Parent/Guardian'}`,
        `Amount Paid Now: ${formatUsd(payment.amount)}\nTerm Fees Charged: ${student ? formatUsd(student.feeCharged) : '-'}\nTotal Paid to Date: ${student ? formatUsd(student.feePaid) : '-'}\nBalance Remaining: ${formatUsd(payment.balanceAfter)}`,
      ],
    ],
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 38;

  // Highlight paid banner
  doc.setFillColor(247, 238, 214);
  doc.roundedRect(14, finalY + 6, pageWidth - 28, 13, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...CREST_GREEN);
  doc.text(`RECEIVED WITH THANKS: ${formatUsd(payment.amount)}`, 19, finalY + 14.2);
  doc.setTextColor(124, 86, 7);
  doc.text(`BALANCE DUE: ${formatUsd(Math.max(0, payment.balanceAfter))}`, pageWidth - 19, finalY + 14.2, {
    align: 'right',
  });

  // Footer signatures
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Received by: ${payment.recordedByName}`, 14, finalY + 29);
  doc.text(`EcoCash: ${school.ecocashNumber} (${school.ecocashMerchant})`, pageWidth - 14, finalY + 29, {
    align: 'right',
  });

  if (action === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    const link = document.createElement('a');
    link.href = String(blobUrl);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  } else {
    doc.save(`Receipt_${payment.receiptNumber}_${payment.admissionNumber}.pdf`);
  }
}

export async function downloadFeeStatementPdf(
  school: SchoolSettings,
  student: Student,
  payments: Payment[],
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawLetterhead(doc, school, 'PARENT FEE STATEMENT');

  // Student Details Block
  doc.setFillColor(...LIGHT_SAGE);
  doc.roundedRect(14, y, pageWidth - 28, 28, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...CREST_GREEN);
  doc.text(student.fullName, 19, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK_DARK);
  doc.text(`Admission Number: ${student.admissionNumber}`, 19, y + 15);
  doc.text(`Class: ${student.className}`, 19, y + 21.5);

  doc.text(`Parent/Guardian: ${student.parentName}`, pageWidth / 2, y + 8);
  doc.text(`Phone: ${student.parentPhone}`, pageWidth / 2, y + 15);
  doc.text(`Email: ${student.parentEmail}`, pageWidth / 2, y + 21.5);

  y += 35;

  // Balance Summary Row
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    headStyles: { fillColor: CREST_GREEN, textColor: [255, 255, 255], halign: 'center' },
    bodyStyles: { halign: 'center', fontStyle: 'bold', fontSize: 11, textColor: INK_DARK },
    head: [['Fees Charged (USD)', 'Total Paid (USD)', 'Balance Remaining (USD)', 'Account Status']],
    body: [
      [
        formatUsd(student.feeCharged),
        formatUsd(student.feePaid),
        formatUsd(Math.max(0, student.balance)),
        student.balance <= 0 ? 'PAID IN FULL' : 'BALANCE OWING',
      ],
    ],
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 22) + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...CREST_GREEN);
  doc.text('Payment History', 14, y);
  y += 4;

  const sortedPayments = [...payments].sort((a, b) => (a.date < b.date ? 1 : -1));
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: 'striped',
    headStyles: { fillColor: CREST_GREEN, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: INK_DARK },
    head: [['Date', 'Receipt No.', 'Term', 'Method', 'Reference', 'Amount Paid', 'Balance After']],
    body:
      sortedPayments.length > 0
        ? sortedPayments.map((p) => [
            p.date,
            p.receiptNumber,
            p.term,
            p.method,
            p.reference || '-',
            formatUsd(p.amount),
            formatUsd(Math.max(0, p.balanceAfter)),
          ])
        : [['No payments recorded yet for this student.', '', '', '', '', '', '']],
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 30) + 14;

  // Payment instructions
  doc.setFillColor(247, 238, 214);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(124, 86, 7);
  doc.text('How to Pay School Fees', 19, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK_DARK);
  doc.text(`EcoCash: ${school.ecocashNumber} (${school.ecocashMerchant})`, 19, y + 13.5);
  doc.text(`Bank Transfer: ${school.bankDetails}`, 19, y + 19.5);

  doc.save(`Fee_Statement_${student.admissionNumber}_${student.fullName.replace(/\s+/g, '_')}.pdf`);
}

export async function downloadReportCardPdf(
  school: SchoolSettings,
  student: Student,
  summary: ReportSummary | null,
  results: SubjectResult[],
  attendanceStats: { present: number; absent: number; late: number },
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawLetterhead(doc, school, 'END OF TERM ACADEMIC REPORT CARD');

  // Student info & photo placeholder
  doc.setFillColor(...LIGHT_SAGE);
  doc.roundedRect(14, y, pageWidth - 62, 34, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...CREST_GREEN);
  doc.text(student.fullName, 19, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK_DARK);
  doc.text(`Admission No: ${student.admissionNumber}`, 19, y + 16);
  doc.text(`Class: ${student.className}`, 19, y + 22);
  doc.text(`Gender: ${student.gender}   |   DOB: ${student.dob}`, 19, y + 28);

  doc.text(`Term: ${school.currentTerm} ${school.academicYear}`, 95, y + 16);
  doc.text(
    school.rankingsEnabled === false
      ? `Overall Grade: ${summary?.overallGrade || '-'}`
      : `Class Position: ${summary ? `${ordinalSuffix(summary.classPosition)} of ${summary.classSize}` : '-'}`,
    95,
    y + 22,
  );
  doc.text(
    `Attendance: ${attendanceStats.present} Present · ${attendanceStats.absent} Absent · ${attendanceStats.late} Late`,
    95,
    y + 28,
  );

  // Student Photo Placeholder Box
  doc.setDrawColor(...ACCENT_GOLD);
  doc.setLineWidth(0.5);
  doc.rect(pageWidth - 42, y, 28, 34);
  doc.setFontSize(7.5);
  doc.setTextColor(...INK_MUTED);
  doc.text('STUDENT', pageWidth - 28, y + 15.5, { align: 'center' });
  doc.text('PHOTO', pageWidth - 28, y + 20, { align: 'center' });

  y += 42;

  const sortedResults = [...results].sort((a, b) => a.subject.localeCompare(b.subject));
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    headStyles: { fillColor: CREST_GREEN, textColor: [255, 255, 255], fontSize: 9, halign: 'center' },
    bodyStyles: { fontSize: 9, textColor: INK_DARK },
    columnStyles: {
      0: { cellWidth: 46, halign: 'left' },
      1: { halign: 'center', cellWidth: 18 },
      2: { halign: 'center', cellWidth: 18 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
      5: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
      6: { halign: 'left' },
    },
    head: [['Subject', 'Test 1\n(20%)', 'Test 2\n(20%)', 'Exam\n(60%)', 'Total\n(%)', 'Grade', 'Teacher Remark']],
    body:
      sortedResults.length > 0
        ? sortedResults.map((r) => [
            r.subject,
            String(r.test1),
            String(r.test2),
            String(r.exam),
            String(r.total),
            r.grade,
            r.teacherComment || getGradeLabel(r.grade),
          ])
        : [['No subject marks recorded yet.', '-', '-', '-', '-', '-', '']],
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 50) + 8;

  // Overall Summary Bar
  doc.setFillColor(247, 238, 214);
  doc.roundedRect(14, y, pageWidth - 28, 16, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...CREST_GREEN);
  doc.text(`Overall Average: ${summary ? `${summary.average}%` : '-'}`, 20, y + 10);
  doc.text(`Overall Grade: ${summary ? `${summary.overallGrade} (${getGradeLabel(summary.overallGrade)})` : '-'}`, 85, y + 10);
  doc.setTextColor(124, 86, 7);
  doc.text(
    `Position: ${summary ? `${ordinalSuffix(summary.classPosition)} / ${summary.classSize}` : '-'}`,
    pageWidth - 20,
    y + 10,
    { align: 'right' },
  );

  y += 24;

  // Comments Boxes
  doc.setDrawColor(210, 224, 217);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...CREST_GREEN);
  doc.text("Class Teacher's Comment:", 18, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK_DARK);
  const tComment = doc.splitTextToSize(
    summary?.teacherComment || 'Consistent effort encouraged across all learning areas.',
    pageWidth - 36,
  );
  doc.text(tComment, 18, y + 13.5);

  y += 30;
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...CREST_GREEN);
  doc.text("Headmaster's Comment:", 18, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK_DARK);
  const hComment = doc.splitTextToSize(
    summary?.headComment || 'Keep upholding excellence, discipline, and service to the community.',
    pageWidth - 36,
  );
  doc.text(hComment, 18, y + 13.5);

  y += 34;

  // Signature lines
  doc.setDrawColor(140, 155, 148);
  doc.line(14, y, 74, y);
  doc.line(pageWidth - 74, y, pageWidth - 14, y);
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_MUTED);
  doc.text('Class Teacher Signature', 14, y + 5);
  doc.text(`${school.headmasterName || 'Headmaster'} Signature & Stamp`, pageWidth - 74, y + 5);

  // Grading key
  doc.setFontSize(7.5);
  doc.text(
    school.gradingScale === 'alevel'
      ? 'A-Level Grading Key: A (75–100%)  ·  B (65–74%)  ·  C (55–64%)  ·  D (45–54%)  ·  E (38–44%)  ·  O (30–37%)  ·  F (<30%)'
      : 'O-Level Grading Key: A (75–100% Distinction)  ·  B (65–74% Merit)  ·  C (50–64% Credit)  ·  D (40–49% Pass)  ·  E (30–39% Weak)  ·  U (<30%)',
    pageWidth / 2,
    285,
    { align: 'center' },
  );

  doc.save(`Report_Card_${student.admissionNumber}_${school.currentTerm.replace(/\s+/g, '')}.pdf`);
}

export async function downloadStudentIdCardPdf(
  school: SchoolSettings,
  student: Student,
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: [85.6, 54], orientation: 'landscape' });
  const w = 85.6;
  const h = 54;

  // Card background & header
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, w, h, 'F');
  doc.setFillColor(...CREST_GREEN);
  doc.rect(0, 0, w, 14, 'F');
  doc.setFillColor(...ACCENT_GOLD);
  doc.rect(0, 14, w, 1.4, 'F');

  const useVector = !school.logoUrl || school.logoUrl === 'fifc-crest' || school.logoUrl.includes('school_crest_logo');
  const logoData = useVector ? null : await loadImageAsDataUrl(school.logoUrl);
  if (logoData) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(3.5, 2.2, 9.5, 9.5, 1.2, 1.2, 'F');
    doc.addImage(logoData, 'JPEG', 4, 2.7, 8.5, 8.5);
  } else {
    drawFifcCrestVector(doc, 3.5, 2.2, 9.5);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text(school.schoolName.toUpperCase(), 15, 6.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.4);
  doc.setTextColor(235, 216, 162);
  doc.text(`OFFICIAL STUDENT ID CARD · ${school.academicYear}`, 15, 10.6);

  // Photo box
  doc.setDrawColor(...ACCENT_GOLD);
  doc.setLineWidth(0.4);
  doc.setFillColor(...LIGHT_SAGE);
  doc.roundedRect(4.5, 18.5, 19, 23, 1.5, 1.5, 'FD');
  const initials = student.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...CREST_GREEN);
  doc.text(initials || 'ST', 14, 31.8, { align: 'center' });

  // Student info
  doc.setTextColor(...CREST_GREEN);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(student.fullName.slice(0, 26), 27, 22.5);

  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...INK_DARK);
  doc.text(`Admission No: ${student.admissionNumber}`, 27, 27.5);
  doc.text(`Class: ${student.className}  ·  ${student.boardingType || 'Day'}`, 27, 32);
  doc.text(`DOB: ${student.dob}  ·  ${student.gender}`, 27, 36.5);
  if (student.house) doc.text(`House: ${student.house}`, 27, 41);

  // Footer strip
  doc.setFillColor(...LIGHT_SAGE);
  doc.rect(0, 45.5, w, 8.5, 'F');
  doc.setFontSize(5.4);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Emergency: ${student.emergencyContact || student.parentPhone || school.phone}`, 4.5, 50.8);
  doc.text(school.phone, w - 4.5, 50.8, { align: 'right' });

  doc.save(`ID_Card_${student.admissionNumber}.pdf`);
}

export async function downloadAdmissionLetterPdf(
  school: SchoolSettings,
  enquiry: Enquiry,
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawLetterhead(doc, school, 'PROVISIONAL OFFER OF ADMISSION');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK_DARK);
  doc.text(`Date: ${new Date().toISOString().slice(0, 10)}`, 14, y);
  doc.text(`Reference: ${enquiry.referenceNumber || enquiry.id}`, pageWidth - 14, y, {
    align: 'right',
  });
  y += 12;

  doc.setFont('helvetica', 'bold');
  doc.text(`Dear ${enquiry.fullName},`, 14, y);
  y += 9;

  doc.setFont('helvetica', 'normal');
  const body = [
    `We are pleased to inform you that the application for ${enquiry.studentName || enquiry.fullName} to join ${school.schoolName} in ${enquiry.classApplied || 'the requested class'} for the ${school.academicYear} academic year has been APPROVED.`,
    `To secure this place, please visit our Admissions Office in ${school.city} with the certified birth certificate, latest school report, two passport-size photographs, and proof of deposit payment.`,
    `Fee payments may be made via EcoCash (${school.ecocashNumber} - ${school.ecocashMerchant}) or Bank Transfer (${school.bankDetails}).`,
    `We look forward to welcoming you into the ${school.schoolName} community where we uphold "${school.motto}".`,
  ];

  for (const para of body) {
    const lines = doc.splitTextToSize(para, pageWidth - 28);
    doc.text(lines, 14, y);
    y += lines.length * 6 + 6;
  }

  y += 10;
  doc.setDrawColor(140, 155, 148);
  doc.line(14, y, 78, y);
  doc.setFont('helvetica', 'bold');
  doc.text(school.headmasterName || 'Headmaster', 14, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK_MUTED);
  doc.text(`${school.schoolName} · ${school.city}`, 14, y + 11);

  doc.save(`Admission_Letter_${enquiry.referenceNumber || enquiry.id}.pdf`);
}

export async function downloadCertificatePdf(
  school: SchoolSettings,
  student: Student,
  title = 'CERTIFICATE OF ACHIEVEMENT',
  subtitle = 'For commendable academic dedication, character, and school spirit',
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Elegant double green/gold border
  doc.setDrawColor(...CREST_GREEN);
  doc.setLineWidth(4);
  doc.rect(10, 10, w - 20, h - 20);
  doc.setDrawColor(...ACCENT_GOLD);
  doc.setLineWidth(1.2);
  doc.rect(15, 15, w - 30, h - 30);

  const useVector = !school.logoUrl || school.logoUrl === 'fifc-crest' || school.logoUrl.includes('school_crest_logo');
  const logoData = useVector ? null : await loadImageAsDataUrl(school.logoUrl);
  if (logoData) {
    doc.addImage(logoData, 'JPEG', w / 2 - 14, 24, 28, 28);
  } else {
    drawFifcCrestVector(doc, w / 2 - 14, 24, 28);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...CREST_GREEN);
  doc.text(school.schoolName.toUpperCase(), w / 2, 64, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10.5);
  doc.setTextColor(124, 86, 7);
  doc.text(`"${school.motto}" · ${school.city}`, w / 2, 71, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...CREST_GREEN);
  doc.text(title, w / 2, 92, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...INK_MUTED);
  doc.text('This certificate is proudly awarded to', w / 2, 108, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...INK_DARK);
  doc.text(student.fullName, w / 2, 124, { align: 'center' });

  doc.setDrawColor(...ACCENT_GOLD);
  doc.setLineWidth(0.7);
  doc.line(w / 2 - 65, 128, w / 2 + 65, 128);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...INK_DARK);
  doc.text(`${student.className}  ·  Admission No: ${student.admissionNumber}`, w / 2, 138, {
    align: 'center',
  });
  const lines = doc.splitTextToSize(subtitle, w - 90);
  doc.text(lines, w / 2, 148, { align: 'center' });

  // Signatures
  doc.setDrawColor(140, 155, 148);
  doc.line(42, 174, 106, 174);
  doc.line(w - 106, 174, w - 42, 174);
  doc.setFontSize(10);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Issued: ${new Date().toISOString().slice(0, 10)}`, 74, 180, { align: 'center' });
  doc.text(`${school.headmasterName || 'Headmaster'}`, w - 74, 180, { align: 'center' });

  doc.save(`Certificate_${student.admissionNumber}.pdf`);
}

