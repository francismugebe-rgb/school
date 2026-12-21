import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthMode, AuthScreen } from './components/AuthScreen';
import { BursarDashboard } from './components/BursarDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibrarianDashboard } from './components/LibrarianDashboard';
import { ParentDashboard } from './components/ParentDashboard';
import { PublicPage, PublicWebsite } from './components/PublicWebsite';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import {
  createUserProfile,
  fetchClasses,
  fetchEvents,
  fetchSchoolSettings,
  fetchUserProfile,
  updateUserProfileByAdmin,
} from './lib/db';
import { auth, testConnection } from './lib/firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, DEFAULT_SCHOOL_SETTINGS } from './lib/defaults';
import { SchoolClass, SchoolEvent, SchoolSettings, UserProfile } from './types';

type AppView = 'public' | 'auth' | 'dashboard';

export default function App() {
  const [school, setSchool] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [publicClasses, setPublicClasses] = useState<SchoolClass[]>([]);
  const [publicEvents, setPublicEvents] = useState<SchoolEvent[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [view, setView] = useState<AppView>('public');
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  useEffect(() => {
    testConnection();
    fetchSchoolSettings().then(setSchool);
    fetchClasses()
      .then(setPublicClasses)
      .catch(() => setPublicClasses([]));
    fetchEvents()
      .then(setPublicEvents)
      .catch(() => setPublicEvents([]));

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          let profile = await fetchUserProfile(fbUser.uid);
          const isSuperAdminOwner =
            fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
            fbUser.emailVerified;

          if (!profile && isSuperAdminOwner) {
            profile = {
              uid: fbUser.uid,
              fullName: fbUser.displayName || 'Super Admin',
              email: fbUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
              phone: fbUser.phoneNumber || '',
              role: 'admin',
              childAdmissionNumbers: [],
            };
            await createUserProfile(profile);
          } else if (profile && isSuperAdminOwner && profile.role !== 'admin') {
            await updateUserProfileByAdmin(fbUser.uid, {
              fullName: profile.fullName,
              phone: profile.phone,
              role: 'admin',
              childAdmissionNumbers: profile.childAdmissionNumbers || [],
            });
            profile = { ...profile, role: 'admin' };
          }

          if (profile) {
            setUserProfile(profile);
            setView('dashboard');
          }
        } catch {
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // Keep browser document title synced with customizable school name
  useEffect(() => {
    document.title = `${school.schoolName} — School Portal & Website | Harare`;
  }, [school.schoolName]);

  const handleOpenAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthComplete = (profile: UserProfile) => {
    setUserProfile(profile);
    setView('dashboard');
    fetchSchoolSettings().then(setSchool);
    fetchClasses()
      .then(setPublicClasses)
      .catch(() => {});
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setUserProfile(null);
    setView('public');
    setPublicPage('home');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto border-4 border-[#0F5132]/20 border-t-[#0F5132] rounded-full animate-spin" />
          <p className="text-sm font-semibold text-[#0B3D2E]">Loading {school.schoolName}...</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {view === 'auth' && !userProfile && (
        <AuthScreen
          school={school}
          classes={publicClasses}
          initialMode={authMode}
          onBackHome={() => setView('public')}
          onAuthComplete={handleAuthComplete}
        />
      )}

      {view === 'dashboard' && userProfile && (
        <>
          {['admin', 'headmaster', 'secretary'].includes(userProfile.role) && (
            <AdminDashboard
              school={school}
              user={userProfile}
              onSchoolUpdated={setSchool}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
          {['bursar', 'accountant'].includes(userProfile.role) && (
            <BursarDashboard
              school={school}
              user={userProfile}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
          {userProfile.role === 'librarian' && (
            <LibrarianDashboard
              school={school}
              user={userProfile}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
          {userProfile.role === 'teacher' && (
            <TeacherDashboard
              school={school}
              user={userProfile}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
          {userProfile.role === 'parent' && (
            <ParentDashboard
              school={school}
              user={userProfile}
              onUserUpdated={setUserProfile}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
          {userProfile.role === 'student' && (
            <StudentDashboard
              school={school}
              user={userProfile}
              onSignOut={handleSignOut}
              onViewPublicSite={() => setView('public')}
            />
          )}
        </>
      )}

      {(view === 'public' || (view === 'auth' && userProfile) || (view === 'dashboard' && !userProfile)) && (
        <PublicWebsite
          school={school}
          classes={publicClasses}
          events={publicEvents}
          activePage={publicPage}
          onNavigate={setPublicPage}
          onOpenAuth={handleOpenAuth}
          isSignedIn={Boolean(userProfile)}
          onGoToDashboard={() => setView('dashboard')}
        />
      )}
    </ErrorBoundary>
  );
}
