import { useState } from 'react';
import { CheckCheck, MessageSquare, Send } from 'lucide-react';
import { markMessageRead, sendDirectMessage } from '../lib/db';
import { ROLE_LABELS } from '../lib/defaults';
import { DirectMessage, Student, UserProfile } from '../types';

interface MessagingPanelProps {
  user: UserProfile;
  messages: DirectMessage[];
  students: Student[];
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

export function MessagingPanel({
  user,
  messages,
  students,
  onRefresh,
  onToast,
}: MessagingPanelProps) {
  const isParent = user.role === 'parent';
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState(
    students[0]?.admissionNumber || user.childAdmissionNumbers?.[0] || '',
  );
  const [sending, setSending] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    setSending(true);
    try {
      await sendDirectMessage({
        senderUid: user.uid,
        senderName: user.fullName,
        senderRole: user.role,
        recipientRole: isParent ? 'staff' : 'parent',
        studentAdmissionNumber: admissionNumber,
        subject,
        body,
      });
      setSubject('');
      setBody('');
      await onRefresh();
      onToast?.('Message sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
          {isParent ? 'Message School & Teachers' : 'Parent–Staff Messages'}
        </h1>
        <p className="text-sm text-[#4F635B] dark:text-[#B4C8BE] mt-1">
          Secure direct communication linked by student Admission Number.
        </p>
      </div>

      <form
        onSubmit={handleSend}
        className="bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
              Student Admission No.
            </span>
            {students.length > 0 ? (
              <select
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm font-mono"
              >
                <option value="">General Enquiry</option>
                {students.map((s) => (
                  <option key={s.id} value={s.admissionNumber}>
                    {s.admissionNumber} — {s.fullName}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                placeholder="Optional admission number"
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm font-mono"
              />
            )}
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
              Subject *
            </span>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Fee arrangement or attendance query"
              className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
            Message *
          </span>
          <textarea
            rows={3}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your message..."
            className="w-full p-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
          />
        </label>

        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          {sending ? 'Sending...' : 'Send Message'}
        </button>
      </form>

      <div className="space-y-3">
        {messages.map((m) => {
          const unread = isParent ? !m.readByParent : !m.readByStaff;
          return (
            <div
              key={m.id}
              className={`bg-white dark:bg-[#11241D] border rounded-xl p-5 space-y-2 ${
                unread
                  ? 'border-[#C9972C]'
                  : 'border-[#DDE8E2] dark:border-[#234136]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0B3D2E] dark:text-white text-base">
                    {m.subject}
                  </h3>
                  <p className="text-xs text-[#4F635B] dark:text-[#B4C8BE]">
                    From <strong>{m.senderName}</strong> ({ROLE_LABELS[m.senderRole]})
                    {m.studentAdmissionNumber ? ` · Student ${m.studentAdmissionNumber}` : ''}
                  </p>
                </div>
                {unread && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markMessageRead(m.id, isParent ? 'parent' : 'staff');
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#E5F1EA] text-[#0B3D2E] text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark Read
                  </button>
                )}
              </div>
              <p className="text-sm text-[#3B4E46] dark:text-[#D6E5DD] leading-relaxed whitespace-pre-wrap">
                {m.body}
              </p>
            </div>
          );
        })}
        {messages.length === 0 && (
          <div className="bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl p-10 text-center text-sm text-[#4F635B] dark:text-[#B4C8BE] flex flex-col items-center gap-2">
            <MessageSquare className="w-7 h-7 text-[#0F5132]/60 dark:text-[#EBD8A2]/60" />
            <span>No messages yet.</span>
          </div>
        )}
      </div>
    </div>
  );
}
