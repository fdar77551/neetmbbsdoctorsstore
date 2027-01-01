import type { MockTest, Product, SeoConfig } from '../types';

export const CANONICAL_SITE_ORIGIN = 'https://neetmbbsdoctors.site';

export interface RouteSeoMeta {
  key: string;
  label: string;
  title: string;
  description: string;
  path: string;
  robots?: string;
  ogImage?: string;
  breadcrumbName?: string;
  editable?: boolean;
}

export const ROUTE_META_MAP: Record<string, RouteSeoMeta> = {
  home: {
    key: 'home',
    label: 'Home',
    title: 'NEET MBBS Doctors – Online NEET Preparation & Mock Tests',
    description:
      'NEET MBBS Doctors offers online NEET CBT mock tests, chapter-wise, subject-wise and full syllabus tests, NEET online courses, NCERT PDF notes, study materials and books.',
    path: '/',
    breadcrumbName: 'Home',
    editable: true
  },
  'mock-tests': {
    key: 'mock-tests',
    label: 'Mock Tests',
    title: 'NEET Mock Tests – Chapter-wise, Subject-wise & Full Syllabus',
    description:
      'Attempt NTA-pattern NEET CBT mock tests online: chapter-wise, subject-wise, and full syllabus tests with live timer and instant score analysis.',
    path: '/mock-tests',
    breadcrumbName: 'Mock Tests',
    editable: true
  },
  'chapter-wise-tests': {
    key: 'chapter-wise-tests',
    label: 'Chapter-wise Tests',
    title: 'NEET Chapter-wise Mock Tests – Physics, Chemistry & Biology',
    description:
      'Master NCERT chapter by chapter with focused NEET UG Physics, Chemistry, and Biology chapter-wise CBT mock tests and instant evaluation.',
    path: '/mock-tests?category=chapter_wise',
    breadcrumbName: 'Chapter-wise Tests',
    editable: true
  },
  'full-subject-tests': {
    key: 'full-subject-tests',
    label: 'Full Subject Tests',
    title: 'NEET Full Subject Mock Tests – Physics, Chemistry & Biology',
    description:
      'Evaluate complete subject readiness with full-length Physics, Chemistry, and Biology NEET mock tests built around NCERT concepts.',
    path: '/mock-tests?category=full_subject',
    breadcrumbName: 'Full Subject Tests',
    editable: true
  },
  'full-syllabus-tests': {
    key: 'full-syllabus-tests',
    label: 'Full Syllabus Tests',
    title: 'NEET Full Syllabus Mock Tests – Practice Online',
    description:
      'Practice 720-mark full syllabus NEET UG CBT mock tests under exam conditions with detailed accuracy, time tracking, and scorecards.',
    path: '/mock-tests?category=full_syllabus',
    breadcrumbName: 'Full Syllabus Tests',
    editable: true
  },
  'study-materials': {
    key: 'pdf-materials',
    label: 'Study Materials & PDFs',
    title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
    description:
      'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
    path: '/study-materials',
    breadcrumbName: 'Study Materials & PDFs',
    editable: true
  },
  'pdf-materials': {
    key: 'pdf-materials',
    label: 'Study Materials & PDFs',
    title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
    description:
      'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
    path: '/study-materials',
    breadcrumbName: 'Study Materials & PDFs',
    editable: true
  },
  books: {
    key: 'books',
    label: 'Physical Books',
    title: 'NEET Books & Printed Study Materials – NEET MBBS Doctors',
    description:
      'Browse NCERT-aligned NEET UG printed books, question banks, and physical study materials from NEET MBBS Doctors.',
    path: '/products',
    breadcrumbName: 'Physical Books',
    editable: true
  },
  about: {
    key: 'about',
    label: 'About Us',
    title: 'About Us – NEET MBBS Doctors',
    description:
      'Learn about NEET MBBS Doctors, our mission, and our NCERT-aligned NEET mock tests, online courses, PDF study materials, and printed books.',
    path: '/about',
    breadcrumbName: 'About Us',
    editable: true
  },
  notifications: {
    key: 'notifications',
    label: 'Notifications',
    title: 'Notifications & Announcements – NEET MBBS Doctors',
    description:
      'Latest announcements, new NEET CBT mock test releases, special offers, and important platform notices from NEET MBBS Doctors.',
    path: '/notifications',
    breadcrumbName: 'Notifications',
    editable: true
  },
  updates: {
    key: 'updates',
    label: 'Latest Updates',
    title: 'Latest Updates & Notices – NEET MBBS Doctors',
    description:
      'Stay updated with recently published NEET mock tests, newly added PDF notes, books, and important exam preparation updates.',
    path: '/updates',
    breadcrumbName: 'Latest Updates',
    editable: true
  },
  contact: {
    key: 'contact',
    label: 'Contact Us',
    title: 'Contact NEET MBBS Doctors',
    description:
      'Contact the NEET MBBS Doctors support team for help with mock tests, courses, PDF downloads, book orders, payments, or account questions.',
    path: '/contact',
    breadcrumbName: 'Contact Us',
    editable: true
  },
  categories: {
    key: 'categories',
    label: 'Categories & Test Series',
    title: 'NEET Study Resources & Test Categories – NEET MBBS Doctors',
    description:
      'Explore organized NEET UG preparation categories including chapter-wise tests, subject-wise tests, full syllabus mocks, books, and PDF notes.',
    path: '/categories',
    breadcrumbName: 'Categories',
    editable: true
  },
  'neet-pass': {
    key: 'neet-pass',
    label: 'Digital Study Pass',
    title: 'NEET Study Pass & Digital Notes – NEET MBBS Doctors',
    description:
      'Explore downloadable NEET PDF study resources, high-yield NCERT short notes, and organized revision materials on NEET MBBS Doctors.',
    path: '/neet-pass',
    breadcrumbName: 'Study Pass',
    editable: true
  },
  'neet-full-course': {
    key: 'neet-full-course',
    label: 'Courses',
    title: 'NEET Online Courses – NEET MBBS Doctors',
    description:
      'Explore structured Class 11 and Class 12 NEET online courses with chapter-wise notes, formula sheets, and guided preparation on NEET MBBS Doctors.',
    path: '/courses',
    breadcrumbName: 'Courses',
    editable: true
  },
  login: {
    key: 'login',
    label: 'Login',
    title: 'Student Login – NEET MBBS Doctors',
    description:
      'Sign in to your NEET MBBS Doctors student account to access mock tests, online courses, scorecards, and PDF downloads.',
    path: '/login',
    breadcrumbName: 'Login',
    robots: 'index, follow'
  },
  pdfs: {
    key: 'my-pdfs',
    label: 'My PDF Library',
    title: 'My PDF Library – NEET MBBS Doctors',
    description: 'Private student PDF downloads library.',
    path: '/my-pdfs',
    robots: 'noindex, nofollow'
  },
  admin: {
    key: 'admin',
    label: 'Admin Console',
    title: 'Admin Console – NEET MBBS Doctors',
    description: 'Private administration dashboard.',
    path: '/admin',
    robots: 'noindex, nofollow'
  },
  orders: {
    key: 'orders',
    label: 'My Orders',
    title: 'My Orders – NEET MBBS Doctors',
    description: 'Private student orders page.',
    path: '/orders',
    robots: 'noindex, nofollow'
  },
  account: {
    key: 'account',
    label: 'My Account',
    title: 'My Account – NEET MBBS Doctors',
    description: 'Private student account page.',
    path: '/account',
    robots: 'noindex, nofollow'
  },
  profile: {
    key: 'profile',
    label: 'My Profile',
    title: 'My Profile – NEET MBBS Doctors',
    description: 'Private student profile page.',
    path: '/profile',
    robots: 'noindex, nofollow'
  },
  wishlist: {
    key: 'wishlist',
    label: 'My Wishlist',
    title: 'My Wishlist – NEET MBBS Doctors',
    description: 'Private saved items list.',
    path: '/wishlist',
    robots: 'noindex, nofollow'
  },
  'mock-test-cbt': {
    key: 'mock-test-cbt',
    label: 'CBT Session',
    title: 'NEET CBT Exam Session – NEET MBBS Doctors',
    description: 'Active NEET CBT examination session.',
    path: '/mock-tests/cbt',
    robots: 'noindex, nofollow'
  },
  'mock-test-result': {
    key: 'mock-test-result',
    label: 'Test Result',
    title: 'Mock Test Scorecard – NEET MBBS Doctors',
    description: 'Personal mock test score report.',
    path: '/mock-tests/result',
    robots: 'noindex, nofollow'
  }
};

