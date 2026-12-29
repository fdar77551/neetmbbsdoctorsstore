import React from 'react';
import { StoreConfig } from '../types';

interface NewsletterFooterProps {
  storeConfig?: StoreConfig;
  onNavigateLink?: (path: string) => void;
}

const DIRECTORY_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'NEET CBT Tests', href: '/mock-tests' },
  { label: 'Chapter-wise Tests', href: '/mock-tests?category=chapter_wise' },
  { label: 'Full Syllabus Tests', href: '/mock-tests?category=full_syllabus' },
  { label: 'PDF Materials', href: '/pdfs' },
  { label: 'Short Notes', href: '/notes' },
  { label: 'Physical Products', href: '/books' },
  { label: 'Categories', href: '/categories' },
  { label: 'Student Login', href: '/login' }
];

export const NewsletterFooter: React.FC<NewsletterFooterProps> = ({ onNavigateLink }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigateLink || href === '/sitemap.xml') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateLink(href);
  };

  return (
    <footer
      id="site-directory-footer"
      className="mt-4 border-t border-slate-200/80 bg-white/95 text-slate-600 px-3 sm:px-6 pt-5 pb-24 md:pb-8"
    >
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1 max-w-md">
            <div className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
              NEET MBBS Doctors
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Online NEET UG preparation platform offering CBT mock tests, chapter-wise practice, full syllabus test series, NCERT short notes, PDF study materials, and physical books.
            </p>
          </div>

          <nav aria-label="Site directory" className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-xs font-semibold">
            {DIRECTORY_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link.href)}
                className="text-slate-600 hover:text-blue-700 transition-colors"
              >
                {link.label}
              </a>
            ))}
            <a
              href="/sitemap.xml"
              className="text-slate-500 hover:text-blue-700 transition-colors"
            >
              Sitemap
            </a>
          </nav>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>© {new Date().getFullYear()} NEET MBBS Doctors. All rights reserved.</span>
          <a href="https://neetmbbsdoctors.site/" className="hover:text-blue-700 font-medium">
            neetmbbsdoctors.site
          </a>
        </div>
      </div>
    </footer>
  );
};
