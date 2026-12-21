import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MapPin,
  Menu,
  Phone,
  X,
} from 'lucide-react';
import { SCHOOL_ASSETS } from '../lib/assets';
import { submitEnquiry } from '../lib/db';
import { formatUsd } from '../lib/grading';
import { SchoolClass, SchoolEvent, SchoolSettings } from '../types';
import { SchoolLogo } from './SchoolLogo';

export type PublicPage = 'home' | 'about' | 'admissions' | 'contact';

interface PublicWebsiteProps {
  school: SchoolSettings;
  classes: SchoolClass[];
  events?: SchoolEvent[];
  activePage: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  isSignedIn: boolean;
  onGoToDashboard: () => void;
}

const DEFAULT_FEE_GUIDE = [
  { name: 'Form 1 & Form 2', fee: 350, note: 'Junior Secondary (ZIMSEC)' },
  { name: 'Form 3 & Form 4', fee: 420, note: 'O-Level Sciences, Arts & Commercials' },
  { name: 'Form 5 & Form 6', fee: 580, note: 'A-Level Advanced Studies' },
];

export function PublicWebsite({
  school,
  classes,
  events = [],
  activePage,
  onNavigate,
  onOpenAuth,
  isSignedIn,
  onGoToDashboard,
}: PublicWebsiteProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Admissions / Contact enquiry form state
  const [fullName, setFullName] = useState('');
  const [parentFirstName, setParentFirstName] = useState('');
  const [parentSurname, setParentSurname] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentGender, setStudentGender] = useState<'Male' | 'Female'>('Male');
  const [studentDob, setStudentDob] = useState('2012-05-15');
  const [formLevel, setFormLevel] = useState<number>(1);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const classesForForm = classes.filter((c) => c.level === formLevel);
  const selectableClasses = classesForForm.length > 0 ? classesForForm : classes;
  const chosenClass =
    selectableClasses.find((c) => c.id === selectedClassId) || selectableClasses[0] || null;

  const navItems: { id: PublicPage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About' },
    { id: 'admissions', label: 'Admissions' },
    { id: 'contact', label: 'Contact' },
  ];

  const handlePageChange = (page: PublicPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    setSubmitSuccess(null);
    setSubmitError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitForm = async (e: React.FormEvent, type: 'admission' | 'contact') => {
    e.preventDefault();
    const resolvedName =
      type === 'admission'
        ? `${parentFirstName.trim()} ${parentSurname.trim()}`.trim()
        : fullName.trim();

    if (!resolvedName || !phone.trim() || !email.trim()) {
      setSubmitError('Please fill in all required fields.');
      return;
    }
    if (type === 'admission' && (!address.trim() || !studentName.trim())) {
      setSubmitError('Please enter your Home Address and the Student Full Name.');
      return;
    }
    if (type === 'contact' && !message.trim()) {
      setSubmitError('Please enter your message.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const classLabel = chosenClass ? chosenClass.name : `Form ${formLevel}`;
      const referenceNumber = await submitEnquiry({
        type,
        fullName: resolvedName,
        parentFirstName: type === 'admission' ? parentFirstName.trim() : undefined,
        parentSurname: type === 'admission' ? parentSurname.trim() : undefined,
        phone,
        email,
        address: type === 'admission' ? address.trim() : undefined,
        formLevel: type === 'admission' ? `Form ${formLevel}` : undefined,
        classId: type === 'admission' ? chosenClass?.id || '' : undefined,
        className: type === 'admission' ? classLabel : undefined,
        classApplied: type === 'admission' ? classLabel : '',
        studentName: type === 'admission' ? studentName : '',
        studentGender: type === 'admission' ? studentGender : undefined,
        studentDob: type === 'admission' ? studentDob : undefined,
        selectedSubjects: type === 'admission' ? chosenClass?.subjects || [] : undefined,
        message:
          message.trim() ||
          `Online enrolment for ${studentName.trim()} into ${classLabel}. Address: ${address.trim()}.`,
      });
      setSubmitSuccess(
        type === 'admission'
          ? `Thank you. Your enrolment for ${studentName} (${classLabel}) has been submitted to the Class Teacher → Headmaster → Bursar queue. Reference: ${referenceNumber}.`
          : `Thank you. Your message has been sent to our school office (Ref: ${referenceNumber}).`,
      );
      setFullName('');
      setParentFirstName('');
      setParentSurname('');
      setPhone('');
      setEmail('');
      setAddress('');
      setStudentName('');
      setMessage('');
    } catch {
      setSubmitError('We could not send your form right now. Please call our school office directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col fifc-lattice text-[#112419]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b-2 border-[#C69B33]/40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
          <SchoolLogo
            logoUrl={school.logoUrl}
            schoolName={school.schoolName}
            onClick={() => handlePageChange('home')}
          />

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePageChange(item.id)}
                className={`text-[15px] font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
                  activePage === item.id
                    ? 'text-[#0B3D2E] border-[#C9972C]'
                    : 'text-[#4F635B] border-transparent hover:text-[#0B3D2E]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onGoToDashboard}
                className="px-5 py-2.5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Go to Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-4 py-2.5 text-sm font-semibold text-[#007A33] hover:bg-[#EAF6EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="px-5 py-2.5 bg-[#008A3D] hover:bg-[#006B2E] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden w-11 h-11 rounded-lg border border-[#DCE6E0] flex items-center justify-center text-[#0B3D2E] cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#DDE8E2] px-4 py-4 space-y-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePageChange(item.id)}
                className={`w-full text-left px-4 py-3 rounded-lg text-base font-medium cursor-pointer ${
                  activePage === item.id
                    ? 'bg-[#EBF3EE] text-[#0B3D2E]'
                    : 'text-[#4F635B] hover:bg-[#F4F8F6]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-3 border-t border-[#DDE8E2] grid grid-cols-2 gap-3">
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={onGoToDashboard}
                  className="col-span-2 py-3 bg-[#0F5132] text-white font-semibold rounded-lg text-base cursor-pointer"
                >
                  Go to Dashboard
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="py-3 border border-[#0F5132] text-[#0F5132] font-semibold rounded-lg text-base cursor-pointer"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="py-3 bg-[#0F5132] text-white font-semibold rounded-lg text-base cursor-pointer"
                  >
                    Sign Up
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {activePage === 'home' && (
          <>
            {/* Hero Section */}
            <section className="relative bg-[#074422] text-white overflow-hidden">
              <div className="absolute inset-0">
                <img
                  src={SCHOOL_ASSETS.heroCampus}
                  alt={`${school.schoolName} campus in Harare`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center opacity-40"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#053318]/95 via-[#006B2E]/88 to-[#008A3D]/55" />
              </div>

              <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-32">
                <div className="max-w-2xl">
                  <p className="text-sm sm:text-base font-semibold text-[#EBD8A2] mb-4">
                    {school.city} · Motto: “{school.motto}”
                  </p>
                  <h1 className="font-serif text-3xl sm:text-5xl lg:text-[52px] font-semibold leading-[1.12] tracking-tight text-white mb-6">
                    {school.welcomeTitle}
                  </h1>
                  <p className="text-base sm:text-lg text-[#E8F5EC] leading-relaxed mb-8">
                    {school.welcomeMessage}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <button
                      type="button"
                      onClick={() => handlePageChange('admissions')}
                      className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-[#C69B33] hover:bg-[#B58923] text-[#053318] font-bold text-base rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Enrol Your Child
                      <ArrowRight className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-white/10 hover:bg-white/20 border border-white/35 text-white font-semibold text-base rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open School Portal
                    </button>
                  </div>
                </div>
              </div>

              {/* Curved gold-trimmed wave echoing the official college banner */}
              <div className="absolute bottom-0 left-0 right-0 leading-none pointer-events-none" aria-hidden="true">
                <svg
                  viewBox="0 0 1440 72"
                  className="w-full h-10 sm:h-14 lg:h-[68px] block"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0,40 C240,8 480,68 720,38 C960,8 1200,62 1440,26 L1440,72 L0,72 Z"
                    fill="#C69B33"
                  />
                  <path
                    d="M0,47 C240,15 480,75 720,45 C960,15 1200,69 1440,33 L1440,72 L0,72 Z"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>
            </section>

            {/* Quick Stats Strip */}
            <section className="bg-white border-b border-[#D4E6DA]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
                <div>
                  <p className="text-2xl sm:text-3xl font-bold text-[#007A33] tabular-nums">Form 1–6</p>
                  <p className="text-sm text-[#455F50] mt-1">Secondary &amp; Advanced Level</p>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-bold text-[#007A33]">ZIMSEC</p>
                  <p className="text-sm text-[#455F50] mt-1">&amp; Cambridge Curriculum</p>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-bold text-[#007A33] tabular-nums">USD Fees</p>
                  <p className="text-sm text-[#455F50] mt-1">Cash, EcoCash, Bank &amp; Paynow</p>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-bold text-[#007A33] tabular-nums">Mon–Fri</p>
                  <p className="text-sm text-[#455F50] mt-1">8:00 AM – 4:00 PM · {school.phone}</p>
                </div>
              </div>
            </section>

            {/* Official College Banner & Office Hours */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16">
              <div className="bg-white border border-[#D4E6DA] rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-[#F9FCFA] p-2 sm:p-4">
                  <img
                    src={SCHOOL_ASSETS.banner}
                    alt="Forward In Faith Christian College Official Banner and Office Hours"
                    className="w-full h-auto rounded-xl object-contain block mx-auto"
                  />
                </div>
              </div>
            </section>

            {/* Photos Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
              <div className="max-w-2xl mb-10">
                <p className="text-sm font-semibold text-[#996B0C] mb-2">Life at {school.schoolName}</p>
                <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0B3D2E] mb-3">
                  A calm, focused campus built for learning
                </h2>
                <p className="text-base text-[#4F635B] leading-relaxed">
                  From well-equipped classrooms and our sunlit library to manicured cricket and athletics grounds, every student has room to grow.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <figure className="bg-white border border-[#DDE8E2] rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#E5F1EA] overflow-hidden">
                    <img
                      src={SCHOOL_ASSETS.classroom}
                      alt="Students collaborating in class"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <figcaption className="p-5">
                    <h3 className="text-lg font-bold text-[#0B3D2E] mb-1">Engaged Classrooms</h3>
                    <p className="text-sm text-[#4F635B] leading-relaxed">
                      Dedicated teachers guiding small classes through Mathematics, Sciences, Languages, and Commercial subjects.
                    </p>
                  </figcaption>
                </figure>

                <figure className="bg-white border border-[#DDE8E2] rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#E5F1EA] overflow-hidden">
                    <img
                      src={SCHOOL_ASSETS.library}
                      alt="School library reading tables"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <figcaption className="p-5">
                    <h3 className="text-lg font-bold text-[#0B3D2E] mb-1">Modern Library &amp; Study</h3>
                    <p className="text-sm text-[#4F635B] leading-relaxed">
                      Quiet reading halls stocked with exam textbooks, research journals, and supervised afternoon prep.
                    </p>
                  </figcaption>
                </figure>

                <figure className="bg-white border border-[#DDE8E2] rounded-xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#E5F1EA] overflow-hidden">
                    <img
                      src={SCHOOL_ASSETS.sports}
                      alt="Cricket and athletics grounds"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <figcaption className="p-5">
                    <h3 className="text-lg font-bold text-[#0B3D2E] mb-1">Sport &amp; Character</h3>
                    <p className="text-sm text-[#4F635B] leading-relaxed">
                      Cricket, football, netball, athletics, and debate teams that build confidence, teamwork, and school pride.
                    </p>
                  </figcaption>
                </figure>
              </div>
            </section>

            {events.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
                <div className="mb-6">
                  <p className="text-sm font-semibold text-[#996B0C] mb-1">School Calendar</p>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B3D2E]">
                    Upcoming School Events
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {events.slice(0, 3).map((evt) => (
                    <div
                      key={evt.id}
                      className={`bg-white border rounded-xl p-5 space-y-1.5 ${
                        evt.category === 'emergency' ? 'border-red-400' : 'border-[#DDE8E2]'
                      }`}
                    >
                      <p
                        className={`text-xs font-bold uppercase tracking-wider ${
                          evt.category === 'emergency' ? 'text-red-700' : 'text-[#996B0C]'
                        }`}
                      >
                        {evt.category} · {evt.date}
                      </p>
                      <h3 className="text-base font-bold text-[#0B3D2E]">{evt.title}</h3>
                      {evt.description && (
                        <p className="text-sm text-[#4F635B] line-clamp-2">{evt.description}</p>
                      )}
                      {evt.location && (
                        <p className="text-xs text-[#6B8077] pt-1">{evt.location}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Contact Details & Enrolment Strip */}
            <section className="bg-white border-y border-[#DDE8E2]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <p className="text-sm font-semibold text-[#996B0C]">Visit or Call Us</p>
                  <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0B3D2E]">
                    Ready to join {school.schoolName}?
                  </h2>
                  <p className="text-base text-[#4F635B] max-w-xl leading-relaxed">
                    Parents, students, teachers, and bursars each have their own secure portal for fees, receipts, attendance, report cards, and announcements.
                  </p>
                  <div className="pt-2 space-y-2 text-[15px] text-[#17241F]">
                    <p className="flex items-center gap-3">
                      <MapPin className="w-5 h-5 text-[#0F5132] shrink-0" />
                      <span>{school.address}</span>
                    </p>
                    <p className="flex items-center gap-3">
                      <Phone className="w-5 h-5 text-[#0F5132] shrink-0" />
                      <span className="tabular-nums">{school.phone}</span>
                    </p>
                    <p className="flex items-center gap-3">
                      <Mail className="w-5 h-5 text-[#0F5132] shrink-0" />
                      <span>{school.email}</span>
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#F2F7F4] border border-[#DDE8E2] rounded-xl p-6 sm:p-8 space-y-4">
                  <h3 className="text-xl font-bold text-[#0B3D2E]">
                    Admissions Open for {school.academicYear}
                  </h3>
                  <p className="text-sm text-[#4F635B] leading-relaxed">
                    {school.currentTerm} places are available for Form 1 through Form 6. Pay tuition easily using Cash, EcoCash, Bank transfer, or Paynow.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handlePageChange('admissions')}
                      className="flex-1 py-3.5 px-5 bg-[#0F5132] hover:bg-[#0B3D2E] text-white font-semibold rounded-lg text-center transition-colors cursor-pointer"
                    >
                      Apply Now
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="flex-1 py-3.5 px-5 bg-white hover:bg-[#F7FAF8] border border-[#0F5132] text-[#0F5132] font-semibold rounded-lg text-center transition-colors cursor-pointer"
                    >
                      Create Account
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activePage === 'about' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                <p className="text-sm font-semibold text-[#996B0C]">About Our School</p>
                <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0B3D2E] leading-tight">
                  {school.schoolName}
                </h1>
                <p className="text-lg italic font-serif text-[#7C5607]">
                  “{school.motto}”
                </p>
                <p className="text-base text-[#4F635B] leading-relaxed">{school.aboutText}</p>
                <div className="pt-2 border-t border-[#DDE8E2]">
                  <p className="text-sm text-[#4F635B]">Headmaster</p>
                  <p className="text-lg font-bold text-[#0B3D2E]">{school.headmasterName}</p>
                </div>
              </div>
              <div className="lg:col-span-5 rounded-xl overflow-hidden border border-[#DDE8E2] min-h-[280px]">
                <img
                  src={SCHOOL_ASSETS.library}
                  alt="School academic environment"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-[#DDE8E2] rounded-xl p-6">
                <h2 className="text-lg font-bold text-[#0B3D2E] mb-2">01. Strong Academics</h2>
                <p className="text-sm text-[#4F635B] leading-relaxed">
                  Structured teaching from Form 1 to Form 6 with regular testing, transparent termly report cards, and class rankings.
                </p>
              </div>
              <div className="bg-white border border-[#DDE8E2] rounded-xl p-6">
                <h2 className="text-lg font-bold text-[#0B3D2E] mb-2">02. Trusted Discipline</h2>
                <p className="text-sm text-[#4F635B] leading-relaxed">
                  Daily attendance tracking keeps parents informed and encourages punctual, respectful study habits.
                </p>
              </div>
              <div className="bg-white border border-[#DDE8E2] rounded-xl p-6">
                <h2 className="text-lg font-bold text-[#0B3D2E] mb-2">03. Open Parent Partnership</h2>
                <p className="text-sm text-[#4F635B] leading-relaxed">
                  Parents can check fee balances, download official receipts, monitor attendance, and read announcements directly from a phone.
                </p>
              </div>
            </div>
          </section>
        )}

        {activePage === 'admissions' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold text-[#996B0C] mb-2">Admissions · {school.academicYear}</p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0B3D2E] mb-4">
                Enrol at {school.schoolName}
              </h1>
              <p className="text-base text-[#4F635B] leading-relaxed">{school.admissionsText}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Fee Guide */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-6">
                  <h2 className="text-xl font-bold text-[#0B3D2E] mb-4">
                    Tuition Fees per Term (USD)
                  </h2>
                  <div className="divide-y divide-[#E6EFEA]">
                    {(classes.length > 0 ? classes : DEFAULT_FEE_GUIDE).map((row) => (
                      <div key={row.name} className="py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <p className="font-semibold text-[#0B3D2E]">{row.name}</p>
                          <p className="text-xs text-[#4F635B]">
                            {'subjects' in row ? row.subjects.slice(0, 3).join(', ') : row.note}
                          </p>
                        </div>
                        <p className="text-lg font-bold text-[#0F5132] tabular-nums shrink-0">
                          {formatUsd('termFeeUsd' in row ? row.termFeeUsd : row.fee)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#FCF8EE] border border-[#EBD8A2] rounded-xl p-6 space-y-2">
                  <h3 className="text-base font-bold text-[#7C5607]">Required Documents</h3>
                  <ul className="text-sm text-[#4F3B12] space-y-1.5 list-disc list-inside">
                    <li>Certified copy of student birth certificate</li>
                    <li>Most recent school report card</li>
                    <li>Two passport-sized photographs</li>
                    <li>Parent or guardian national ID copy</li>
                  </ul>
                </div>
              </div>

              {/* Application Form */}
              <form
                onSubmit={(e) => handleSubmitForm(e, 'admission')}
                className="lg:col-span-7 bg-white border border-[#DDE8E2] rounded-xl p-6 sm:p-8 space-y-5"
              >
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-[#0B3D2E]">Online Student Enrolment</h2>
                  <p className="text-xs text-[#4F635B]">
                    Flow: <strong>1. Parent Enrols</strong> → <strong>2. Class Teacher Accepts</strong> →{' '}
                    <strong>3. Headmaster Accepts</strong> → <strong>4. Bursar Accepts &amp; Updates Fees</strong> →{' '}
                    <strong>5. Subjects, Attendance &amp; Report Ready</strong>
                  </p>
                </div>

                {submitSuccess && (
                  <div className="p-4 rounded-lg bg-[#E5F1EA] text-[#0B3D2E] text-sm font-medium flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>{submitSuccess}</span>
                  </div>
                )}
                {submitError && (
                  <div className="p-4 rounded-lg bg-red-50 text-red-700 text-sm font-medium">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Parent Name *</span>
                    <input
                      type="text"
                      required
                      value={parentFirstName}
                      onChange={(e) => setParentFirstName(e.target.value)}
                      placeholder="e.g. Rudo"
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Parent Surname *</span>
                    <input
                      type="text"
                      required
                      value={parentSurname}
                      onChange={(e) => setParentSurname(e.target.value)}
                      placeholder="e.g. Moyo"
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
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
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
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
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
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
                    className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1.5 sm:col-span-1">
                    <span className="text-sm font-semibold text-[#17241F]">Student Full Name *</span>
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="e.g. Tadiwa Moyo"
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Gender</span>
                    <select
                      value={studentGender}
                      onChange={(e) => setStudentGender(e.target.value as 'Male' | 'Female')}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Date of Birth</span>
                    <input
                      type="date"
                      value={studentDob}
                      onChange={(e) => setStudentDob(e.target.value)}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Form *</span>
                    <select
                      value={formLevel}
                      onChange={(e) => {
                        setFormLevel(Number(e.target.value));
                        setSelectedClassId('');
                      }}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    >
                      {[1, 2, 3, 4, 5, 6].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          Form {lvl} {lvl === 5 ? '(Lower 6)' : lvl === 6 ? '(Upper 6)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Class *</span>
                    <select
                      value={chosenClass?.id || ''}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    >
                      {selectableClasses.length > 0 ? (
                        selectableClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} — {formatUsd(c.termFeeUsd)}/term
                          </option>
                        ))
                      ) : (
                        <option value="">Form {formLevel} (Stream assigned by school)</option>
                      )}
                    </select>
                  </label>
                </div>

                {chosenClass && chosenClass.subjects.length > 0 && (
                  <p className="text-xs text-[#3B4E46] bg-[#F2F7F4] border border-[#DDE8E2] rounded-lg px-3.5 py-2.5">
                    <strong>Subjects for {chosenClass.name}:</strong> {chosenClass.subjects.join(', ')}
                  </p>
                )}

                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Notes or Previous School</span>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share previous school or preferred start term..."
                    className="w-full p-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {submitting ? 'Submitting Enrolment...' : 'Submit Enrolment Application'}
                </button>
              </form>
            </div>
          </section>
        )}

        {activePage === 'contact' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
            <div className="max-w-2xl mb-10">
              <p className="text-sm font-semibold text-[#996B0C] mb-2">Contact Us</p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0B3D2E] mb-3">
                Get in touch with {school.schoolName}
              </h1>
              <p className="text-base text-[#455F50]">
                Our school office is open Monday – Friday, 8:00 AM – 4:00 PM. Call us on{' '}
                <span className="font-semibold text-[#007A33] tabular-nums">{school.phone}</span>.
              </p>
            </div>

            <div className="mb-10 bg-white border border-[#D4E6DA] rounded-2xl overflow-hidden shadow-xs p-2 sm:p-3">
              <img
                src={SCHOOL_ASSETS.banner}
                alt="Forward In Faith Christian College Office Hours and Holiday Schedule"
                className="w-full h-auto rounded-xl object-contain block mx-auto"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-[#DDE8E2] rounded-xl p-6 space-y-5">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#0F5132] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#0B3D2E]">Campus Address</p>
                      <p className="text-sm text-[#4F635B]">{school.address}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="w-5 h-5 text-[#0F5132] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#0B3D2E]">Telephone</p>
                      <p className="text-sm text-[#4F635B] tabular-nums">{school.phone}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-[#0F5132] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#0B3D2E]">Email</p>
                      <p className="text-sm text-[#4F635B]">{school.email}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-[#0B3D2E] text-white rounded-xl p-6 space-y-2">
                  <p className="text-sm font-semibold text-[#EBD8A2]">School Fee Payments</p>
                  <p className="text-base font-bold">EcoCash: {school.ecocashNumber}</p>
                  <p className="text-sm text-[#D6E5DD]">Merchant: {school.ecocashMerchant}</p>
                  <p className="text-sm text-[#D6E5DD] pt-2 border-t border-white/15">
                    {school.bankDetails}
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => handleSubmitForm(e, 'contact')}
                className="lg:col-span-7 bg-white border border-[#DDE8E2] rounded-xl p-6 sm:p-8 space-y-5"
              >
                <h2 className="text-xl font-bold text-[#0B3D2E]">Send a Message</h2>

                {submitSuccess && (
                  <div className="p-4 rounded-lg bg-[#E5F1EA] text-[#0B3D2E] text-sm font-medium flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>{submitSuccess}</span>
                  </div>
                )}
                {submitError && (
                  <div className="p-4 rounded-lg bg-red-50 text-red-700 text-sm font-medium">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Full Name *</span>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-[#17241F]">Phone Number *</span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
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
                    className="w-full h-12 px-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-[#17241F]">Message *</span>
                  <textarea
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-4 rounded-lg border border-[#C8D8D0] text-base bg-white focus:border-[#0F5132]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-13 bg-[#0F5132] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-base font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            </div>
          </section>
        )}
      </main>

      {/* Footer with Curved Gold-Edged Wave */}
      <div className="w-full leading-none overflow-hidden mt-8" aria-hidden="true">
        <svg
          viewBox="0 0 1440 68"
          className="w-full h-10 sm:h-14 block"
          preserveAspectRatio="none"
        >
          <path
            d="M0,34 C240,4 480,62 720,32 C960,2 1200,58 1440,22 L1440,68 L0,68 Z"
            fill="#C69B33"
          />
          <path
            d="M0,41 C240,11 480,69 720,39 C960,9 1200,65 1440,29 L1440,68 L0,68 Z"
            fill="#007A33"
          />
        </svg>
      </div>
      <footer className="bg-[#007A33] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <SchoolLogo
              logoUrl={school.logoUrl}
              schoolName={school.schoolName}
              lightText
              showMotto={school.motto}
            />
            <p className="text-sm text-[#D6E5DD] leading-relaxed max-w-xs">
              {school.address}
            </p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-semibold text-[#EBD8A2] mb-2">Pages</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePageChange(item.id)}
                  className="text-[#E2ECE7] hover:text-white underline-offset-4 hover:underline cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="text-[#E2ECE7] hover:text-white underline-offset-4 hover:underline cursor-pointer"
              >
                Portal Login
              </button>
            </div>
          </div>
          <div className="space-y-1.5 text-sm text-[#D6E5DD]">
            <p className="font-semibold text-[#EBD8A2] mb-2">School Office</p>
            <p className="tabular-nums">{school.phone}</p>
            <p>{school.email}</p>
            <p>EcoCash: {school.ecocashNumber}</p>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-[#C6DCD0]">
          © {school.academicYear} {school.schoolName}, {school.city}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
