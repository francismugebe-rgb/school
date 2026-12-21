import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, ExternalLink, ShieldCheck } from 'lucide-react';
import { createUserProfile, fetchUserProfile, updateUserProfileByAdmin } from '../lib/db';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/defaults';
import { auth, firebaseProjectId, googleProvider } from '../lib/firebase';
import { SchoolSettings, UserProfile } from '../types';
import { SchoolLogo } from './SchoolLogo';

export type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthScreenProps {
  school: SchoolSettings;
  initialMode: AuthMode;
  onBackHome: () => void;
  onAuthComplete: (profile: UserProfile) => void;
}

export function AuthScreen({ school, initialMode, onBackHome, onAuthComplete }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [childAdmission, setChildAdmission] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailAuthDisabledHelp, setEmailAuthDisabledHelp] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setEmailAuthDisabledHelp(true);
      return 'Email & Password sign-in needs to be enabled in your Firebase Console first.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password. Please check your details or reset your password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please log in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a stronger password (at least 6 characters).';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    return (err as Error)?.message || 'Sign in failed. Please try again.';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setEmailAuthDisabledHelp(false);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      let profile = await fetchUserProfile(cred.user.uid);
      const isOwner =
        cred.user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
        cred.user.emailVerified;
      if (!profile) {
        profile = {
          uid: cred.user.uid,
          fullName: cred.user.displayName || (isOwner ? 'Super Admin' : email.split('@')[0]),
          email: cred.user.email || email.trim(),
          phone: '',
          role: isOwner ? 'admin' : 'parent',
          childAdmissionNumbers: [],
        };
        await createUserProfile(profile);
      } else if (isOwner && profile.role !== 'admin') {
        await updateUserProfileByAdmin(cred.user.uid, {
          fullName: profile.fullName,
          phone: profile.phone,
          role: 'admin',
          childAdmissionNumbers: profile.childAdmissionNumbers || [],
        });
        profile = { ...profile, role: 'admin' };
      }
      onAuthComplete(profile);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailAuthDisabledHelp(false);

    if (!fullName.trim() || !phone.trim()) {
      setError('Please enter your full name and phone number.');
      return;
    }
    if (!childAdmission.trim()) {
      setError('Please enter your child’s Admission Number issued by the school.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const childList = childAdmission
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const newProfile: UserProfile = {
        uid: cred.user.uid,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        role: 'parent',
        childAdmissionNumbers: childList,
      };
      await createUserProfile(newProfile);
      onAuthComplete(newProfile);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResetSent(false);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      let profile = await fetchUserProfile(cred.user.uid);
      const isOwner =
        cred.user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
        cred.user.emailVerified;
      if (!profile) {
        profile = {
          uid: cred.user.uid,
          fullName: cred.user.displayName || (isOwner ? 'Super Admin' : 'School User'),
          email: cred.user.email || '',
          phone: cred.user.phoneNumber || '',
          role: isOwner ? 'admin' : 'parent',
          childAdmissionNumbers: [],
        };
        await createUserProfile(profile);
      } else if (isOwner && profile.role !== 'admin') {
        await updateUserProfileByAdmin(cred.user.uid, {
          fullName: profile.fullName,
          phone: profile.phone,
          role: 'admin',
          childAdmissionNumbers: profile.childAdmissionNumbers || [],
        });
        profile = { ...profile, role: 'admin' };
      }
      onAuthComplete(profile);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-[#DDE8E2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-4">
          <SchoolLogo
            logoUrl={school.logoUrl}
            schoolName={school.schoolName}
            onClick={onBackHome}
          />
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0B3D2E] hover:bg-[#EBF3EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Website
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Card */}
        <section className="lg:col-span-7 bg-white border border-[#DDE8E2] rounded-xl p-6 sm:p-8">
          {/* Tabs */}
          <div className="flex items-center gap-1 p-1 bg-[#F2F7F4] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setResetSent(false);
              }}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0B3D2E] shadow-sm' : 'text-[#4F635B]'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setResetSent(false);
              }}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'signup' ? 'bg-white text-[#0B3D2E] shadow-sm' : 'text-[#4F635B]'
              }`}
            >
              Parent Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm leading-relaxed">
              <p className="font-semibold">{error}</p>
              {emailAuthDisabledHelp && (
                <div className="mt-2 pt-2 border-t border-red-200 text-xs space-y-1.5">
                  <p>
                    1. Open Firebase Console Authentication → Sign-in method.
                    2. Click <strong>Email/Password</strong>, switch <strong>Enable</strong> on, and click Save.
                  </p>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline text-red-900"
                  >
                    Open Firebase Console
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0B3D2E]">Portal Login</h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Sign in with your school email and password.
                </p>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Email Address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.ac.zw"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                  }}
                  className="text-sm font-semibold text-[#0F5132] hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Login to Portal'}
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0B3D2E]">Parent Registration</h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Link your parent account to your child’s Admission Number.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Full Name *</span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Phone Number *</span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+263 772 000 000"
                    className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Email Address *</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="parent@example.co.zw"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Password *</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">
                  Child Admission Number *
                </span>
                <input
                  type="text"
                  required
                  value={childAdmission}
                  onChange={(e) => setChildAdmission(e.target.value)}
                  placeholder="Enter admission number (comma-separate multiple)"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base font-mono bg-white"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Create Parent Account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0B3D2E]">Reset Your Password</h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Enter your account email and we will send a password reset link.
                </p>
              </div>

              {resetSent && (
                <div className="p-4 rounded-lg bg-[#E5F1EA] text-[#0B3D2E] text-sm font-medium flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Password reset link sent to {email}. Check your inbox.</span>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Email Address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.ac.zw"
                  className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Sending Reset Link...' : 'Send Reset Email'}
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2.5 text-sm font-semibold text-[#4F635B] hover:text-[#0B3D2E] cursor-pointer"
              >
                Return to Login
              </button>
            </form>
          )}

          <div className="mt-6 pt-6 border-t border-[#E6EFEA]">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full h-12 border border-[#C8D8D0] bg-white hover:bg-[#F7FAF8] text-[#17241F] text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Continue with Google Account
            </button>
          </div>
        </section>

        {/* Access Information Column */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-[#0B3D2E] text-white rounded-xl p-6 space-y-3">
            <ShieldCheck className="w-7 h-7 text-[#EBD8A2]" />
            <h2 className="text-xl font-bold">Role-Protected Access</h2>
            <p className="text-sm text-[#D6E5DD] leading-relaxed">
              Each person signs into their own secure portal. Accounts for <strong>Teachers</strong>, <strong>Bursars</strong>, <strong>Students</strong>, and additional <strong>Admins</strong> are created directly by the School Admin.
            </p>
          </div>

          <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-3 text-sm text-[#3B4E46]">
            <h3 className="font-bold text-[#0B3D2E] text-base">Need Login Help?</h3>
            <p className="leading-relaxed">
              Parents can register with the child’s official Admission Number from the school office. Staff and students should use the email and password issued by the Administrator.
            </p>
            <div className="pt-2 border-t border-[#E6EFEA] space-y-1 text-xs text-[#4F635B]">
              <p className="tabular-nums">{school.phone}</p>
              <p>{school.email}</p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
