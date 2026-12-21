import { useEffect, useState } from 'react';
import { Bell, BookMarked, Calendar } from 'lucide-react';
import {
  fetchAllStudents,
  fetchAnnouncements,
  fetchClasses,
  fetchEvents,
  fetchLibraryBooks,
} from '../lib/db';
import {
  Announcement,
  LibraryBook,
  SchoolClass,
  SchoolEvent,
  SchoolSettings,
  Student,
  UserProfile,
} from '../types';
import { AnnouncementsPage } from './AnnouncementsPage';
import { DashboardShell, NavTab } from './DashboardShell';
import { EventsPanel } from './EventsPanel';
import { LibraryPanel } from './LibraryPanel';

interface LibrarianDashboardProps {
  school: SchoolSettings;
  user: UserProfile;
  onSignOut: () => void;
  onViewPublicSite: () => void;
}

export function LibrarianDashboard({
  school,
  user,
  onSignOut,
  onViewPublicSite,
}: LibrarianDashboardProps) {
  const [activeTab, setActiveTab] = useState('library');
  const [globalSearch, setGlobalSearch] = useState('');
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    const [b, s, e, a, c] = await Promise.all([
      fetchLibraryBooks().catch(() => [] as LibraryBook[]),
      fetchAllStudents().catch(() => [] as Student[]),
      fetchEvents().catch(() => [] as SchoolEvent[]),
      fetchAnnouncements(false).catch(() => [] as Announcement[]),
      fetchClasses().catch(() => [] as SchoolClass[]),
    ]);
    setBooks(b);
    setStudents(s);
    setEvents(e);
    setAnnouncements(a);
    setClasses(c);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const tabs: NavTab[] = [
    { id: 'library', label: 'Library Catalogue', shortLabel: 'Library', icon: <BookMarked className="w-5 h-5" /> },
    { id: 'events', label: 'School Events', shortLabel: 'Events', icon: <Calendar className="w-5 h-5" /> },
    { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: <Bell className="w-5 h-5" /> },
  ];

  return (
    <DashboardShell
      school={school}
      user={user}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onSignOut={onSignOut}
      onViewPublicSite={onViewPublicSite}
    >
      {toast && (
        <div className="mb-5 p-4 rounded-lg bg-[#E5F1EA] dark:bg-[#173628] border border-[#BBD6C6] text-[#0B3D2E] dark:text-[#E7F2EC] text-sm font-semibold">
          {toast}
        </div>
      )}
      {activeTab === 'library' && (
        <LibraryPanel
          books={books}
          students={students}
          canManage
          globalSearch={globalSearch}
          onRefresh={loadAll}
          onToast={showToast}
        />
      )}
      {activeTab === 'events' && (
        <EventsPanel events={events} canManage={false} onRefresh={loadAll} />
      )}
      {activeTab === 'announcements' && (
        <AnnouncementsPage
          user={user}
          classes={classes}
          announcements={announcements}
          globalSearch={globalSearch}
          onRefresh={loadAll}
        />
      )}
    </DashboardShell>
  );
}
