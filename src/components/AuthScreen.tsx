import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, ExternalLink, ShieldCheck } from 'lucide-react';
import {
  createUserProfile,
  fetchUserProfile,
  submitEnquiry,
  updateUserProfileByAdmin,
} from '../lib/db';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/defaults';
import { auth, firebaseProjectId, googleProvider } from '../lib/firebase';
import { formatUsd } from '../lib/grading';
import { SchoolClass, SchoolSettings, UserProfile } from '../types';
import { SchoolLogo } from './SchoolLogo';

export type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthScreenProps {
  school: SchoolSettings;
  classes?: SchoolClass[];
  initialMode: AuthMode;
  onBackHome: () => void;
  onAuthComplete: (profile: UserProfile) => void;
}

const FORM_LEVELS = [1, 2, 3, 4, 5, 6];

export function AuthScreen({
  school,
  classes = [],
  initialMode,
  onBackHome,
  onAuthComplete,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [signupType, setSignupType] = useState<'enroll' | 'link'>('enroll');

  // Parent account details
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [childAdmission, setChildAdmission] = useState('');

  // New child enrolment fields
  const [studentName, setStudentName] = useState('');
  const [studentGender, setStudentGender] = useState<'Male' | 'Female'>('Male');
  const [studentDob, setStudentDob] = useState('2012-05-15');
  const [formLevel, setFormLevel] = useState<number>(1);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailAuthDisabledHelp, setEmailAuthDisabledHelp] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const classesForForm = classes.filter((c) => c.level === formLevel);
  const activeClassesList = classesForForm.length > 0 ? classesForForm : classes;
  const chosenClass =
    activeClassesList.find((c) => c.id === selectedClassId) || activeClassesList[0] || null;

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

    if (!firstName.trim() || !surname.trim() || !phone.trim() || !address.trim()) {
      setError('Please enter your Name, Surname, Phone Number, and Home Address.');
      return;
    }
    if (signupType === 'link' && !childAdmission.trim()) {
      setError('Please enter your child’s Admission Number issued by the school.');
      return;
    }
    if (signupType === 'enroll' && !studentName.trim()) {
      setError('Please enter the student’s full name to submit enrolment.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const combinedName = `${firstName.trim()} ${surname.trim()}`.trim();
      const childList =
        signupType === 'link'
          ? childAdmission
              .split(',')
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean)
          : [];

      const newProfile: UserProfile = {
        uid: cred.user.uid,
        fullName: combinedName,
        firstName: firstName.trim(),
        surname: surname.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        role: 'parent',
        childAdmissionNumbers: childList,
      };
      await createUserProfile(newProfile);

      if (signupType === 'enroll') {
        const classNameLabel = chosenClass ? chosenClass.name : `Form ${formLevel}`;
        await submitEnquiry({
          type: 'admission',
          fullName: combinedName,
          parentFirstName: firstName.trim(),
          parentSurname: surname.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          address: address.trim(),
          parentUid: cred.user.uid,
          formLevel: `Form ${formLevel}`,
          classId: chosenClass?.id || '',
          className: classNameLabel,
          classApplied: classNameLabel,
          studentName: studentName.trim(),
          studentGender,
          studentDob,
          selectedSubjects: chosenClass?.subjects || [],
          message:
            notes.trim() ||
            `Online enrolment submitted by ${combinedName} (${address.trim()}) for ${studentName.trim()} into ${classNameLabel}.`,
        });
      }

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
    <div className="min-h-screen fifc-lattice flex flex-col">
      <header className="bg-white border-b-2 border-[#C69B33]/40 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-4">
          <SchoolLogo
            logoUrl={school.logoUrl}
            schoolName={school.schoolName}
            onClick={onBackHome}
          />
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#007A33] hover:bg-[#EAF6EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Website
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 bg-white border border-[#DDE8E2] rounded-xl p-6 sm:p-8">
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
              Parent Sign Up &amp; Enrol
            </button>
          </div>

          {error && (
            <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm leading-relaxed">
              <p className="font-semibold">{error}</p>
              {emailAuthDisabledHelp && (
                <div className="mt-2 pt-2 border-t border-red-200 text-xs space-y-1.5">
                  <p>
                    1. Open Firebase Console Authentication → Sign-in method. 2. Click{' '}
                    <strong>Email/Password</strong>, switch <strong>Enable</strong> on, and click Save.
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
                <h1 className="text-2xl font-bold text-[#0B3D2E]">Parent Sign Up</h1>
                <p className="text-sm text-[#4F635B] mt-1">
                  Enter your Name, Surname, Phone Number, and Address to register and enrol your child.
                </p>
              </div>

              <div className="flex items-center gap-2 p-1 bg-[#F2F7F4] rounded-lg">
                <button
                  type="button"
                  onClick={() => setSignupType('enroll')}
                  className={`flex-1 py-2 text-xs font-bold rounded-md cursor-pointer ${
                    signupType === 'enroll' ? 'bg-[#0F5132] text-white' : 'text-[#4F635B]'
                  }`}
                >
                  Enrol New Child
                </button>
                <button
                  type="button"
                  onClick={() => setSignupType('link')}
                  className={`flex-1 py-2 text-xs font-bold rounded-md cursor-pointer ${
                    signupType === 'link' ? 'bg-[#0F5132] text-white' : 'text-[#4F635B]'
                  }`}
                >
                  Already Enrolled (Link ID)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Name (First Name) *</span>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Rudo"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Surname *</span>
                  <input
                    type="text"
                    required
                    value={surname}
                    onChange={(e) => setSurname(e.target.value)}
                    placeholder="e.g. Moyo"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Phone Number *</span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+263 772 000 000"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Email Address *</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="parent@example.co.zw"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Home Address *</span>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House number, street, suburb, Harare"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#17241F]">Create Password *</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                />
              </label>

              {signupType === 'enroll' ? (
                <div className="p-4 rounded-xl bg-[#F2F7F4] border border-[#DDE8E2] space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0F5132]">
                    Student Details &amp; Form / Class Selection
                  </p>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#17241F]">Student Full Name *</span>
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="e.g. Tadiwa Moyo"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#17241F]">Gender</span>
                      <select
                        value={studentGender}
                        onChange={(e) => setStudentGender(e.target.value as 'Male' | 'Female')}
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#17241F]">Date of Birth</span>
                      <input
                        type="date"
                        value={studentDob}
                        onChange={(e) => setStudentDob(e.target.value)}
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#17241F]">Form *</span>
                      <select
                        value={formLevel}
                        onChange={(e) => {
                          setFormLevel(Number(e.target.value));
                          setSelectedClassId('');
                        }}
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                      >
                        {FORM_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            Form {lvl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#17241F]">Class *</span>
                      <select
                        value={chosenClass?.id || ''}
                        onChange={(e) => setSelectedClassId(e.target.value)}
                        className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                      >
                        {activeClassesList.length > 0 ? (
                          activeClassesList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({formatUsd(c.termFeeUsd)}/term)
                            </option>
                          ))
                        ) : (
                          <option value="">Form {formLevel} (Admin assigns stream)</option>
                        )}
                      </select>
                    </label>
                  </div>
                  {chosenClass && chosenClass.subjects.length > 0 && (
                    <p className="text-xs text-[#3B4E46]">
                      <strong>Class Subjects:</strong> {chosenClass.subjects.join(', ')}
                    </p>
                  )}
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#17241F]">
                      Previous School / Notes (optional)
                    </span>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Previous school, transfer note, or medical info"
                      className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] text-sm bg-white"
                    />
                  </label>
                </div>
              ) : (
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
                    className="w-full h-11 px-3.5 rounded-lg border border-[#C8D8D0] text-sm font-mono bg-white"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
              >
                {loading
                  ? 'Submitting...'
                  : signupType === 'enroll'
                    ? 'Create Account & Submit Enrolment'
                    : 'Create Parent Account'}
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

        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-[#0B3D2E] text-white rounded-xl p-6 space-y-4">
            <ShieldCheck className="w-7 h-7 text-[#EBD8A2]" />
            <h2 className="text-xl font-bold">How Enrolment Flows</h2>
            <ol className="text-sm text-[#D6E5DD] space-y-2.5 list-decimal list-inside">
              <li>
                <strong className="text-white">Parent Signs Up &amp; Enrols</strong> (Name, Surname, Phone, Address, Form &amp; Class)
              </li>
              <li>
                <strong className="text-white">Class Teacher Accepts</strong> the learner into the class
              </li>
              <li>
                <strong className="text-white">Headmaster Accepts</strong> &amp; confirms subjects
              </li>
              <li>
                <strong className="text-white">Bursar Accepts &amp; Updates Fees</strong> (receipt issued if deposit paid)
              </li>
              <li>
                <strong className="text-white">Subjects, Attendance &amp; Report</strong> are automatically generated
              </li>
            </ol>
          </div>

          <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-3 text-sm text-[#3B4E46]">
            <h3 className="font-bold text-[#0B3D2E] text-base">Need Login Help?</h3>
            <p className="leading-relaxed">
              Staff and students use the email and password issued by the Administrator. Parents can track every approval step inside their Parent Portal immediately after signing up.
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
