import React from 'react';
import { Megaphone, ArrowLeft, ClipboardCheck, FileText, Package, GraduationCap, ArrowRight } from 'lucide-react';
import type { MockTest, Product } from '../types';

interface LatestUpdatesViewProps {
  tests: MockTest[];
  products: Product[];
  onNavigateLink: (href: string) => void;
}

export const LatestUpdatesView: React.FC<LatestUpdatesViewProps> = ({
  tests,
  products,
  onNavigateLink
}) => {
  const publishedTests = tests.filter(
    (t) => t && t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted'
  );
  const pdfCount = products.filter((p) => p.type === 'pdf').length;
  const bookCount = products.filter((p) => p.type === 'book').length;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateLink(href);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      <div className="flex items-center gap-2">
        <a
          href="/"
          onClick={(e) => handleClick(e, '/')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </a>
      </div>

      <header className="bg-gradient-to-r from-blue-700 to-blue-600 text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-1.5">
          <Megaphone className="w-5 h-5 text-blue-100" />
          <h1 className="text-xl sm:text-2xl font-black font-['Outfit',sans-serif]">
            Latest Updates &amp; Important Notices
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
          Track newly added NEET CBT mock tests, NEET PDF notes, printed books, and preparation resources published on NEET MBBS Doctors.
        </p>
      </header>

      <section className="grid sm:grid-cols-2 gap-3.5">
        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-700">
            <ClipboardCheck className="w-5 h-5" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              CBT Mock Tests ({publishedTests.length} Active)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Practice NEET chapter-wise tests, full-subject tests, and full syllabus tests in a realistic NTA-pattern CBT environment with instant scoring.
          </p>
          <a
            href="/mock-tests"
            onClick={(e) => handleClick(e, '/mock-tests')}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
          >
            <span>Open CBT Mock Tests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </article>

        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-700">
            <FileText className="w-5 h-5" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Digital Study Materials ({pdfCount} Available)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Revise faster with NCERT-focused NEET study materials, PDF short notes, and formula sheets ready for instant access.
          </p>
          <a
            href="/study-materials"
            onClick={(e) => handleClick(e, '/study-materials')}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
          >
            <span>Browse Study Materials</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </article>

        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-700">
            <Package className="w-5 h-5" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Physical Products ({bookCount} Listed)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Order printed NEET books, question banks, and physical revision materials shipped directly to your address.
          </p>
          <a
            href="/products"
            onClick={(e) => handleClick(e, '/products')}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
          >
            <span>Browse Physical Products</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </article>

        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-700">
            <GraduationCap className="w-5 h-5" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              NEET Class 11 &amp; 12 Courses
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Follow structured Class 11 and Class 12 NEET preparation pathways combining NCERT theory, short notes, and mock practice.
          </p>
          <a
            href="/courses"
            onClick={(e) => handleClick(e, '/courses')}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
          >
            <span>Explore Courses</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </article>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
        <h2 className="text-sm sm:text-base font-extrabold text-slate-900">Notice Board</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          All published mock tests, PDF notes, and physical books are synchronized directly from the NEET MBBS Doctors platform database. For real-time announcements and individual test releases, visit our{' '}
          <a href="/notifications" onClick={(e) => handleClick(e, '/notifications')} className="text-blue-700 font-bold hover:underline">
            Notifications
          </a>{' '}
          page or reach our team on{' '}
          <a href="/contact" onClick={(e) => handleClick(e, '/contact')} className="text-blue-700 font-bold hover:underline">
            Contact &amp; Support
          </a>.
        </p>
      </section>
    </div>
  );
};
