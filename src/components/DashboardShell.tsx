import { Globe, LogOut, Search } from 'lucide-react';
import { SchoolSettings, UserProfile } from '../types';
import { SchoolLogo } from './SchoolLogo';

export interface NavTab {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
}

interface DashboardShellProps {
  school: SchoolSettings;
  user: UserProfile;
  tabs: NavTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  onSignOut: () => void;
  onViewPublicSite: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin Portal',
  bursar: 'Bursar Portal',
  teacher: 'Teacher Portal',
  parent: 'Parent Portal',
  student: 'Student Portal',
};

export function DashboardShell({
  school,
  user,
  tabs,
  activeTab,
  onSelectTab,
  globalSearch,
  onGlobalSearchChange,
  onSignOut,
  onViewPublicSite,
  children,
}: DashboardShellProps) {
  // Limit bottom mobile nav to max 5 items for comfortable touch targets
  const mobileTabs = tabs.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B3D2E] text-white border-r border-[#06281E]">
        <div className="p-5 border-b border-white/10">
          <SchoolLogo
            logoUrl={school.logoUrl}
            schoolName={school.schoolName}
            lightText
            showMotto={ROLE_LABELS[user.role] || 'School Portal'}
          />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-[15px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C9972C] text-[#06281E] font-bold'
                    : 'text-[#DCE9E2] hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="px-2 pb-2">
            <p className="text-sm font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-xs text-[#C6DCD0] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onViewPublicSite}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#DCE9E2] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>School Website</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#F7D7D7] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#DDE8E2]">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0 lg:hidden">
              <SchoolLogo
                logoUrl={school.logoUrl}
                schoolName={school.schoolName}
                size="sm"
              />
            </div>

            <div className="hidden lg:flex items-center gap-2 text-sm text-[#4F635B] min-w-0">
              <span className="font-semibold text-[#0B3D2E]">{ROLE_LABELS[user.role]}</span>
              <span aria-hidden="true">·</span>
              <span>{school.currentTerm} {school.academicYear}</span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label className="relative hidden sm:block w-60 lg:w-72">
                <Search className="w-4 h-4 text-[#6B8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search students, receipts..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F2F7F4] border border-transparent focus:border-[#0F5132] focus:bg-white text-sm text-[#17241F]"
                />
              </label>

              <button
                type="button"
                onClick={onSignOut}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DCE6E0] text-[#0B3D2E] cursor-pointer"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Search Bar row inside header? Keep compact so sticky height stays <= 15% */}
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          <div className="sm:hidden mb-4">
            <label className="relative block">
              <Search className="w-4 h-4 text-[#6B8077] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search students, classes, receipts..."
                className="w-full h-11 pl-10 pr-4 rounded-lg bg-white border border-[#D4E2DA] text-base text-[#17241F]"
              />
            </label>
          </div>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#DDE8E2] grid grid-flow-col auto-cols-fr"
      >
        {mobileTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-[#0F5132] bg-[#F2F7F4]' : 'text-[#5A6E65]'
              }`}
            >
              <span>{tab.icon}</span>
              <span className="truncate max-w-full">{tab.shortLabel || tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