export const SEO_EDITABLE_PAGES: RouteSeoMeta[] = [
  ROUTE_META_MAP['mock-tests'],
  ROUTE_META_MAP['chapter-wise-tests'],
  ROUTE_META_MAP['full-subject-tests'],
  ROUTE_META_MAP['full-syllabus-tests'],
  ROUTE_META_MAP['study-materials'],
  ROUTE_META_MAP['books'],
  ROUTE_META_MAP['categories'],
  ROUTE_META_MAP['neet-full-course'],
  ROUTE_META_MAP['about'],
  ROUTE_META_MAP['notifications'],
  ROUTE_META_MAP['updates'],
  ROUTE_META_MAP['contact']
];

function upsertMeta(selector: string, attrs: Record<string, string>) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
}

function upsertLink(rel: string, href: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function extractGscVerificationToken(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  const candidate = match ? match[1].trim() : trimmed;
  return candidate.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 128);
}

export function applyGscVerificationMeta(rawToken?: string | null) {
  if (typeof document === 'undefined') return;
  const token = extractGscVerificationToken(rawToken || '');
  const existing = document.head.querySelector('meta[name="google-site-verification"]');
  if (!token) {
    if (existing) existing.remove();
    return;
  }
  upsertMeta('meta[name="google-site-verification"]', {
    name: 'google-site-verification',
    content: token
  });
}

