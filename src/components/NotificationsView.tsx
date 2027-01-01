import React from 'react';
import { Bell, ArrowLeft, ClipboardCheck, FileText, Package, Sparkles, ArrowRight } from 'lucide-react';
import type { MockTest, Product, FreeTrialConfig } from '../types';

interface NotificationsViewProps {
  tests: MockTest[];
  products: Product[];
  freeTrialConfig?: FreeTrialConfig | null;
  onNavigateLink: (href: string) => void;
}

interface NoticeItem {
  id: string;
  badge: string;
  title: string;
  description: string;
  date?: string;
  href: string;
  cta: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  tests,
  products,
  freeTrialConfig,
  onNavigateLink
}) => {
  const notices: NoticeItem[] = [];

  if (freeTrialConfig?.enabled) {
    notices.push({
      id: 'notice-free-trial',
      badge: 'Free Trial',
      title: 'Free NEET CBT Mock Test Available',
      description:
        'Attempt a real NTA-pattern NEET UG Computer-Based Test to experience the live timer, question palette, and instant scorecard before enrolling.',
      href: '/mock-tests',
      cta: 'Explore Mock Tests',
      icon: Sparkles
    });
  }

  const publishedTests = [...tests]
    .filter((t) => t && t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted')
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || '0') - Date.parse(a.updatedAt || a.createdAt || '0'))
    .slice(0, 6);

  for (const t of publishedTests) {
    notices.push({
      id: `test-${t.id}`,
      badge: 'Mock Test Release',
      title: t.title,
      description: `${t.totalQuestions || 0} questions · ${t.durationMinutes || 0} minutes · ${t.maxMarks || 0} marks. Ready for online CBT practice.`,
      date: t.updatedAt || t.createdAt,
      href: `/mock-tests?testId=${encodeURIComponent(t.id)}`,
      cta: 'View Test',
      icon: ClipboardCheck
    });
  }

  const recentProducts = [...products]
    .sort((a, b) => Date.parse(b.createdAt || '0') - Date.parse(a.createdAt || '0'))
    .slice(0, 6);

  for (const p of recentProducts) {
    const isPdf = p.type === 'pdf';
    notices.push({
      id: `prod-${p.id}`,
      badge: isPdf ? 'Study Material' : 'Physical Book',
      title: p.title,
      description:
        p.description?.slice(0, 140) ||
        (isPdf
          ? 'Downloadable NEET PDF notes and NCERT-based short notes.'
          : 'Printed NEET UG book available for online order.'),
      date: p.createdAt,
      href: isPdf ? '/study-materials' : '/products',
      cta: isPdf ? 'Open Study Materials' : 'View Products',
      icon: isPdf ? FileText : Package
    });
  }

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateLink(href);
  };

  const formatDate = (raw?: string) => {
    if (!raw) return '';
    const d = Date.parse(raw);
    if (Number.isNaN(d)) return '';
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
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
          <Bell className="w-5 h-5 text-blue-100" />
          <h1 className="text-xl sm:text-2xl font-black font-['Outfit',sans-serif]">
            Notifications &amp; Announcements
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
          Official announcements from NEET MBBS Doctors including new NEET CBT mock test releases, NCERT PDF notes, printed book additions, and active student offers.
        </p>
      </header>

      {notices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2">
          <Bell className="w-8 h-8 text-blue-600 mx-auto" />
          <h2 className="text-sm font-bold text-slate-900">No active notifications right now</h2>
          <p className="text-xs text-slate-600">
            Check back soon for new NEET mock tests, PDF study materials, and site announcements.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notices.map((n) => {
            const Icon = n.icon;
            const dt = formatDate(n.date);
            return (
              <article
                key={n.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 hover:border-blue-300 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-bold text-blue-700">{n.badge}</span>
                    {dt && <span className="text-slate-400">· {dt}</span>}
                  </div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                    {n.title}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.description}</p>
                  <a
                    href={n.href}
                    onClick={(e) => handleClick(e, n.href)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 pt-0.5"
                  >
                    <span>{n.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <nav aria-label="Explore more sections" className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 flex flex-wrap gap-3 text-xs font-bold text-blue-800">
        <a href="/mock-tests" onClick={(e) => handleClick(e, '/mock-tests')} className="hover:underline">CBT Mock Tests</a>
        <a href="/study-materials" onClick={(e) => handleClick(e, '/study-materials')} className="hover:underline">Digital Study Materials</a>
        <a href="/products" onClick={(e) => handleClick(e, '/products')} className="hover:underline">Physical Products</a>
        <a href="/courses" onClick={(e) => handleClick(e, '/courses')} className="hover:underline">Courses</a>
        <a href="/updates" onClick={(e) => handleClick(e, '/updates')} className="hover:underline">Latest Updates</a>
        <a href="/contact" onClick={(e) => handleClick(e, '/contact')} className="hover:underline">Contact &amp; Support</a>
      </nav>
    </div>
  );
};
