import { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { deleteAssignment, deleteExam, saveAssignment, saveExam } from '../lib/db';
import { isSafeHttpUrl } from '../lib/grading';
import { Assignment, ExamSchedule, SchoolClass, SchoolSettings, UserProfile } from '../types';

interface AcademicsExtraPanelProps {
  user: UserProfile;
  school: SchoolSettings;
  classes: SchoolClass[];
  assignments: Assignment[];
  exams: ExamSchedule[];
  canManage: boolean;
  filterClassId?: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const KIND_LABELS: Record<Assignment['kind'], string> = {
  homework: 'Homework',
  material: 'Study Material',
  lesson_plan: 'Lesson Plan',
};

export function AcademicsExtraPanel({
  user,
  school,
  classes,
  assignments,
  exams,
  canManage,
  filterClassId,
  onRefresh,
  onToast,
}: AcademicsExtraPanelProps) {
  const [subTab, setSubTab] = useState<'assignments' | 'exams'>('assignments');
  const [classFilter, setClassFilter] = useState<string>(filterClassId || 'all');
  const [showAssignmentModal, setShowAssignmentModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [asgForm, setAsgForm] = useState({
    classId: filterClassId || classes[0]?.id || '',
    subject: '',
    title: '',
    description: '',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    resourceUrl: '',
    kind: 'homework' as Assignment['kind'],
  });

  const [examForm, setExamForm] = useState({
    classId: filterClassId || classes[0]?.id || '',
    subject: '',
    title: `${school.currentTerm} Examination`,
    date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    time: '08:00 - 10:00',
    venue: 'Main Hall',
  });

  const visibleAssignments = useMemo(() => {
    const activeClass = filterClassId || classFilter;
    return assignments.filter((a) => {
      if (activeClass !== 'all' && a.classId !== activeClass) return false;
      if (!canManage && a.kind === 'lesson_plan') return false;
      return true;
    });
  }, [assignments, classFilter, filterClassId, canManage]);

  const visibleExams = useMemo(() => {
    const activeClass = filterClassId || classFilter;
    return exams.filter((ex) => activeClass === 'all' || ex.classId === activeClass);
  }, [exams, classFilter, filterClassId]);

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgForm.title.trim() || !asgForm.classId) return;
    if (asgForm.resourceUrl.trim() && !isSafeHttpUrl(asgForm.resourceUrl.trim())) {
      onToast('Resource link must start with https:// or http://');
      return;
    }
    const cls = classes.find((c) => c.id === asgForm.classId);
    setSaving(true);
    try {
      await saveAssignment({
        classId: asgForm.classId,
        className: cls?.name || 'Class',
        subject: asgForm.subject || 'General',
        title: asgForm.title,
        description: asgForm.description,
        dueDate: asgForm.dueDate,
        resourceUrl: asgForm.resourceUrl.trim(),
        kind: asgForm.kind,
        authorUid: user.uid,
        authorName: user.fullName,
      });
      setShowAssignmentModal(false);
      setAsgForm({
        ...asgForm,
        title: '',
        description: '',
        resourceUrl: '',
      });
      await onRefresh();
      onToast(`Posted ${KIND_LABELS[asgForm.kind]} for ${cls?.name || 'class'}.`);
    } catch (err) {
      onToast((err as Error).message || 'Could not save assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    try {
      await deleteAssignment(id);
      await onRefresh();
      onToast('Removed item.');
    } catch (err) {
      onToast((err as Error).message || 'Could not remove item.');
    }
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examForm.subject.trim() || !examForm.classId) return;
    const cls = classes.find((c) => c.id === examForm.classId);
    setSaving(true);
    try {
      await saveExam({
        classId: examForm.classId,
        className: cls?.name || 'Class',
        subject: examForm.subject,
        title: examForm.title || `${school.currentTerm} Examination`,
        date: examForm.date,
        time: examForm.time,
        venue: examForm.venue,
        term: school.currentTerm,
        academicYear: school.academicYear,
      });
      setShowExamModal(false);
      setExamForm({ ...examForm, subject: '' });
      await onRefresh();
      onToast(`Scheduled ${examForm.subject} exam for ${cls?.name || 'class'}.`);
    } catch (err) {
      onToast((err as Error).message || 'Could not schedule exam.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExam = async (id: string) => {
    try {
      await deleteExam(id);
      await onRefresh();
      onToast('Removed exam schedule.');
    } catch (err) {
      onToast((err as Error).message || 'Could not remove exam.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B3D2E] dark:text-[#E7F2EC]">
            Homework, Materials &amp; Exam Schedule
          </h2>
          <p className="text-sm text-[#4F635B] dark:text-[#9EB8AA] mt-1">
            {canManage
              ? 'Publish homework, study notes, lesson plans, and term exam dates.'
              : 'View homework, study materials, and upcoming examinations for your class.'}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setAsgForm((prev) => ({ ...prev, classId: filterClassId || classes[0]?.id || prev.classId }));
                setShowAssignmentModal(true);
              }}
              className="inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Post Homework / Notes
            </button>
            <button
              type="button"
              onClick={() => {
                setExamForm((prev) => ({ ...prev, classId: filterClassId || classes[0]?.id || prev.classId }));
                setShowExamModal(true);
              }}
              className="inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-[#C9972C] hover:bg-[#B08322] text-[#06281E] text-sm font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Schedule Exam
            </button>
          </div>
        )}
      </div>

      {/* Sub-tabs & Class Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] dark:bg-[#132920] rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('assignments')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md cursor-pointer ${
              subTab === 'assignments'
                ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                : 'text-[#4F635B] dark:text-[#9EB8AA]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Homework &amp; Notes ({visibleAssignments.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exams')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md cursor-pointer ${
              subTab === 'exams'
                ? 'bg-white dark:bg-[#1D3B2F] text-[#0B3D2E] dark:text-white shadow-sm'
                : 'text-[#4F635B] dark:text-[#9EB8AA]'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            Exams ({visibleExams.length})
          </button>
        </div>

        {!filterClassId && classes.length > 0 && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#132920] text-sm text-[#0B3D2E] dark:text-[#E7F2EC]"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Homework / Materials List */}
      {subTab === 'assignments' && (
        <div className="space-y-3">
          {visibleAssignments.map((a) => {
            const safeUrl = a.resourceUrl && isSafeHttpUrl(a.resourceUrl) ? a.resourceUrl : '';
            return (
              <div
                key={a.id}
                className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#E5F1EA] dark:bg-[#1F4032] text-[#0F5132] dark:text-[#A8DFC1]">
                      {KIND_LABELS[a.kind]}
                    </span>
                    <span className="text-xs font-semibold text-[#7C5607] dark:text-[#EBD8A2]">
                      {a.className} · {a.subject}
                    </span>
                    {a.dueDate && (
                      <span className="text-xs text-[#4F635B] dark:text-[#9EB8AA] tabular-nums">
                        Due: {a.dueDate}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#0B3D2E] dark:text-white">{a.title}</h3>
                  {a.description && (
                    <p className="text-sm text-[#3B4E46] dark:text-[#C4D8CD] whitespace-pre-line">
                      {a.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#5A6E65] dark:text-[#9EB8AA]">
                    <span>Posted by {a.authorName}</span>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0F5132] dark:text-[#8FD1AE] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Resource Link
                      </a>
                    )}
                  </div>
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAssignment(a.id)}
                    aria-label={`Delete ${a.title}`}
                    className="p-2 rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}

          {visibleAssignments.length === 0 && (
            <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl p-10 text-center">
              <FileText className="w-8 h-8 mx-auto mb-2 text-[#8AAEA0]" />
              <p className="font-semibold text-[#0B3D2E] dark:text-white">
                No homework or study notes posted yet
              </p>
            </div>
          )}
        </div>
      )}

      {/* Exam Schedule Table */}
      {subTab === 'exams' && (
        <div className="bg-white dark:bg-[#132920] border border-[#DDE8E2] dark:border-[#244336] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-[#F2F7F4] dark:bg-[#1A352A] border-b border-[#DDE8E2] dark:border-[#244336] text-xs font-semibold text-[#4F635B] dark:text-[#A9C4B6]">
                <th className="py-3.5 px-4">Date &amp; Time</th>
                <th className="py-3.5 px-4">Class</th>
                <th className="py-3.5 px-4">Subject &amp; Paper</th>
                <th className="py-3.5 px-4">Venue</th>
                {canManage && <th className="py-3.5 px-4 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#203D31] text-sm">
              {visibleExams.map((ex) => (
                <tr key={ex.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#183328]">
                  <td className="py-3.5 px-4 tabular-nums">
                    <p className="font-semibold text-[#0B3D2E] dark:text-white">{ex.date}</p>
                    <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">{ex.time}</p>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#0F5132] dark:text-[#8FD1AE]">
                    {ex.className}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#0B3D2E] dark:text-white">{ex.subject}</p>
                    <p className="text-xs text-[#4F635B] dark:text-[#9EB8AA]">{ex.title}</p>
                  </td>
                  <td className="py-3.5 px-4 text-[#3B4E46] dark:text-[#C4D8CD]">{ex.venue}</td>
                  {canManage && (
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteExam(ex.id)}
                        className="p-2 rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        aria-label={`Remove ${ex.subject} exam`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {visibleExams.length === 0 && (
            <div className="p-10 text-center text-[#4F635B] dark:text-[#9EB8AA]">
              <CalendarClock className="w-8 h-8 mx-auto mb-2 text-[#8AAEA0]" />
              <p className="font-semibold text-[#0B3D2E] dark:text-white">
                No exam sessions scheduled yet
              </p>
            </div>
          )}
        </div>
      )}

      {/* Post Assignment Modal */}
      {showAssignmentModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAssignment}
            className="bg-white dark:bg-[#132920] rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#0B3D2E] dark:text-white">
                Post Homework / Study Material
              </h3>
              <button type="button" onClick={() => setShowAssignmentModal(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Type</span>
                <select
                  value={asgForm.kind}
                  onChange={(e) => setAsgForm({ ...asgForm, kind: e.target.value as Assignment['kind'] })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                >
                  <option value="homework">Homework</option>
                  <option value="material">Study Material</option>
                  <option value="lesson_plan">Lesson Plan (Staff Only)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Class *</span>
                <select
                  required
                  value={asgForm.classId}
                  onChange={(e) => setAsgForm({ ...asgForm, classId: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Subject *</span>
                <input
                  type="text"
                  required
                  value={asgForm.subject}
                  onChange={(e) => setAsgForm({ ...asgForm, subject: e.target.value })}
                  placeholder="e.g. Mathematics"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Due Date</span>
                <input
                  type="date"
                  value={asgForm.dueDate}
                  onChange={(e) => setAsgForm({ ...asgForm, dueDate: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Title *</span>
              <input
                type="text"
                required
                value={asgForm.title}
                onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })}
                placeholder="e.g. Algebra Exercises 4A"
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Instructions / Notes</span>
              <textarea
                rows={4}
                value={asgForm.description}
                onChange={(e) => setAsgForm({ ...asgForm, description: e.target.value })}
                className="w-full p-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Resource Link (optional HTTPS URL)</span>
              <input
                type="url"
                value={asgForm.resourceUrl}
                onChange={(e) => setAsgForm({ ...asgForm, resourceUrl: e.target.value })}
                placeholder="https://..."
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssignmentModal(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Publish'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Exam Modal */}
      {showExamModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExam}
            className="bg-white dark:bg-[#132920] rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#0B3D2E] dark:text-white">
                Schedule Examination
              </h3>
              <button type="button" onClick={() => setShowExamModal(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Class *</span>
                <select
                  required
                  value={examForm.classId}
                  onChange={(e) => setExamForm({ ...examForm, classId: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Subject *</span>
                <input
                  type="text"
                  required
                  value={examForm.subject}
                  onChange={(e) => setExamForm({ ...examForm, subject: e.target.value })}
                  placeholder="e.g. Biology"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Exam Title</span>
              <input
                type="text"
                value={examForm.title}
                onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Date *</span>
                <input
                  type="date"
                  required
                  value={examForm.date}
                  onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Time</span>
                <input
                  type="text"
                  value={examForm.time}
                  onChange={(e) => setExamForm({ ...examForm, time: e.target.value })}
                  placeholder="08:00 - 10:00"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Venue</span>
                <input
                  type="text"
                  value={examForm.venue}
                  onChange={(e) => setExamForm({ ...examForm, venue: e.target.value })}
                  placeholder="Main Hall"
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] bg-white dark:bg-[#0D1E17] text-sm"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExamModal(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] dark:border-[#2B4B3E] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#C9972C] text-[#06281E] text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Exam'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
