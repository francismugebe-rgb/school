import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileText,
  GraduationCap,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  approveEnrollmentByHeadmaster,
  approveEnrollmentByTeacher,
  completeEnrollmentByBursar,
  rejectEnrollmentStage,
} from '../lib/db';
import { formatUsd } from '../lib/grading';
import { downloadAdmissionLetterPdf } from '../lib/pdf';
import {
  Enquiry,
  PaymentMethod,
  SchoolClass,
  SchoolSettings,
  UserProfile,
} from '../types';

export function getEnquiryStage(enq: Enquiry): 'teacher' | 'headmaster' | 'bursar' | 'completed' | 'rejected' {
  if (enq.approvalStage) return enq.approvalStage;
  if (enq.status === 'enrolled' || enq.status === 'bursar_accepted') return 'completed';
  if (enq.status === 'rejected') return 'rejected';
  if (enq.status === 'headmaster_accepted' || enq.status === 'approved') return 'bursar';
  if (enq.status === 'teacher_accepted') return 'headmaster';
  return 'teacher';
}

interface EnrollmentPipelinePanelProps {
  school: SchoolSettings;
  user: UserProfile;
  classes: SchoolClass[];
  enquiries: Enquiry[];
  existingStudentsCount: number;
  existingPaymentsCount: number;
  onRefresh: () => Promise<void> | void;
  onToast: (msg: string) => void;
  onJumpToAcademic?: (tab: 'attendance' | 'marks' | 'reports') => void;
}

