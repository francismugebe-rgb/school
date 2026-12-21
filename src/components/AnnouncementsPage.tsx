import { useState } from 'react';
import { Bell, Send, Trash2 } from 'lucide-react';
import { createAnnouncement, deleteAnnouncement } from '../lib/db';
import {
  Announcement,
  AudienceType,
  SchoolClass,
  Student,
  UserProfile,
} from '../types';

interface AnnouncementsPageProps {
  user: UserProfile;
  classes: SchoolClass[];
  announcements: Announcement[];
  parentChildren?: Student[];
  globalSearch: string;
  onRefresh: () => Promise<void>;
}

const AUDIENCE_LABEL: Record<AudienceType, string> = {
  all: 'All Parents',
  class: 'Specific Class',
  balance: 'Parents with Fee Balance',
};

export function AnnouncementsPage({
  user,
  classes,
  announcements,
  parentChildren = [],
  globalSearch,
  onRefresh,
}: AnnouncementsPageProps) {
  const canSend = user.role === 'admin' || user.role === 'bursar';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<AudienceType>('all');
  const [targetClassId, setTargetClassId] = useState(classes[0]?.id || '');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const parentClassIds = new Set(parentChildren.map((c) => c.classId));
  const parentHasBalance = parentChildren.some((c) => c.balance > 0);

  const visibleAnnouncements = announcements.filter((a) => {
    if (user.role === 'parent') {
      if (a.audience === 'class' && a.targetClassId && !parentClassIds.has(a.targetClassId)) {
        return false;
      }
      if (a.audience === 'balance' && !parentHasBalance) {
        return false;
      }
    }
    if (user.role === 'student') {
      if (a.audience === 'balance') return false;
      if (a.audience === 'class' && a.targetClassId && !parentClassIds.has(a.targetClassId)) {
        return false;
      }
    }
    if (!globalSearch.trim()) return true;
    const q = globalSearch.toLowerCase();
    return (
      a.title.toLowerCase().includes(q) ||
      a.message.toLowerCase().includes(q) ||
      (a.targetClassName || '').toLowerCase().includes(q)
    );
  });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    setFeedback(null);
    try {
      const selectedClass = classes.find((c) => c.id === targetClassId);
      await createAnnouncement({
        title,
        message,
        audience,
        targetClassId: audience === 'class' ? targetClassId : '',
        targetClassName: audience === 'class' ? selectedClass?.name || '' : '',
        authorUid: user.uid,
        authorName: user.fullName,
      });
      setTitle('');
      setMessage('');
      setAudience('all');
      setFeedback('Announcement sent successfully.');
      await onRefresh();
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteAnnouncement(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">Announcements</h1>
        <p className="text-sm sm:text-base text-[#4F635B] mt-1">
          {canSend
            ? 'Send school notices to all parents, one class, or parents with outstanding balances.'
            : 'Messages and important updates from the school office.'}
        </p>
      </div>

      {canSend && (
        <form
          onSubmit={handleSend}
          className="bg-white border border-[#DDE8E2] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-[#0B3D2E]">Post New Notice</h2>

          {feedback && (
            <div className="p-3.5 rounded-lg bg-[#E5F1EA] text-[#0B3D2E] text-sm font-medium">
              {feedback}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-[#17241F]">Title *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Mid-Term Break Dates"
                className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-[#17241F]">Send To *</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AudienceType)}
                className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
              >
                <option value="all">All Parents</option>
                <option value="class">One Class</option>
                <option value="balance">Parents With Fee Balance</option>
              </select>
            </label>
          </div>

          {audience === 'class' && (
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-[#17241F]">Select Class</span>
              <select
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#17241F]">Message *</span>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a clear, simple message for parents..."
              className="w-full p-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
            />
          </label>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending...' : 'Send Announcement'}
          </button>
        </form>
      )}

      <div className="space-y-4">
        {visibleAnnouncements.length === 0 ? (
          <div className="bg-white border border-[#DDE8E2] rounded-xl p-10 text-center text-[#4F635B]">
            <Bell className="w-8 h-8 mx-auto mb-3 text-[#8AAEA0]" />
            <p className="font-semibold text-[#0B3D2E]">No announcements yet</p>
            <p className="text-sm mt-1">Important school notices will appear here.</p>
          </div>
        ) : (
          visibleAnnouncements.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#DDE8E2] rounded-xl p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#7C5607] mb-1">
                    {AUDIENCE_LABEL[item.audience]}
                    {item.targetClassName ? ` · ${item.targetClassName}` : ''}
                    {' · '}
                    By {item.authorName}
                  </p>
                  <h3 className="text-lg font-bold text-[#0B3D2E]">{item.title}</h3>
                </div>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-2 text-[#8E3B3B] hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                    aria-label="Delete announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-[15px] text-[#3B4E46] mt-2 leading-relaxed whitespace-pre-line">
                {item.message}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
