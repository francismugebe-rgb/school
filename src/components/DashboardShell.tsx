import { useEffect, useState } from 'react';
import { Crown, Globe, LogOut, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, ROLE_LABELS } from '../lib/defaults';
import { SchoolSettings, UserProfile } from '../types';
import { SchoolLogo } from './SchoolLogo';

export interface NavTab {
  id: string;
  label: string;
  shortLabel?: string;
  section?: string;
  badge?: number;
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ecc_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ecc_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage restriction
    }
  }, [darkMode]);

  const isSuperAdmin =
    user.role === 'admin' &&
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const portalLabel = isSuperAdmin
    ? 'Super Admin'
    : `${ROLE_LABELS[user.role] || 'School'} Portal`;

  // Group tabs by optional section preserving order
  const sections: { title?: string; items: NavTab[] }[] = [];
  tabs.forEach((tab) => {
    const last = sections[sections.length - 1];
    if (last && last.title === tab.section) {
      last.items.push(tab);
    } else {
      sections.push({ title: tab.section, items: [tab] });
    }
  });

  // On phone bottom nav: if > 5 tabs, show 4 primary + "More" drawer button
  const hasOverflow = tabs.length > 5;
  const mobilePrimaryTabs = hasOverflow ? tabs.slice(0, 4) : tabs;

  const handleSelect = (tabId: string) => {
    onSelectTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F3FAF5] dark:bg-[#081C11] text-[#112419] dark:text-[#E7F4EC] flex flex-col lg:flex-row transition-colors overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#074422] text-white border-r-2 border-[#C69B33]/50">
        <div className="p-5 border-b border-white/15 bg-[#006B2E]">
          <SchoolLogo
            logoUrl={school.logoUrl}
            schoolName={school.schoolName}
            lightText
            showMotto={portalLabel}
          />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Dashboard navigation">
          {sections.map((section, idx) => (
            <div key={section.title || `sec-${idx}`} className="space-y-1">
              {section.title && (
                <p className="px-3 pb-1 text-[11px] font-bold tracking-[0.08em] uppercase text-[#A5D3B6]">
                  {section.title}
                </p>
              )}
              {section.items.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelect(tab.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-[14px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C69B33] text-[#053318] font-bold'
                        : 'text-[#E3F3E8] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="shrink-0">{tab.icon}</span>
                      <span className="truncate">{tab.label}</span>
                    </span>
                    {tab.badge && tab.badge > 0 ? (
                      <span
                        className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                          active ? 'bg-[#053318] text-[#F2DFAA]' : 'bg-[#C69B33] text-[#053318]'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 bg-[#053318]">
          <div className="px-2 pb-2">
            <p className="text-sm font-semibold text-white flex items-center gap-1.5 truncate">
              {isSuperAdmin && <Crown className="w-4 h-4 text-[#EBD8A2] shrink-0" />}
              <span className="truncate">{user.fullName}</span>
            </p>
            <p className="text-xs text-[#C6DCD0] truncate mt-0.5">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onViewPublicSite}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#DCE9E2] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>School Website</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#F7D7D7] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[272px] flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white dark:bg-[#0F241C] border-b border-[#DDE8E2] dark:border-[#1E3B2F] transition-colors">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 lg:hidden">
              <SchoolLogo
                logoUrl={school.logoUrl}
                schoolName={school.schoolName}
                size="sm"
                lightText={darkMode}
              />
            </div>

            <div className="hidden lg:flex items-center gap-2.5 text-sm text-[#4F635B] dark:text-[#9EB8AA] min-w-0">
              {isSuperAdmin && <Crown className="w-4 h-4 text-[#C9972C] shrink-0" />}
              <span className="font-bold text-[#0B3D2E] dark:text-white">{portalLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {school.currentTerm} {school.academicYear}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{school.city}</span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <label className="relative hidden sm:block w-56 lg:w-72">
                <Search className="w-4 h-4 text-[#6B8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search students, receipts..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F2F7F4] dark:bg-[#173227] border border-transparent focus:border-[#0F5132] focus:bg-white dark:focus:bg-[#1D3E30] text-sm text-[#17241F] dark:text-white"
                />
              </label>

              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DCE6E0] dark:border-[#244336] text-[#0B3D2E] dark:text-[#EBD8A2] hover:bg-[#F2F7F4] dark:hover:bg-[#173227] cursor-pointer transition-colors"
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={darkMode ? 'Light mode' : 'Dark mode'}
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DCE6E0] dark:border-[#244336] text-[#0B3D2E] dark:text-white cursor-pointer"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto min-w-0">
          <div className="sm:hidden mb-4">
            <label className="relative block">
              <Search className="w-4 h-4 text-[#6B8077] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search students, classes, receipts..."
                className="w-full h-11 pl-10 pr-4 rounded-lg bg-white dark:bg-[#132920] border border-[#D4E2DA] dark:border-[#244336] text-base text-[#17241F] dark:text-white"
              />
            </label>
          </div>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-[#0F241C] border-t border-[#DDE8E2] dark:border-[#1E3B2F] grid grid-flow-col auto-cols-fr"
      >
        {mobilePrimaryTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelect(tab.id)}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-[#0F5132] dark:text-[#EBD8A2] bg-[#F2F7F4] dark:bg-[#183428]'
                  : 'text-[#5A6E65] dark:text-[#9EB8AA]'
              }`}
            >
              <span>{tab.icon}</span>
              <span className="truncate max-w-full">{tab.shortLabel || tab.label}</span>
            </button>
          );
        })}

        {hasOverflow && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[60px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              mobileMenuOpen || !mobilePrimaryTabs.some((t) => t.id === activeTab)
                ? 'text-[#0F5132] bg-[#F2F7F4]'
                : 'text-[#5A6E65]'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        )}
      </nav>

      {/* Mobile Full Menu Sheet */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end">
          <div className="w-full max-h-[85vh] bg-[#0B3D2E] text-white rounded-t-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                {isSuperAdmin && <Crown className="w-4 h-4 text-[#EBD8A2] shrink-0" />}
                <span className="font-bold text-base truncate">{portalLabel} Menu</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-white/80 hover:text-white cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {sections.map((section, idx) => (
                <div key={section.title || `msec-${idx}`} className="space-y-1">
                  {section.title && (
                    <p className="px-2 pb-1 text-[11px] font-bold tracking-[0.08em] uppercase text-[#9AC0AC]">
                      {section.title}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-1">
                    {section.items.map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => handleSelect(tab.id)}
                          className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm font-medium cursor-pointer ${
                            active ? 'bg-[#C9972C] text-[#06281E] font-bold' : 'text-[#DCE9E2] hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            {tab.icon}
                            <span>{tab.label}</span>
                          </span>
                          {tab.badge && tab.badge > 0 ? (
                            <span className="text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md bg-[#C9972C] text-[#06281E]">
                              {tab.badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-white/10 bg-[#082E22] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onViewPublicSite();
                }}
                className="flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/10 text-sm font-semibold text-white cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>Website</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="flex items-center justify-center gap-2 py-2.5 rounded-lg bg-red-900/50 text-sm font-semibold text-[#FDE8E8] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
