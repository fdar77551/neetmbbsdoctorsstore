export const CANONICAL_SITE_ORIGIN = 'https://neetmbbsdoctors.site';

export interface RouteSeoMeta {
  title: string;
  description: string;
  path: string;
  robots?: string;
  ogImage?: string;
  breadcrumbName?: string;
}

const ROUTE_META_MAP: Record<string, RouteSeoMeta> = {
  home: {
    title: 'NEET MBBS Doctors – Mock Tests, Books & PDFs',
    description: 'Prepare for NEET UG with timed CBT mock tests, NCERT-aligned hardcopy books, solved PYQs, and instant PDF study notes at neetmbbsdoctors.site.',
    path: '/',
    breadcrumbName: 'Home'
  },
  'mock-tests': {
    title: 'NEET CBT Mock Tests – Timed Online Practice',
    description: 'Attempt realistic NTA-style NEET UG CBT mock tests with live timer, question palette, negative marking, and instant score analysis.',
    path: '/mock-tests',
    breadcrumbName: 'Mock Tests'
  },
  pdfs: {
    title: 'NEET PDF Study Notes & Solved PYQs – Instant Access',
    description: 'Explore high-yield NEET Biology, Physics, and Chemistry PDF notes, formula sheets, and solved previous year papers.',
    path: '/pdfs',
    breadcrumbName: 'PDF Notes'
  },
  'format-listing': {
    title: 'NEET Books & Study Material Catalog',
    description: 'Browse NCERT-aligned NEET UG modules, physical hardcopy books, question banks, and digital PDF notes.',
    path: '/books',
    breadcrumbName: 'Books & Material'
  },
  'neet-pass': {
    title: 'NEET Digital Study Pass & PDF Downloads',
    description: 'Unlock downloadable NEET PDF study material and high-yield NCERT revision notes prepared for medical aspirants.',
    path: '/neet-pass',
    breadcrumbName: 'Digital Pass'
  },
  'neet-full-course': {
    title: 'NEET Class 11 & 12 Foundation Course',
    description: 'Structured Class 11 and Class 12 NEET UG study notes, formula sheets, and guided preparation resources.',
    path: '/course',
    breadcrumbName: 'Full Course'
  },
  admin: {
    title: 'Admin Console – NEET MBBS Doctors',
    description: 'Private administration dashboard.',
    path: '/admin',
    robots: 'noindex, nofollow'
  },
  orders: {
    title: 'My Orders – NEET MBBS Doctors',
    description: 'Private student orders page.',
    path: '/orders',
    robots: 'noindex, nofollow'
  },
  profile: {
    title: 'My Profile – NEET MBBS Doctors',
    description: 'Private student profile page.',
    path: '/profile',
    robots: 'noindex, nofollow'
  },
  wishlist: {
    title: 'My Wishlist – NEET MBBS Doctors',
    description: 'Private saved items list.',
    path: '/wishlist',
    robots: 'noindex, nofollow'
  },
  'mock-test-cbt': {
    title: 'NEET CBT Exam Session – NEET MBBS Doctors',
    description: 'Active NEET CBT examination session.',
    path: '/mock-tests/cbt',
    robots: 'noindex, nofollow'
  },
  'mock-test-result': {
    title: 'Mock Test Scorecard – NEET MBBS Doctors',
    description: 'Personal mock test score report.',
    path: '/mock-tests/result',
    robots: 'noindex, nofollow'
  }
};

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
  // Allow only safe verification token characters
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

export function updatePageSeo(screen: string, overrides?: Partial<RouteSeoMeta>) {
  if (typeof document === 'undefined') return;
  const base = ROUTE_META_MAP[screen] || ROUTE_META_MAP.home;
  const meta: RouteSeoMeta = { ...base, ...(overrides || {}) };
  const origin =
    typeof window !== 'undefined' && /^https?:\/\/(www\.)?neetmbbsdoctors\.site/i.test(window.location.origin)
      ? CANONICAL_SITE_ORIGIN
      : CANONICAL_SITE_ORIGIN;
  const canonicalUrl = `${origin}${meta.path.startsWith('/') ? meta.path : `/${meta.path}`}`;
  const ogImage = meta.ogImage || `${CANONICAL_SITE_ORIGIN}/logo.svg`;
  const robots = meta.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  document.title = meta.title;
  upsertMeta('meta[name="description"]', { name: 'description', content: meta.description });
  upsertMeta('meta[name="robots"]', { name: 'robots', content: robots });
  upsertLink('canonical', canonicalUrl);

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: 'NEET MBBS Doctors' });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: meta.title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: meta.description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: ogImage });

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: meta.title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: meta.description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: ogImage });

  // Update dynamic BreadcrumbList + Organization/WebSite JSON-LD safely
  const ldScript = document.getElementById('dynamic-seo-jsonld');
  if (ldScript && !robots.startsWith('noindex')) {
    const graph: any[] = [
      {
        '@type': 'WebSite',
        '@id': `${CANONICAL_SITE_ORIGIN}/#website`,
        url: `${CANONICAL_SITE_ORIGIN}/`,
        name: 'NEET MBBS Doctors',
        description: 'NEET UG preparation platform offering CBT mock tests, physical books, and instant PDF study notes.'
      },
      {
        '@type': 'EducationalOrganization',
        '@id': `${CANONICAL_SITE_ORIGIN}/#organization`,
        name: 'NEET MBBS Doctors',
        url: `${CANONICAL_SITE_ORIGIN}/`,
        logo: `${CANONICAL_SITE_ORIGIN}/logo.svg`
      }
    ];

    if (meta.breadcrumbName && meta.path !== '/') {
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: meta.breadcrumbName, item: canonicalUrl }
        ]
      });
    }

    ldScript.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  }
}