function toAbsoluteUrl(url?: string): string {
  const raw = String(url || '').trim();
  if (!raw) return `${CANONICAL_SITE_ORIGIN}/favicon-512x512.png`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${CANONICAL_SITE_ORIGIN}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

function applyJsonLdGraph(graph: any[]) {
  if (typeof document === 'undefined') return;
  const ldScript = document.getElementById('dynamic-seo-jsonld');
  if (!ldScript) return;
  ldScript.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

function baseGraph(): any[] {
  return [
    {
      '@type': 'WebSite',
      '@id': `${CANONICAL_SITE_ORIGIN}/#website`,
      url: `${CANONICAL_SITE_ORIGIN}/`,
      name: 'NEET MBBS Doctors',
      alternateName: 'neetmbbsdoctors',
      inLanguage: 'en-IN',
      description:
        'NEET MBBS Doctors provides NEET aspirants with online CBT mock tests, chapter-wise tests, full syllabus tests, NCERT-based practice questions, NEET short notes, PDF study materials, books and online preparation resources.'
    },
    {
      '@type': 'Organization',
      '@id': `${CANONICAL_SITE_ORIGIN}/#organization`,
      name: 'NEET MBBS Doctors',
      alternateName: 'neetmbbsdoctors',
      url: `${CANONICAL_SITE_ORIGIN}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${CANONICAL_SITE_ORIGIN}/favicon-512x512.png`,
        width: 512,
        height: 512
      },
      sameAs: [
        'https://t.me/neetmbbsdoctors',
        'https://youtube.com/@neetmbbsdoctors',
        'https://instagram.com/neetmbbsdoctors'
      ]
    }
  ];
}

export function updatePageSeo(
  screenKey: string,
  overrides?: Partial<RouteSeoMeta>,
  seoConfig?: SeoConfig | null
) {
  if (typeof document === 'undefined') return;
  const base = ROUTE_META_MAP[screenKey] || ROUTE_META_MAP.home;
  const savedPage = seoConfig?.pages?.[base.key];

  const defaultTitle =
    screenKey === 'home' && seoConfig?.defaultTitle?.trim()
      ? seoConfig.defaultTitle.trim()
      : savedPage?.title?.trim() || base.title;

  const defaultDescription =
    screenKey === 'home' && seoConfig?.defaultDescription?.trim()
      ? seoConfig.defaultDescription.trim()
      : savedPage?.description?.trim() || base.description;

  const defaultRobots = base.robots
    ? base.robots
    : savedPage?.indexable === false
      ? 'noindex, follow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  const meta: RouteSeoMeta = {
    ...base,
    title: defaultTitle,
    description: defaultDescription,
    robots: defaultRobots,
    ogImage: seoConfig?.defaultOgImage?.trim() || base.ogImage,
    ...(overrides || {})
  };

  const canonicalUrl = `${CANONICAL_SITE_ORIGIN}${meta.path.startsWith('/') ? meta.path : `/${meta.path}`}`;
  const ogImage = toAbsoluteUrl(meta.ogImage);
  const robots = meta.robots || defaultRobots;

  document.title = meta.title;
  upsertMeta('meta[name="description"]', { name: 'description', content: meta.description });
  upsertMeta('meta[name="robots"]', { name: 'robots', content: robots });
  upsertLink('canonical', canonicalUrl);

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: 'NEET MBBS Doctors' });
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale', content: 'en_IN' });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: meta.title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: meta.description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: ogImage });

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: meta.title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: meta.description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: ogImage });

  if (!robots.startsWith('noindex')) {
    const graph = baseGraph();
    if (meta.breadcrumbName && meta.path !== '/') {
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: meta.breadcrumbName, item: canonicalUrl }
        ]
      });
    }
    applyJsonLdGraph(graph);
  }
}

