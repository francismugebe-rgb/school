import { useEffect, useState } from 'react';
import { CalendarDays, Save } from 'lucide-react';
import { saveTimetable } from '../lib/db';
import { SchoolClass, Timetable, UserProfile } from '../types';

interface TimetablePageProps {
  user: UserProfile;
  classes: SchoolClass[];
  timetables: Timetable[];
  defaultClassId?: string;
  onRefresh: () => Promise<void>;
}

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const DEFAULT_PERIODS = [
  '07:45 – 08:25',
  '08:25 – 09:05',
  '09:05 – 09:45',
  '10:15 – 10:55',
  '10:55 – 11:35',
  '11:35 – 12:15',
  '13:15 – 13:55',
  '13:55 – 14:35',
];

export function TimetablePage({
  user,
  classes,
  timetables,
  defaultClassId,
  onRefresh,
}: TimetablePageProps) {
  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const [selectedClassId, setSelectedClassId] = useState(
    defaultClassId || classes[0]?.id || '',
  );
  const [mobileDay, setMobileDay] = useState('Monday');
  const [editMode, setEditMode] = useState(false);
  const [draftSchedule, setDraftSchedule] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(defaultClassId || classes[0].id);
    }
  }, [classes, defaultClassId, selectedClassId]);

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const existing = timetables.find((t) => t.classId === selectedClassId);
  const periods = existing?.periods?.length ? existing.periods : DEFAULT_PERIODS;

  const schedule: Record<string, string[]> = {};
  WEEK_DAYS.forEach((day) => {
    schedule[day] = periods.map((_, idx) => existing?.schedule?.[day]?.[idx] || '-');
  });

  const startEdit = () => {
    setDraftSchedule(JSON.parse(JSON.stringify(schedule)));
    setEditMode(true);
    setSavedMsg(null);
  };

  const handleSave = async () => {
    if (!currentClass) return;
    setSaving(true);
    try {
      await saveTimetable({
        classId: currentClass.id,
        className: currentClass.name,
        periods,
        schedule: draftSchedule,
      });
      setEditMode(false);
      setSavedMsg('Timetable saved.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const activeSchedule = editMode ? draftSchedule : schedule;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E]">Class Timetable</h1>
          <p className="text-sm sm:text-base text-[#4F635B] mt-1">
            Weekly lesson schedule for Form 1 to Form 6.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setEditMode(false);
              setSavedMsg(null);
            }}
            className="h-11 px-4 rounded-lg border border-[#C8D8D0] bg-white text-sm font-semibold text-[#0B3D2E]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {canEdit && !editMode && currentClass && (
            <button
              type="button"
              onClick={startEdit}
              className="h-11 px-4 rounded-lg border border-[#0F5132] text-[#0F5132] hover:bg-[#E5F1EA] text-sm font-semibold cursor-pointer"
            >
              Edit Timetable
            </button>
          )}
          {canEdit && editMode && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="h-11 px-4 rounded-lg border border-[#C8D8D0] bg-white text-sm font-semibold text-[#4F635B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </div>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-lg bg-[#E5F1EA] text-[#0B3D2E] text-sm font-medium">
          {savedMsg}
        </div>
      )}

      {!currentClass ? (
        <div className="bg-white border border-[#DDE8E2] rounded-xl p-10 text-center text-[#4F635B]">
          <CalendarDays className="w-8 h-8 mx-auto mb-3 text-[#8AAEA0]" />
          <p className="font-semibold text-[#0B3D2E]">No classes found</p>
        </div>
      ) : (
        <>
          {/* Mobile Day Tabs */}
          <div className="md:hidden space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {WEEK_DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setMobileDay(day)}
                  className={`px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    mobileDay === day
                      ? 'bg-[#0F5132] text-white'
                      : 'bg-white border border-[#DDE8E2] text-[#4F635B]'
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>

            <div className="bg-white border border-[#DDE8E2] rounded-xl divide-y divide-[#E6EFEA]">
              {periods.map((time, idx) => (
                <div key={time} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-[#7C5607]">Period {idx + 1}</p>
                    <p className="text-sm font-medium text-[#4F635B] tabular-nums">{time}</p>
                  </div>
                  {editMode ? (
                    <input
                      type="text"
                      value={draftSchedule[mobileDay]?.[idx] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftSchedule((prev) => ({
                          ...prev,
                          [mobileDay]: (prev[mobileDay] || periods.map(() => '')).map((x, i) =>
                            i === idx ? val : x,
                          ),
                        }));
                      }}
                      className="w-44 h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm"
                    />
                  ) : (
                    <p className="font-bold text-[#0B3D2E] text-right">
                      {activeSchedule[mobileDay]?.[idx] || '-'}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Matrix */}
          <div className="hidden md:block bg-white border border-[#DDE8E2] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B3D2E] text-white text-sm">
                  <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Time</th>
                  {WEEK_DAYS.map((day) => (
                    <th key={day} className="py-3.5 px-4 font-semibold">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EFEA] text-sm">
                {periods.map((time, idx) => (
                  <tr key={time} className="hover:bg-[#F7FAF8]">
                    <td className="py-3 px-4 font-mono text-xs text-[#4F635B] whitespace-nowrap tabular-nums">
                      {time}
                    </td>
                    {WEEK_DAYS.map((day) => (
                      <td key={day} className="py-3 px-4">
                        {editMode ? (
                          <input
                            type="text"
                            value={draftSchedule[day]?.[idx] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftSchedule((prev) => ({
                                ...prev,
                                [day]: (prev[day] || periods.map(() => '')).map((x, i) =>
                                  i === idx ? val : x,
                                ),
                              }));
                            }}
                            className="w-full h-9 px-2.5 rounded border border-[#C8D8D0] text-sm"
                          />
                        ) : (
                          <span className="font-medium text-[#17241F]">
                            {activeSchedule[day]?.[idx] || '-'}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
