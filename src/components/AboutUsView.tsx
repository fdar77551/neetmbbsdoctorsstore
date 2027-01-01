import React from 'react';
import {
  ArrowLeft,
  ClipboardCheck,
  GraduationCap,
  FileText,
  Package,
  Headphones,
  UserCircle2,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';

interface AboutUsViewProps {
  onNavigateLink: (href: string) => void;
}

export const AboutUsView: React.FC<AboutUsViewProps> = ({ onNavigateLink }) => {
  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateLink(href);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
        <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-blue-700 font-semibold">
          Home
        </a>
        <span>/</span>
        <span className="text-slate-800 font-bold">About Us</span>
      </nav>

      <header className="bg-gradient-to-r from-blue-700 to-blue-600 text-white rounded-2xl p-5 sm:p-7 shadow-sm space-y-2">
        <h1 className="text-xl sm:text-3xl font-black font-['Outfit',sans-serif] tracking-tight">
          About NEET MBBS Doctors
        </h1>
        <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
          NEET MBBS Doctors is an online NEET UG preparation platform built to help medical aspirants practice systematically with NCERT-aligned mock tests, structured courses, short notes, PDF study materials, and printed books.
        </p>
      </header>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-['Outfit',sans-serif]">
          Our Mission
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          We focus on clear, exam-oriented NEET UG preparation without distractions. Every test series, PDF note, and printed study resource on NEET MBBS Doctors follows the NCERT syllabus and NTA exam pattern so Class 11, Class 12, and dropper students can build accuracy, speed, and confidence.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-['Outfit',sans-serif] px-0.5">
          What We Offer
        </h2>
        <div className="grid sm:grid-cols-2 gap-3.5">
          <a
            href="/mock-tests"
            onClick={(e) => handleLink(e, '/mock-tests')}
            className="group bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 sm:p-5 space-y-2 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700">
              <ClipboardCheck className="w-5 h-5" />
              <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700">
                NEET CBT Mock Tests
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Chapter-wise, subject-wise, and full-syllabus CBT tests with live timer, question palette, and instant score analysis.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
              Explore Mock Tests <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="/courses"
            onClick={(e) => handleLink(e, '/courses')}
            className="group bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 sm:p-5 space-y-2 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700">
              <GraduationCap className="w-5 h-5" />
              <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700">
                NEET Online Courses
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Guided Class 11 and Class 12 NEET study pathways combining concise NCERT theory, revision notes, and test practice.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
              View Courses <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="/study-materials"
            onClick={(e) => handleLink(e, '/study-materials')}
            className="group bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 sm:p-5 space-y-2 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700">
              <FileText className="w-5 h-5" />
              <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700">
                Digital Study Materials &amp; PDFs
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              High-yield short notes, NCERT-based PDF materials, and formula sheets built for fast revision across Physics, Chemistry, and Biology.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
              Browse PDFs <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="/products"
            onClick={(e) => handleLink(e, '/products')}
            className="group bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 sm:p-5 space-y-2 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700">
              <Package className="w-5 h-5" />
              <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700">
                Physical NEET Books
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Printed NCERT-focused books, question banks, and physical study kits delivered directly to students across India.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
              Shop Books <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-blue-700">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-['Outfit',sans-serif]">
            Secure Student Accounts &amp; Support
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Student accounts are powered by Firebase Authentication, keeping personal orders, PDF libraries, and mock test scorecards private. Orders and digital purchases are delivered securely with direct helpline support.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href="/login"
            onClick={(e) => handleLink(e, '/login')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition-colors"
          >
            <UserCircle2 className="w-4 h-4" />
            Student Login
          </a>
          <a
            href="/contact"
            onClick={(e) => handleLink(e, '/contact')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold transition-colors"
          >
            <Headphones className="w-4 h-4" />
            Contact Support
          </a>
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </a>
        </div>
      </section>
    </div>
  );
};
