export interface SiteErrorReport {
  id: string;
  category: 'cbt_empty_test' | 'cbt_load_error' | 'runtime_crash' | 'api_error';
  title: string;
  message: string;
  details?: string;
  testId?: string;
  testTitle?: string;
  screen?: string;
  userEmail?: string | null;
  url?: string;
  timestamp: string;
  resolved?: boolean;
}

const ERROR_REPORTS_KEY = 'neetmbbs_site_error_reports_v1';
const FIREBASE_RTDB_BASE = 'https://ncertify-neet-master-tests-default-rtdb.firebaseio.com';
const MAX_REPORTS = 50;

export function getStoredErrorReports(): SiteErrorReport[] {
  try {
    const raw = localStorage.getItem(ERROR_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalErrorReports(reports: SiteErrorReport[]): void {
  try {
    localStorage.setItem(ERROR_REPORTS_KEY, JSON.stringify(reports.slice(0, MAX_REPORTS)));
    window.dispatchEvent(new CustomEvent('neetmbbs_error_reports_updated', { detail: reports }));
  } catch {}
}

/**
 * Records a site/CBT error and automatically notifies the Admin via backend API + Firebase RTDB.
 * Always non-blocking and never throws.
 */
export function reportSiteError(
  input: Omit<SiteErrorReport, 'id' | 'timestamp' | 'url'> & { url?: string }
): SiteErrorReport {
  const report: SiteErrorReport = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    category: input.category,
    title: input.title,
    message: input.message,
    details: input.details,
    testId: input.testId,
    testTitle: input.testTitle,
    screen: input.screen,
    userEmail: input.userEmail || undefined,
    url: input.url || (typeof window !== 'undefined' ? window.location.href : ''),
    timestamp: new Date().toISOString(),
    resolved: false
  };

  try {
    const existing = getStoredErrorReports();
    // Deduplicate identical error within 30 seconds to avoid log spam
    const recentDup = existing.find(
      (r) =>
        r.category === report.category &&
        r.testId === report.testId &&
        r.message === report.message &&
        Date.now() - new Date(r.timestamp).getTime() < 30000
    );
    if (!recentDup) {
      const next = [report, ...existing].slice(0, MAX_REPORTS);
      saveLocalErrorReports(next);

      // Async persist to server / Cloudflare Worker
      fetch('/api/admin/error-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report)
      }).catch(() => {});

      // Async mirror to Firebase RTDB so Admin sees it immediately across devices
      fetch(`${FIREBASE_RTDB_BASE}/config/error_reports/${report.id}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report)
      }).catch(() => {});
    }
  } catch {}

  return report;
}

export async function fetchSiteErrorReports(): Promise<SiteErrorReport[]> {
  const merged = new Map<string, SiteErrorReport>();

  for (const r of getStoredErrorReports()) {
    if (r?.id) merged.set(r.id, r);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const resp = await fetch('/api/admin/error-reports', { signal: controller.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      if (Array.isArray(json?.reports)) {
        for (const r of json.reports) {
          if (r?.id) merged.set(r.id, r);
        }
      }
    }
  } catch {}

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const fbResp = await fetch(`${FIREBASE_RTDB_BASE}/config/error_reports.json`, { signal: controller.signal });
    clearTimeout(timer);
    if (fbResp.ok) {
      const fbData = await fbResp.json();
      if (fbData && typeof fbData === 'object') {
        const list = Array.isArray(fbData) ? fbData : Object.values(fbData);
        for (const r of list as SiteErrorReport[]) {
          if (r?.id && !merged.has(r.id)) merged.set(r.id, r);
        }
      }
    }
  } catch {}

  const sorted = Array.from(merged.values())
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, MAX_REPORTS);

  saveLocalErrorReports(sorted);
  return sorted;
}

export async function clearAllErrorReports(): Promise<void> {
  saveLocalErrorReports([]);
  try {
    await fetch('/api/admin/error-reports', { method: 'DELETE' }).catch(() => {});
    await fetch(`${FIREBASE_RTDB_BASE}/config/error_reports.json`, { method: 'DELETE' }).catch(() => {});
  } catch {}
}

export async function resolveErrorReport(id: string): Promise<SiteErrorReport[]> {
  const updated = getStoredErrorReports().map((r) => (r.id === id ? { ...r, resolved: true } : r));
  saveLocalErrorReports(updated);
  try {
    const target = updated.find((r) => r.id === id);
    if (target) {
      fetch('/api/admin/error-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target)
      }).catch(() => {});
      fetch(`${FIREBASE_RTDB_BASE}/config/error_reports/${id}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target)
      }).catch(() => {});
    }
  } catch {}
  return updated;
}
