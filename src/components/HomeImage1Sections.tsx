import React, { useState } from 'react';
import { 
  ArrowRight, 
  BookOpen, 
  FileText, 
  ClipboardCheck, 
  ShoppingCart, 
  CheckCircle2, 
  Clock, 
  ChevronRight,
  Eye,
  Zap,
  Play,
  Lock,
  Tag,
  Download
} from 'lucide-react';
import { Product, MockTest, UserProfile } from '../types';
import { resolveImageUrl, isProductPubliclyVisible } from '../lib/storage';
import { downloadNotesPdf } from '../lib/pdfDownloader';

// =========================================================================
// 1. FEATURED MOCK TESTS (Matches Image 1)
// =========================================================================
interface FeaturedMockTestsProps {
  tests: MockTest[];
  onExploreMockTests: () => void;
  onSelectTest: (test: MockTest) => void;
  userProfile?: UserProfile | null;
}

export const FeaturedMockTestsSection: React.FC<FeaturedMockTestsProps> = ({
  tests,
  onExploreMockTests,
  onSelectTest,
  userProfile
}) => {
  const publishedTests = tests.filter(t => t.status === 'published').slice(0, 3);

  return (
    <section id="featured-mock-tests" className="space-y-3 pt-2">
      {/* Header */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight font-['Outfit',sans-serif]">
            Featured Mock Tests
          </h2>
        </div>

        <button
          type="button"
          onClick={onExploreMockTests}
          className="inline-flex items-center gap-1 text-xs font-black text-blue-600 hover:text-blue-700 transition cursor-pointer select-none"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {publishedTests.length === 0 ? (
        /* Empty / Coming Soon card matching Image 1 exactly - compact on mobile */
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#eff6ff] via-[#f0f9ff] to-[#e0f2fe] border border-blue-200/80 p-3 sm:p-5 md:p-8 flex flex-row items-center justify-start sm:justify-center gap-3 sm:gap-6 text-left shadow-2xs">
          {/* Clipboard & Stopwatch Illustration */}
          <div className="relative flex items-center justify-center shrink-0 select-none">
            <div className="w-12 h-14 sm:w-16 sm:h-20 md:w-20 md:h-24 bg-white rounded-xl sm:rounded-2xl border-2 border-blue-200 shadow-xs sm:shadow-md p-1 sm:p-2 flex flex-col justify-between">
              <div className="w-5 sm:w-8 h-1.5 sm:h-2 bg-blue-600 rounded-full mx-auto" />
              <div className="space-y-1 sm:space-y-1.5 px-0.5 sm:px-1">
                <div className="h-1 sm:h-1.5 bg-blue-100 rounded-full w-full" />
                <div className="h-1 sm:h-1.5 bg-blue-100 rounded-full w-4/5" />
                <div className="h-1 sm:h-1.5 bg-blue-100 rounded-full w-3/4" />
              </div>
              <div className="w-full h-0.5 sm:h-1 bg-slate-100 rounded-full" />
            </div>

            <div className="absolute -bottom-1.5 -right-1.5 sm:-bottom-2 sm:-right-2 w-7 h-7 sm:w-10 sm:h-10 md:w-12 md:h-12 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm sm:shadow-lg border sm:border-2 border-white">
              <Clock className="w-3.5 h-3.5 sm:w-5 sm:h-5 md:w-6 md:h-6" />
            </div>
          </div>

          <div className="space-y-0.5 sm:space-y-1 max-w-md">
            <h3 className="text-xs sm:text-base md:text-lg font-black text-slate-900 font-['Outfit',sans-serif]">
              New mock tests are coming soon!
            </h3>
            <p className="text-[10px] sm:text-xs md:text-sm text-slate-600 font-normal leading-snug sm:leading-relaxed">
              Stay tuned! More tests will be available soon to help you ace your NEET preparation.
            </p>
          </div>
        </div>
      ) : (
        /* Real Mock Tests Full-Width Energetic Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {publishedTests.map(test => {
            const isFree = test.isFree || test.price === 0;
            const subj = (test.subject || (test.subjects && test.subjects[0]) || 'Full Syllabus').toLowerCase();
            const grad = subj.includes('phys')
              ? 'from-blue-600 via-indigo-600 to-violet-600'
              : subj.includes('chem')
              ? 'from-emerald-600 via-teal-600 to-cyan-600'
              : subj.includes('bio')
              ? 'from-fuchsia-600 via-purple-600 to-indigo-600'
              : 'from-orange-500 via-rose-500 to-pink-600';

            return (
              <div
                key={test.id}
                onClick={() => onSelectTest(test)}
                className="group relative bg-white rounded-2xl border border-slate-200/90 hover:border-blue-400 shadow-sm hover:shadow-lg transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className={`bg-gradient-to-r ${grad} px-4 py-2.5 text-white flex items-center justify-between gap-2`}>
                    <span className="text-xs font-bold tracking-wide truncate">
                      {test.subject || (test.subjects && test.subjects[0]) || 'Full Syllabus'}
                    </span>
                    <span className="text-xs font-black bg-black/20 px-2 py-0.5 rounded-lg shrink-0 tabular-nums">
                      {isFree ? 'Free' : `₹${test.price}`}
                    </span>
                  </div>

                  <div className="p-4 space-y-2.5">
                    <h3 className="text-sm sm:text-base font-black text-slate-900 group-hover:text-blue-600 transition leading-snug line-clamp-2 font-['Outfit',sans-serif]">
                      {test.title}
                    </h3>

                    <div className="flex items-center gap-2 text-xs text-slate-600 font-semibold tabular-nums">
                      <span>{test.totalQuestions} Qs</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{test.durationMinutes} Mins</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{test.maxMarks || 720} Marks</span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-semibold">NTA CBT Mode</span>
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r ${grad} text-white text-xs font-black rounded-xl shadow-xs transition`}
                  >
                    <span>{isFree ? 'Start Free' : 'Attempt Now'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};


// =========================================================================
// 2. POPULAR PHYSICAL BOOKS (Matches Image 1)
// =========================================================================
interface PopularPhysicalBooksProps {
  products: Product[];
  popularBookIds?: string[];
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product) => void;
  onViewAll: () => void;
}

// Resilient Book Cover Thumbnail with automatic R2 CDN fallback and handsome NCERT card on error
const BookCoverThumbnail: React.FC<{ book: Product }> = ({ book }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = resolveImageUrl(book.coverImage);

  if (!resolvedUrl || imgFailed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#111c38] via-[#172554] to-[#0f172a] text-white flex flex-col items-center justify-between p-2 text-center relative overflow-hidden select-none">
        <div className="w-full flex items-center justify-between text-[7px] font-black uppercase tracking-wider text-yellow-400">
          <span>NEET MBBS</span>
          <span>BOOK</span>
        </div>
        <div className="my-auto py-1">
          <BookOpen className="w-4 h-4 mx-auto text-yellow-400 mb-0.5" />
          <span className="text-[10px] font-black leading-tight line-clamp-2 text-white block">
            {book.title}
          </span>
        </div>
        <div className="w-full flex items-center justify-center">
          <span className="text-[6.5px] bg-white/10 px-1.5 py-0.5 rounded-full text-blue-100 font-bold tracking-tight">
            100% NCERT Verified HARDCOPY
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={book.title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
      onError={(e) => {
        const target = e.currentTarget;
        if (target.src.includes('/api/r2/file/')) {
          const key = target.src.split('/api/r2/file/')[1];
          if (key) {
            target.src = `https://pub-fe249f0325e741c9bb12b22f8850f331.r2.dev/${key}`;
            return;
          }
        }
        setImgFailed(true);
      }}
    />
  );
};

// Resilient PDF Cover Thumbnail
const PdfCoverThumbnail: React.FC<{ pdf: Product }> = ({ pdf }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = resolveImageUrl(pdf.coverImage);

  if (!resolvedUrl || imgFailed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-indigo-950 via-purple-900 to-slate-900 text-white flex flex-col items-center justify-between p-2 text-center relative overflow-hidden select-none">
        <div className="w-full flex items-center justify-between text-[7px] font-black uppercase tracking-wider text-rose-400">
          <span>PDF NOTE</span>
          <span>NEET 2026</span>
        </div>
        <div className="my-auto py-1">
          <FileText className="w-4 h-4 mx-auto text-yellow-300 mb-0.5" />
          <span className="text-[10px] font-black leading-tight line-clamp-2 text-white block">
            {pdf.title}
          </span>
        </div>
        <div className="w-full flex items-center justify-center">
          <span className="text-[6.5px] bg-white/10 px-1.5 py-0.5 rounded-full text-indigo-100 font-bold tracking-tight">
            Instant Digital Access
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={pdf.title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
      onError={(e) => {
        const target = e.currentTarget;
        if (target.src.includes('/api/r2/file/')) {
          const key = target.src.split('/api/r2/file/')[1];
          if (key) {
            target.src = `https://pub-fe249f0325e741c9bb12b22f8850f331.r2.dev/${key}`;
            return;
          }
        }
        setImgFailed(true);
      }}
    />
  );
};

export const PopularPhysicalBooksSection: React.FC<PopularPhysicalBooksProps> = ({
  products,
  popularBookIds,
  onSelectProduct,
  onAddToCart,
  onViewAll
}) => {
  // If admin has selected specific books, use them; otherwise, default to first 3-4 physical books
  const books = React.useMemo(() => {
    const allBooks = products.filter(p => isProductPubliclyVisible(p) && p.type === 'book');
    if (popularBookIds && popularBookIds.length > 0) {
      const selected = allBooks.filter(b => popularBookIds.includes(b.id));
      if (selected.length > 0) return selected;
    }
    return allBooks.slice(0, 4);
  }, [products, popularBookIds]);

  if (books.length === 0) return null;

  return (
    <section id="popular-physical-books" className="space-y-3 pt-2">
      {/* Header matching Image 1: Book Icon + Title + View All -> */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight font-['Outfit',sans-serif]">
            Popular Physical Books
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1 text-xs font-black text-blue-600 hover:text-blue-700 transition cursor-pointer select-none"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 2-per-horizontal-row Flipkart Grid of Books */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
        {books.map(book => {
          return (
            <div
              key={book.id}
              onClick={() => onSelectProduct(book)}
              className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-2.5 sm:p-3.5 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div>
                {/* Book Cover Thumbnail */}
                <div className="relative aspect-[4/3] rounded-lg sm:rounded-xl overflow-hidden bg-slate-100 mb-1.5 sm:mb-2.5 flex items-center justify-center">
                  <BookCoverThumbnail book={book} />
                </div>

                {/* Title & Edition */}
                <h3 className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-blue-600 transition leading-snug line-clamp-1">
                  {book.title}
                </h3>
                <span className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium block truncate mt-0.5">
                  {book.edition || `Class 11 + 12 • ${book.category}`}
                </span>

                {/* Price & In Stock Badge matching Image 1 */}
                <div className="flex items-center justify-between gap-1 mt-2 sm:mt-2.5 pt-1.5 sm:pt-2 border-t border-slate-100">
                  <span className="text-xs sm:text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
                    ₹ {book.price}
                  </span>

                  <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[8px] sm:text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-0.5 rounded-full">
                    <span>🛍</span>
                    <span>In Stock</span>
                  </span>
                </div>
              </div>

              {/* Full-Width Blue Add to Cart Button matching Image 1 */}
              <div className="pt-2 sm:pt-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToCart(book);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 sm:gap-1.5 py-1.5 sm:py-2 px-2 sm:px-3 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-[10.5px] sm:text-xs font-black rounded-lg sm:rounded-xl shadow-2xs transition-all cursor-pointer"
                >
                  <ShoppingCart className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Add to Cart</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};


// =========================================================================
// 3. DIGITAL STUDY MATERIAL (Matches Image 1)
// =========================================================================
interface DigitalStudyMaterialProps {
  products: Product[];
  featuredPdfIds?: string[];
  purchasedProductIds: string[];
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product) => void;
  onQuickBuy: (p: Product) => void;
  onOpenPdfReader: (url: string, title: string) => void;
  onViewAll: () => void;
}

export const DigitalStudyMaterialSection: React.FC<DigitalStudyMaterialProps> = ({
  products,
  featuredPdfIds,
  purchasedProductIds,
  onSelectProduct,
  onAddToCart,
  onQuickBuy,
  onOpenPdfReader,
  onViewAll
}) => {
  // If admin has selected specific PDFs, use them; otherwise, default to first 4 non-pass PDFs
  const pdfs = React.useMemo(() => {
    const allPdfs = products.filter(p => isProductPubliclyVisible(p) && p.type === 'pdf' && !p.id.startsWith('pass-'));
    if (featuredPdfIds && featuredPdfIds.length > 0) {
      const selected = allPdfs.filter(p => featuredPdfIds.includes(p.id));
      if (selected.length > 0) return selected;
    }
    return allPdfs.slice(0, 4);
  }, [products, featuredPdfIds]);

  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  if (pdfs.length === 0) return null;

  return (
    <section id="digital-study-material" className="space-y-3 pt-2">
      {/* Header matching Image 1: Purple PDF Icon + Title + View All -> */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
            <span className="text-[10px] font-black">PDF</span>
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight font-['Outfit',sans-serif]">
            Digital Study Material
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1 text-xs font-black text-blue-600 hover:text-blue-700 transition cursor-pointer select-none"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 2-per-horizontal-row Grid of PDFs */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
        {pdfs.map(pdf => {
          const isFree = pdf.price === 0 || Boolean(pdf.isFreeResource);
          const isPurchased = purchasedProductIds.includes(pdf.id);
          const canDownload = isFree || isPurchased;

          return (
            <div
              key={pdf.id}
              onClick={() => onSelectProduct(pdf)}
              className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-2.5 sm:p-3.5 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div>
                {/* PDF Cover / Icon Thumbnail */}
                <div className="relative aspect-[4/3] rounded-lg sm:rounded-xl overflow-hidden bg-slate-100 mb-1.5 sm:mb-2.5 flex items-center justify-center">
                  <PdfCoverThumbnail pdf={pdf} />

                  {/* PDF Tag */}
                  <div className={`absolute top-1 left-1 sm:top-1.5 sm:left-1.5 ${isFree ? 'bg-emerald-600' : 'bg-rose-600'} text-white text-[7.5px] sm:text-[8px] font-black px-1.5 py-0.2 sm:py-0.5 rounded shadow-2xs uppercase`}>
                    {isFree ? 'FREE PDF' : 'PDF'}
                  </div>
                </div>

                {/* Title & Subject */}
                <h3 className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-blue-600 transition leading-snug line-clamp-1">
                  {pdf.title}
                </h3>
                <span className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium block truncate mt-0.5">
                  {pdf.category} · Notes
                </span>

                {/* Price & Status */}
                <div className="flex items-center justify-between gap-1 mt-2 sm:mt-2.5 pt-1.5 sm:pt-2 border-t border-slate-100">
                  <span className={`text-xs sm:text-sm font-black font-['Outfit',sans-serif] tabular-nums ${isFree ? 'text-emerald-700' : 'text-slate-900'}`}>
                    {isFree ? 'FREE' : `₹ ${pdf.price}`}
                  </span>

                  {isPurchased ? (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Owned</span>
                    </span>
                  ) : isFree ? (
                    <span className="text-[9px] sm:text-[10px] text-emerald-700 font-bold">
                      Free Download
                    </span>
                  ) : (
                    <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium">
                      Instant PDF
                    </span>
                  )}
                </div>
              </div>

              {/* Action Button: Download + View (if Free or Purchased) or Buy Now */}
              <div className="pt-2 sm:pt-3">
                {canDownload ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={downloadingPdfId === pdf.id}
                      onClick={async (e) => {
                        e.stopPropagation();
                        setDownloadingPdfId(pdf.id);
                        try {
                          await downloadNotesPdf({
                            id: pdf.id,
                            title: pdf.title,
                            author: pdf.author,
                            category: pdf.category,
                            pdfUrl: pdf.pdfUrl
                          });
                        } finally {
                          setDownloadingPdfId(null);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 sm:py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] sm:text-xs font-black rounded-lg sm:rounded-xl shadow-2xs transition cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span>{downloadingPdfId === pdf.id ? 'Saving...' : 'Download'}</span>
                    </button>
                    {pdf.pdfUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPdfReader(pdf.pdfUrl!, pdf.title);
                        }}
                        className="p-1.5 sm:p-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg sm:rounded-xl border border-blue-200 transition cursor-pointer"
                        title="Read PDF"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickBuy(pdf);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1 sm:gap-1.5 py-1.5 sm:py-2 px-2 sm:px-3 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-[10.5px] sm:text-xs font-black rounded-lg sm:rounded-xl shadow-2xs transition-all cursor-pointer"
                  >
                    <span>Buy Now</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

// =========================================================================
// 4. CONNECT WITH US (Matches Image 1 / Request 3)
// =========================================================================
interface ConnectWithUsProps {
  storeConfig?: {
    telegramUsername?: string;
    telegramLink?: string;
    whatsappNumber?: string;
    whatsappUrl?: string;
    youtubeUrl?: string;
    instagramUrl?: string;
    supportEmails?: string[];
    supportPhones?: string[];
  };
  onSupportClick?: () => void;
}

export const ConnectWithUsSection: React.FC<ConnectWithUsProps> = ({
  storeConfig,
  onSupportClick
}) => {
  const telegramHref = storeConfig?.telegramLink || 'https://t.me/neetmbbsdoctors';
  const whatsappNum = storeConfig?.whatsappNumber || '+91 6005894110';
  const cleanPhone = whatsappNum.replace(/[^0-9]/g, '');
  const whatsappHref = storeConfig?.whatsappUrl || `https://wa.me/${cleanPhone}?text=Hello%20NEET%20MBBS%20Doctors%2C%20I%20need%20help%20with%20NEET%20preparation`;
  const youtubeHref = storeConfig?.youtubeUrl || 'https://youtube.com/@neetmbbsdoctors';
  const instagramHref = storeConfig?.instagramUrl || 'https://instagram.com/neetmbbsdoctors';

  return (
    <section id="connect-with-us-section" className="space-y-3 pt-2">
      {/* Header */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
            💬
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight font-['Outfit',sans-serif]">
            Connect With Us
          </h2>
        </div>
        <span className="text-xs font-semibold text-slate-500">24/7 Mentorship</span>
      </div>

      {/* Grid of channels */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {/* Telegram */}
        <a
          href={telegramHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group p-2.5 sm:p-3.5 bg-gradient-to-br from-sky-50 to-blue-50/70 hover:from-sky-100 hover:to-blue-100/90 border border-sky-200/90 rounded-xl sm:rounded-2xl flex flex-col justify-between transition-all duration-200 shadow-2xs hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xl sm:text-2xl">✈️</span>
            <span className="text-[9px] sm:text-[10px] font-black uppercase text-sky-800 bg-sky-100 px-1.5 sm:px-2 py-0.5 rounded-full">
              Channel
            </span>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-blue-700 transition">
              Telegram
            </div>
            <div className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium">Daily MCQs &amp; Notes</div>
          </div>
        </a>

        {/* WhatsApp */}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group p-2.5 sm:p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50/70 hover:from-emerald-100 hover:to-teal-100/90 border border-emerald-200/90 rounded-xl sm:rounded-2xl flex flex-col justify-between transition-all duration-200 shadow-2xs hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xl sm:text-2xl">💬</span>
            <span className="text-[9px] sm:text-[10px] font-black uppercase text-emerald-800 bg-emerald-100 px-1.5 sm:px-2 py-0.5 rounded-full">
              Direct
            </span>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-emerald-700 transition">
              WhatsApp
            </div>
            <div className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium">Instant Mentor Chat</div>
          </div>
        </a>

        {/* YouTube */}
        <a
          href={youtubeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group p-2.5 sm:p-3.5 bg-gradient-to-br from-rose-50 to-red-50/70 hover:from-rose-100 hover:to-red-100/90 border border-rose-200/90 rounded-xl sm:rounded-2xl flex flex-col justify-between transition-all duration-200 shadow-2xs hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xl sm:text-2xl">▶️</span>
            <span className="text-[9px] sm:text-[10px] font-black uppercase text-rose-800 bg-rose-100 px-1.5 sm:px-2 py-0.5 rounded-full">
              Videos
            </span>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-rose-700 transition">
              YouTube
            </div>
            <div className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium">Lectures &amp; Solutions</div>
          </div>
        </a>

        {/* Instagram */}
        <a
          href={instagramHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group p-2.5 sm:p-3.5 bg-gradient-to-br from-fuchsia-50 to-pink-50/70 hover:from-fuchsia-100 hover:to-pink-100/90 border border-pink-200/90 rounded-xl sm:rounded-2xl flex flex-col justify-between transition-all duration-200 shadow-2xs hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xl sm:text-2xl">📸</span>
            <span className="text-[9px] sm:text-[10px] font-black uppercase text-fuchsia-800 bg-fuchsia-100 px-1.5 sm:px-2 py-0.5 rounded-full">
              Updates
            </span>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-pink-700 transition">
              Instagram
            </div>
            <div className="text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium">Tips &amp; Mnemonics</div>
          </div>
        </a>
      </div>
    </section>
  );
};

