import { useState } from 'react';
import { Calendar, MapPin, Plus, Trash2, X } from 'lucide-react';
import { deleteEvent, saveEvent } from '../lib/db';
import { SchoolEvent } from '../types';

interface EventsPanelProps {
  events: SchoolEvent[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

const CAT_LABELS: Record<SchoolEvent['category'], string> = {
  academic: 'Academic',
  sports: 'Sports',
  meeting: 'Meeting',
  holiday: 'Holiday',
  emergency: 'Emergency Alert',
};

export function EventsPanel({ events, canManage, onRefresh, onToast }: EventsPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    date: new Date().toISOString().slice(0, 10),
    category: 'academic' as SchoolEvent['category'],
    location: '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEvent(form);
    setModalOpen(false);
    setForm({
      title: '',
      description: '',
      date: new Date().toISOString().slice(0, 10),
      category: 'academic',
      location: '',
    });
    await onRefresh();
    onToast?.('School event added to the calendar.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
            School Calendar &amp; Events
          </h1>
          <p className="text-sm text-[#4F635B] dark:text-[#B4C8BE] mt-1">
            Upcoming term events, sports days, parent meetings, and alerts.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Event
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.map((evt) => (
          <div
            key={evt.id}
            className={`bg-white dark:bg-[#11241D] border rounded-xl p-5 flex justify-between gap-4 ${
              evt.category === 'emergency'
                ? 'border-red-400 dark:border-red-700'
                : 'border-[#DDE8E2] dark:border-[#234136]'
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <p
                className={`text-xs font-bold uppercase tracking-wider ${
                  evt.category === 'emergency'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-[#7C5607] dark:text-[#EBD8A2]'
                }`}
              >
                {CAT_LABELS[evt.category]} · {evt.date}
              </p>
              <h3 className="text-lg font-bold text-[#0B3D2E] dark:text-white">{evt.title}</h3>
              {evt.description && (
                <p className="text-sm text-[#3B4E46] dark:text-[#D6E5DD] leading-relaxed">
                  {evt.description}
                </p>
              )}
              {evt.location && (
                <p className="text-xs text-[#4F635B] dark:text-[#B4C8BE] flex items-center gap-1 pt-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {evt.location}
                </p>
              )}
            </div>
            {canManage && (
              <button
                type="button"
                onClick={async () => {
                  await deleteEvent(evt.id);
                  await onRefresh();
                  onToast?.('Removed school event.');
                }}
                className="p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg h-fit cursor-pointer shrink-0"
                aria-label={`Delete ${evt.title}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
        {events.length === 0 && (
          <div className="col-span-full bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl p-10 text-center text-sm text-[#4F635B] dark:text-[#B4C8BE] flex flex-col items-center gap-2">
            <Calendar className="w-7 h-7 text-[#0F5132]/60 dark:text-[#EBD8A2]/60" />
            <span>No upcoming school events scheduled yet.</span>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#11241D] rounded-xl max-w-md w-full p-6 space-y-4 border border-[#DDE8E2] dark:border-[#234136]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E] dark:text-white">Add School Event</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Event Title *</span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Date *</span>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Category</span>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as SchoolEvent['category'] })
                  }
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
                >
                  <option value="academic">Academic</option>
                  <option value="sports">Sports</option>
                  <option value="meeting">Meeting</option>
                  <option value="holiday">Holiday</option>
                  <option value="emergency">Emergency Alert</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Venue / Location</span>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="School Hall, Main Field..."
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Details</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-bold cursor-pointer"
              >
                Save Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