export function EnrollmentPipelinePanel({
  school,
  user,
  classes,
  enquiries,
  existingStudentsCount,
  existingPaymentsCount,
  onRefresh,
  onToast,
  onJumpToAcademic,
}: EnrollmentPipelinePanelProps) {
  const [filter, setFilter] = useState<'action' | 'all' | 'enrolled' | 'rejected' | 'contact'>('action');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal state for Headmaster acceptance (confirm class & subjects)
  const [headModal, setHeadModal] = useState<Enquiry | null>(null);
  const [headClassId, setHeadClassId] = useState('');
  const [headSubjectsText, setHeadSubjectsText] = useState('');
  const [headNote, setHeadNote] = useState('');

  // Modal state for Bursar acceptance (update fees, deposit, subjects, generate attendance & report)
  const [bursarModal, setBursarModal] = useState<Enquiry | null>(null);
  const [bursarClassId, setBursarClassId] = useState('');
  const [bursarFeeCharged, setBursarFeeCharged] = useState('');
  const [bursarDiscount, setBursarDiscount] = useState('0');
  const [bursarInitialPaid, setBursarInitialPaid] = useState('0');
  const [bursarMethod, setBursarMethod] = useState<PaymentMethod>('EcoCash');
  const [bursarRef, setBursarRef] = useState('');
  const [bursarSubjectsText, setBursarSubjectsText] = useState('');
  const [bursarNote, setBursarNote] = useState('');

  // Reject modal
  const [rejectModal, setRejectModal] = useState<{ enq: Enquiry; stage: 'teacher' | 'headmaster' | 'bursar' } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Teacher quick note modal
  const [teacherModal, setTeacherModal] = useState<Enquiry | null>(null);
  const [teacherNote, setTeacherNote] = useState('');

  const isTeacher = user.role === 'teacher';
  const isHeadmaster = user.role === 'headmaster';
  const isBursar = user.role === 'bursar' || user.role === 'accountant';
  const isAdmin = user.role === 'admin';

  const canActTeacher = (enq: Enquiry) =>
    getEnquiryStage(enq) === 'teacher' && (isTeacher || isAdmin);

  const canActHeadmaster = (enq: Enquiry) =>
    getEnquiryStage(enq) === 'headmaster' && (isHeadmaster || isAdmin);

  const canActBursar = (enq: Enquiry) =>
    getEnquiryStage(enq) === 'bursar' && (isBursar || isAdmin);

  const admissionItems = useMemo(() => {
    return enquiries.filter((e) => {
      if (e.type !== 'admission') return false;
      if (isTeacher && user.assignedClassId && e.classId && e.classId !== user.assignedClassId) {
        // Still allow teachers to see unassigned or matching class applications
        return e.className?.toLowerCase() === (user.assignedClassName || '').toLowerCase();
      }
      return true;
    });
  }, [enquiries, isTeacher, user.assignedClassId, user.assignedClassName]);

  const myQueueCount = useMemo(
    () => admissionItems.filter((e) => canActTeacher(e) || canActHeadmaster(e) || canActBursar(e)).length,
    [admissionItems, user.role],
  );

  const filtered = useMemo(() => {
    if (filter === 'contact') return enquiries.filter((e) => e.type === 'contact');
    if (filter === 'enrolled') return admissionItems.filter((e) => getEnquiryStage(e) === 'completed');
    if (filter === 'rejected') return admissionItems.filter((e) => getEnquiryStage(e) === 'rejected');
    if (filter === 'action') {
      return admissionItems.filter(
        (e) => canActTeacher(e) || canActHeadmaster(e) || canActBursar(e),
      );
    }
    return admissionItems;
  }, [enquiries, admissionItems, filter, user.role]);

  const findMatchedClass = (enq: Enquiry) => {
    return (
      classes.find((c) => enq.classId && c.id === enq.classId) ||
      classes.find((c) => c.name.toLowerCase() === (enq.className || enq.classApplied || '').toLowerCase()) ||
      classes[0] ||
      null
    );
  };

  const openHeadmasterModal = (enq: Enquiry) => {
    const cls = findMatchedClass(enq);
    setHeadModal(enq);
    setHeadClassId(cls?.id || '');
    const subs =
      enq.selectedSubjects && enq.selectedSubjects.length > 0
        ? enq.selectedSubjects
        : cls?.subjects || [];
    setHeadSubjectsText(subs.join(', '));
    setHeadNote('');
  };

  const openBursarModal = (enq: Enquiry) => {
    const cls = findMatchedClass(enq);
    setBursarModal(enq);
    setBursarClassId(cls?.id || '');
    setBursarFeeCharged(String(cls?.termFeeUsd ?? 0));
    setBursarDiscount('0');
    setBursarInitialPaid('0');
    setBursarMethod('EcoCash');
    setBursarRef(enq.referenceNumber || '');
    const subs =
      enq.selectedSubjects && enq.selectedSubjects.length > 0
        ? enq.selectedSubjects
        : cls?.subjects || [];
    setBursarSubjectsText(subs.join(', '));
    setBursarNote('');
  };

  const handleTeacherAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherModal) return;
    setBusyId(teacherModal.id);
    try {
      await approveEnrollmentByTeacher({
        enquiry: teacherModal,
        actor: user,
        note: teacherNote,
      });
      setTeacherModal(null);
      setTeacherNote('');
      await onRefresh();
      onToast(`Class Teacher accepted ${teacherModal.studentName || teacherModal.fullName}. Forwarded to Headmaster.`);
    } catch (err) {
      onToast(`Error: ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleHeadmasterAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headModal) return;
    const targetClass = classes.find((c) => c.id === headClassId) || classes[0];
    if (!targetClass) {
      onToast('Please create a class first under Teachers & Classes.');
      return;
    }
    const subjects = headSubjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setBusyId(headModal.id);
    try {
      await approveEnrollmentByHeadmaster({
        enquiry: headModal,
        actor: user,
        targetClass,
        subjects: subjects.length > 0 ? subjects : targetClass.subjects,
        note: headNote,
      });
      setHeadModal(null);
      await onRefresh();
      onToast(`Headmaster accepted ${headModal.studentName || headModal.fullName} into ${targetClass.name}. Forwarded to Bursar.`);
    } catch (err) {
      onToast(`Error: ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBursarComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bursarModal) return;
    const targetClass = classes.find((c) => c.id === bursarClassId) || classes[0];
    if (!targetClass) {
      onToast('Please create a class first before completing enrolment.');
      return;
    }
    const subjects = bursarSubjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setBusyId(bursarModal.id);
    try {
      const res = await completeEnrollmentByBursar({
        enquiry: bursarModal,
        actor: user,
        school,
        targetClass,
        subjects: subjects.length > 0 ? subjects : targetClass.subjects,
        feeCharged: Number(bursarFeeCharged) || 0,
        discount: Number(bursarDiscount) || 0,
        initialPaid: Number(bursarInitialPaid) || 0,
        paymentMethod: bursarMethod,
        paymentReference: bursarRef,
        existingStudentsCount,
        existingPaymentsCount,
        note: bursarNote,
      });
      setBursarModal(null);
      await onRefresh();
      onToast(
        `Enrolment Complete! ${res.admissionNumber} created with fees, subjects, attendance register entry & term report draft.${
          res.receiptNumber ? ` Receipt ${res.receiptNumber} issued.` : ''
        }`,
      );
    } catch (err) {
      onToast(`Error: ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;
    setBusyId(rejectModal.enq.id);
    try {
      await rejectEnrollmentStage({
        enquiry: rejectModal.enq,
        stage: rejectModal.stage,
        actor: user,
        reason: rejectReason,
      });
      setRejectModal(null);
      setRejectReason('');
      await onRefresh();
      onToast(`Application rejected at ${rejectModal.stage} stage.`);
    } catch (err) {
      onToast(`Error: ${(err as Error).message}`);
    } finally {
      setBusyId(null);
    }
  };

  const renderStepChip = (
    label: string,
    state: 'done' | 'current' | 'waiting' | 'rejected',
    detail?: string,
  ) => {
    const styles =
      state === 'done'
        ? 'bg-[#E5F1EA] text-[#0F5132] border-[#BBD6C6]'
        : state === 'current'
          ? 'bg-[#FCF8EE] text-[#7C5607] border-[#E5C97B] ring-1 ring-[#C9972C]/30'
          : state === 'rejected'
            ? 'bg-red-50 text-red-700 border-red-200'
            : 'bg-[#F4F7F5] dark:bg-[#0D1E17] text-[#6B8077] border-[#DDE8E2] dark:border-[#244336]';

    return (
      <div className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold leading-tight ${styles}`}>
        <div className="flex items-center gap-1">
          {state === 'done' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
          {state === 'rejected' && <XCircle className="w-3 h-3 shrink-0" />}
          <span>{label}</span>
        </div>
        {detail && <p className="text-[10px] opacity-80 mt-0.5 truncate max-w-[140px]">{detail}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
            Enrolment Approval Workflow
          </h1>
          <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
            Parent Enrols → Class Teacher Accepts → Headmaster Accepts → Bursar Updates Fees → Subjects, Attendance &amp; Report Ready
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg w-fit overflow-x-auto max-w-full">
          {(
            [
              ['action', `My Queue (${myQueueCount})`],
              ['all', `All (${admissionItems.length})`],
              ['enrolled', 'Enrolled'],
              ['rejected', 'Rejected'],
              ['contact', 'Messages'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                filter === id
                  ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                  : 'text-[#4F635B] dark:text-[#9EB8AA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Stage summary KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Awaiting Class Teacher',
            count: admissionItems.filter((e) => getEnquiryStage(e) === 'teacher').length,
            icon: <UserCheck className="w-4 h-4 text-[#0F5132]" />,
          },
          {
            label: 'Awaiting Headmaster',
            count: admissionItems.filter((e) => getEnquiryStage(e) === 'headmaster').length,
            icon: <ShieldCheck className="w-4 h-4 text-[#996B0C]" />,
          },
          {
            label: 'Awaiting Bursar & Fees',
            count: admissionItems.filter((e) => getEnquiryStage(e) === 'bursar').length,
            icon: <DollarSign className="w-4 h-4 text-[#0F5132]" />,
          },
          {
            label: 'Enrolled & Active',
            count: admissionItems.filter((e) => getEnquiryStage(e) === 'completed').length,
            icon: <GraduationCap className="w-4 h-4 text-[#0F5132]" />,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-4"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#4F635B] dark:text-[#9EB8AA]">
              <span>{card.label}</span>
              {card.icon}
            </div>
            <p className="text-2xl font-bold text-[#0B3D2E] dark:text-white mt-1.5 tabular-nums">
              {card.count}
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((enq) => {
          const stage = getEnquiryStage(enq);
          const isAdmission = enq.type === 'admission';
          const clsName = enq.className || enq.classApplied || enq.formLevel || 'Class TBC';
          const tState =
            enq.teacherApproval?.status === 'accepted'
              ? 'done'
              : enq.teacherApproval?.status === 'rejected'
                ? 'rejected'
                : stage === 'teacher'
                  ? 'current'
                  : 'waiting';
          const hState =
            enq.headmasterApproval?.status === 'accepted'
              ? 'done'
              : enq.headmasterApproval?.status === 'rejected'
                ? 'rejected'
                : stage === 'headmaster'
                  ? 'current'
                  : 'waiting';
          const bState =
            enq.bursarApproval?.status === 'accepted' || stage === 'completed'
              ? 'done'
              : enq.bursarApproval?.status === 'rejected'
                ? 'rejected'
                : stage === 'bursar'
                  ? 'current'
                  : 'waiting';

          return (
            <div
              key={enq.id}
              className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-[#0B3D2E] dark:text-white">
                      {isAdmission ? enq.studentName || enq.fullName : enq.fullName}
                    </h3>
                    {enq.referenceNumber && (
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#E5F1EA] text-[#0F5132] font-semibold">
                        {enq.referenceNumber}
                      </span>
                    )}
                    {isAdmission && (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-[#FCF8EE] text-[#7C5607]">
                        {enq.formLevel ? `${enq.formLevel} · ` : ''}
                        {clsName}
                      </span>
                    )}
                    {enq.enrolledAdmissionNumber && (
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0B3D2E] text-[#EBD8A2] font-bold">
                        {enq.enrolledAdmissionNumber}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                    <span>
                      <strong>Parent:</strong>{' '}
                      {enq.parentFirstName || enq.parentSurname
                        ? `${enq.parentFirstName || ''} ${enq.parentSurname || ''}`.trim()
                        : enq.fullName}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone className="w-3.5 h-3.5" />
                      {enq.phone}
                    </span>
                    <span>{enq.email}</span>
                    {enq.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {enq.address}
                      </span>
                    )}
                  </div>

                  {enq.studentDob && isAdmission && (
                    <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">
                      Gender: {enq.studentGender || '—'} · DOB: {enq.studentDob}
                    </p>
                  )}

                  {enq.selectedSubjects && enq.selectedSubjects.length > 0 && (
                    <p className="text-xs text-[#0B3D2E] dark:text-[#DCE9E2]">
                      <strong>Subjects ({enq.selectedSubjects.length}):</strong>{' '}
                      {enq.selectedSubjects.join(', ')}
                    </p>
                  )}

                  <p className="text-sm text-[#3B4E46] dark:text-[#C4D8CD]">{enq.message}</p>

                  {enq.adminNotes && (
                    <p className="text-xs text-[#7C5607] dark:text-[#EBD8A2]">
                      Note: {enq.adminNotes}
                    </p>
                  )}
                </div>

                {/* Role-specific action buttons */}
                {isAdmission && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {canActTeacher(enq) && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => {
                            setTeacherModal(enq);
                            setTeacherNote('');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Teacher Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModal({ enq, stage: 'teacher' });
                            setRejectReason('');
                          }}
                          className="px-3.5 py-2.5 border border-red-300 text-red-700 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {canActHeadmaster(enq) && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => openHeadmasterModal(enq)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#C9972C] hover:bg-[#B08322] text-[#06281E] text-xs font-bold rounded-lg cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Headmaster Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModal({ enq, stage: 'headmaster' });
                            setRejectReason('');
                          }}
                          className="px-3.5 py-2.5 border border-red-300 text-red-700 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {canActBursar(enq) && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => openBursarModal(enq)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          <DollarSign className="w-4 h-4" />
                          Bursar Accept &amp; Update Fees
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModal({ enq, stage: 'bursar' });
                            setRejectReason('');
                          }}
                          className="px-3.5 py-2.5 border border-red-300 text-red-700 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => downloadAdmissionLetterPdf(school, enq)}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 border border-[#C8D8D0] dark:border-[#2B4B3E] text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Letter PDF
                    </button>
                  </div>
                )}
              </div>

              {/* Visual 5-step approval pipeline */}
              {isAdmission && (
                <div className="pt-3 border-t border-[#E6EFEA] dark:border-[#203D31] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {renderStepChip('1. Parent Enrolled', 'done', enq.referenceNumber)}
                  {renderStepChip(
                    '2. Class Teacher',
                    tState,
                    enq.teacherApproval?.byName || (stage === 'teacher' ? 'Pending review' : undefined),
                  )}
                  {renderStepChip(
                    '3. Headmaster',
                    hState,
                    enq.headmasterApproval?.byName || (stage === 'headmaster' ? 'Pending review' : undefined),
                  )}
                  {renderStepChip(
                    '4. Bursar & Fees',
                    bState,
                    typeof enq.initialFeeAmount === 'number'
                      ? `${formatUsd(enq.initialFeeAmount)} (Bal ${formatUsd(Math.max(0, enq.feeBalance ?? 0))})`
                      : stage === 'bursar'
                        ? 'Update fees to enrol'
                        : undefined,
                  )}
                  {renderStepChip(
                    '5. Active & Ready',
                    stage === 'completed' ? 'done' : 'waiting',
                    stage === 'completed'
                      ? `${enq.attendanceGenerated ? 'Attendance ✓' : ''} ${enq.reportInitialized ? 'Report ✓' : ''}`.trim()
                      : 'Subjects, Att. & Report',
                  )}
                </div>
              )}

              {stage === 'completed' && onJumpToAcademic && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-[#0F5132] dark:text-[#86EFAC] inline-flex items-center gap-1">
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Next Steps:
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToAcademic('attendance')}
                    className="px-3 py-1.5 rounded-lg bg-[#E5F1EA] text-[#0F5132] text-xs font-semibold cursor-pointer"
                  >
                    Open Attendance Register
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToAcademic('marks')}
                    className="px-3 py-1.5 rounded-lg bg-[#E5F1EA] text-[#0F5132] text-xs font-semibold cursor-pointer"
                  >
                    Enter Subject Marks
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToAcademic('reports')}
                    className="px-3 py-1.5 rounded-lg bg-[#FCF8EE] text-[#7C5607] text-xs font-semibold cursor-pointer"
                  >
                    Generate Term Report
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-10 text-center text-sm text-[#4F635B] dark:text-[#9EB8AA]">
            {filter === 'action'
              ? 'No enrolment applications are currently waiting for your approval step.'
              : 'No records match this filter.'}
          </div>
        )}
      </div>

      {/* Teacher Accept Modal */}
      {teacherModal && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
          <form
            onSubmit={handleTeacherAccept}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">Class Teacher Acceptance</h2>
              <button type="button" onClick={() => setTeacherModal(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#4F635B]">
              Accept <strong>{teacherModal.studentName || teacherModal.fullName}</strong> for{' '}
              <strong>{teacherModal.className || teacherModal.classApplied}</strong> and forward to the Headmaster for final academic approval.
            </p>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#17241F]">Class Teacher Comment (optional)</span>
              <textarea
                rows={3}
                value={teacherNote}
                onChange={(e) => setTeacherNote(e.target.value)}
                placeholder="e.g. Seat available in class. Welcome."
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTeacherModal(null)} className="px-4 py-2 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyId === teacherModal.id} className="px-5 py-2 bg-[#0F5132] text-white rounded-lg text-sm font-bold cursor-pointer">
                Accept &amp; Forward to Headmaster
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Headmaster Accept Modal */}
      {headModal && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
          <form
            onSubmit={handleHeadmasterAccept}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">Headmaster Acceptance &amp; Subjects</h2>
              <button type="button" onClick={() => setHeadModal(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#4F635B]">
              Confirm class placement and subjects for <strong>{headModal.studentName || headModal.fullName}</strong> before forwarding to the Bursar for fee update.
            </p>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Assign Class</span>
              <select
                value={headClassId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setHeadClassId(nextId);
                  const cls = classes.find((c) => c.id === nextId);
                  if (cls) setHeadSubjectsText(cls.subjects.join(', '));
                }}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {formatUsd(c.termFeeUsd)}/term
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Subjects (comma-separated)</span>
              <textarea
                rows={2}
                value={headSubjectsText}
                onChange={(e) => setHeadSubjectsText(e.target.value)}
                placeholder="Mathematics, English, Science, History..."
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Headmaster Note (optional)</span>
              <input
                type="text"
                value={headNote}
                onChange={(e) => setHeadNote(e.target.value)}
                placeholder="Approved. Please update fees and finalize enrolment."
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setHeadModal(null)} className="px-4 py-2 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyId === headModal.id} className="px-5 py-2 bg-[#C9972C] text-[#06281E] rounded-lg text-sm font-bold cursor-pointer">
                Accept &amp; Forward to Bursar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bursar Accept, Update Fees & Complete Enrolment Modal */}
      {bursarModal && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center overflow-y-auto">
          <form
            onSubmit={handleBursarComplete}
            className="bg-white rounded-xl max-w-xl w-full p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B3D2E]">
                Bursar Acceptance &amp; Fee Update
              </h2>
              <button type="button" onClick={() => setBursarModal(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#4F635B]">
              Finalizing enrolment for <strong>{bursarModal.studentName || bursarModal.fullName}</strong> will automatically:
              create their <strong>Student ID &amp; Admission Number</strong>, update <strong>USD fees</strong>, assign <strong>Subjects</strong>, start the <strong>Attendance Register</strong>, and initialize the <strong>Term Report Card</strong>.
            </p>

            <label className="block space-y-1">
              <span className="text-xs font-semibold">Final Class</span>
              <select
                value={bursarClassId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setBursarClassId(nextId);
                  const cls = classes.find((c) => c.id === nextId);
                  if (cls) {
                    setBursarFeeCharged(String(cls.termFeeUsd));
                    setBursarSubjectsText(cls.subjects.join(', '));
                  }
                }}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Default {formatUsd(c.termFeeUsd)}/term)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Term Fee (USD) *</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={bursarFeeCharged}
                  onChange={(e) => setBursarFeeCharged(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm font-bold tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Discount (USD)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={bursarDiscount}
                  onChange={(e) => setBursarDiscount(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Initial Payment (USD)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={bursarInitialPaid}
                  onChange={(e) => setBursarInitialPaid(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm tabular-nums"
                />
              </label>
            </div>

            {Number(bursarInitialPaid) > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-[#F2F7F4] border border-[#DDE8E2]">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Payment Method</span>
                  <select
                    value={bursarMethod}
                    onChange={(e) => setBursarMethod(e.target.value as PaymentMethod)}
                    className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                  >
                    {(['EcoCash', 'Cash', 'Innbucks', 'OneMoney', 'Bank', 'Paynow', 'Card'] as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Reference / EcoCash Code</span>
                  <input
                    type="text"
                    value={bursarRef}
                    onChange={(e) => setBursarRef(e.target.value)}
                    placeholder="e.g. MP260401..."
                    className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                  />
                </label>
              </div>
            )}

            <div className="p-3 rounded-lg bg-[#FCF8EE] border border-[#EBD8A2] text-xs font-bold text-[#7C5607] tabular-nums">
              Opening Balance:{' '}
              {formatUsd(
                Math.max(
                  0,
                  (Number(bursarFeeCharged) || 0) -
                    (Number(bursarDiscount) || 0) -
                    (Number(bursarInitialPaid) || 0),
                ),
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold">Subjects Assigned (comma-separated)</span>
              <textarea
                rows={2}
                value={bursarSubjectsText}
                onChange={(e) => setBursarSubjectsText(e.target.value)}
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold">Bursar Note (optional)</span>
              <input
                type="text"
                value={bursarNote}
                onChange={(e) => setBursarNote(e.target.value)}
                placeholder="Fee schedule confirmed"
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBursarModal(null)} className="px-4 py-2.5 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyId === bursarModal.id} className="px-5 py-2.5 bg-[#0F5132] text-white rounded-lg text-sm font-bold cursor-pointer">
                {busyId === bursarModal.id ? 'Completing...' : 'Accept, Update Fees & Enrol Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center">
          <form
            onSubmit={handleReject}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-red-700 capitalize">
                Reject at {rejectModal.stage} Stage
              </h2>
              <button type="button" onClick={() => setRejectModal(null)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold">Reason *</span>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this enrolment cannot proceed..."
                className="w-full p-3 rounded-lg border border-[#C8D8D0] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="px-4 py-2 border border-[#C8D8D0] rounded-lg text-sm font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyId === rejectModal.enq.id} className="px-5 py-2 bg-red-700 text-white rounded-lg text-sm font-bold cursor-pointer">
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