export function updateProductSeo(product: Product, seoConfig?: SeoConfig | null) {
  if (typeof document === 'undefined' || !product?.id) return;
  const canonicalUrl = `${CANONICAL_SITE_ORIGIN}/?productId=${encodeURIComponent(product.id)}`;
  const title = `${product.title} – NEET MBBS Doctors`;
  const description = (
    product.description ||
    `${product.title} (${product.type === 'pdf' ? 'Digital PDF Study Material' : 'Physical NEET Book'}) available on NEET MBBS Doctors.`
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const image = toAbsoluteUrl(product.coverImage || seoConfig?.defaultOgImage);

  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description', content: description });
  upsertMeta('meta[name="robots"]', {
    name: 'robots',
    content: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  });
  upsertLink('canonical', canonicalUrl);
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'product' });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: image });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: image });

  const inStock = product.inStock !== false;
  const graph = baseGraph();
  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: product.type === 'pdf' ? 'Digital Study Materials' : 'Physical Products',
        item: `${CANONICAL_SITE_ORIGIN}${product.type === 'pdf' ? '/study-materials' : '/products'}`
      },
      { '@type': 'ListItem', position: 3, name: product.title, item: canonicalUrl }
    ]
  });
  graph.push({
    '@type': 'Product',
    name: product.title,
    description,
    image: [image],
    sku: product.id,
    brand: { '@type': 'Brand', name: 'NEET MBBS Doctors' },
    category: product.category || (product.type === 'pdf' ? 'NEET PDF Notes' : 'NEET Books'),
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'INR',
      price: String(Math.max(0, Number(product.price || 0))),
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
    }
  });
  applyJsonLdGraph(graph);
}

export function updateMockTestSeo(test: MockTest, seoConfig?: SeoConfig | null) {
  if (typeof document === 'undefined' || !test?.id) return;
  const canonicalUrl = `${CANONICAL_SITE_ORIGIN}/mock-tests?testId=${encodeURIComponent(test.id)}`;
  const title = `${test.title} – NEET CBT Mock Test | NEET MBBS Doctors`;
  const description = (
    test.description ||
    `Attempt ${test.title} online in NTA-style CBT mode (${test.totalQuestions || 0} questions, ${test.durationMinutes || 0} mins, ${test.maxMarks || 0} marks).`
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const image = toAbsoluteUrl(seoConfig?.defaultOgImage);

  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description', content: description });
  upsertLink('canonical', canonicalUrl);
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: image });

  const graph = baseGraph();
  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Mock Tests', item: `${CANONICAL_SITE_ORIGIN}/mock-tests` },
      { '@type': 'ListItem', position: 3, name: test.title, item: canonicalUrl }
    ]
  });
  graph.push({
    '@type': 'LearningResource',
    name: test.title,
    description,
    url: canonicalUrl,
    inLanguage: 'en-IN',
    learningResourceType: 'Practice Test',
    educationalLevel: 'NEET UG',
    provider: {
      '@type': 'EducationalOrganization',
      name: 'NEET MBBS Doctors',
      url: `${CANONICAL_SITE_ORIGIN}/`
    }
  });
  applyJsonLdGraph(graph);
}
