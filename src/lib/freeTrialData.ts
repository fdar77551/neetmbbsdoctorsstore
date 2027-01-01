import {
  FreeTrialAttempt,
  FreeTrialConfig,
  MockTest,
  SeoConfig,
  UserProfile
} from '../types';
import { getAdminRequestHeaders } from './firebase';
import freeTrialBannerImg from '../assets/images/free_trial_neet_hero_1798440209074.jpg';

export const DEFAULT_FREE_TRIAL_BANNER = freeTrialBannerImg;

export const DEFAULT_FREE_TRIAL_CONFIG: FreeTrialConfig = {
  enabled: false,
  selectedTestId: null,
  promoTitle: 'FREE NEET TRIAL TEST',
  promoDescription: 'Experience our real NTA-style NEET CBT examination platform with full timer, question palette, mark for review, and instant score analysis.',
  badgeLabel: 'FREE ACCESS',
  ctaText: 'START FREE TEST',
  bannerImageUrl: '',
  bannerObjectPosition: '50% 50%',
  durationOverrideMinutes: null,
  frequency: 'once_per_session',
  attemptPolicy: 'unlimited',
  status: 'DISABLED',
  autoDisabled: false,
  warning: null
};

export const DEFAULT_SEO_CONFIG: SeoConfig = {
  gscVerificationCode: '',
  defaultTitle: 'NEET MBBS Doctors – NEET CBT Mock Tests, Study Materials & Short Notes',
  defaultDescription: 'NEET MBBS Doctors is an online NEET preparation platform offering CBT mock tests, chapter-wise tests, full syllabus tests, NCERT-based practice, NEET short notes, PDF study materials and educational resources for NEET aspirants.',
  defaultOgImage: 'https://neetmbbsdoctors.site/logo.svg',
  pages: {}
};

const POPUP_SESSION_KEY = 'neetmbbs_free_trial_seen_session_v2';
const POPUP_DAILY_KEY = 'neetmbbs_free_trial_seen_day_v2';
const POPUP_WINDOW_KEY = 'neetmbbs_free_trial_seen_24h_v3';
const POPUP_EVER_KEY = 'neetmbbs_free_trial_seen_ever_v3';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function readPopupTimestamps(stamp: string): number[] {
  try {
    const raw = localStorage.getItem(POPUP_WINDOW_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.[stamp]) ? parsed[stamp] : [];
    const cutoff = Date.now() - TWENTY_FOUR_HOURS_MS;
    return list.filter((ts: unknown): ts is number => typeof ts === 'number' && Number.isFinite(ts) && ts > cutoff);
  } catch {
    return [];
  }
}

function writePopupTimestamp(stamp: string, ts: number): void {
  try {
    const raw = localStorage.getItem(POPUP_WINDOW_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const store = parsed && typeof parsed === 'object' ? parsed : {};
    const cutoff = ts - TWENTY_FOUR_HOURS_MS;
    const current = Array.isArray(store[stamp])
      ? store[stamp].filter((t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t > cutoff)
      : [];
    store[stamp] = [...current, ts];
    localStorage.setItem(POPUP_WINDOW_KEY, JSON.stringify(store));
  } catch {}
}

// Lightweight in-memory diagnostics for Admin Health Check panel
let failedApiRequestsCount = 0;
let lastSuccessfulSyncIso: string | null = null;
let lastFailedApiInfo: string | null = null;

function trackApiResult(ok: boolean, label?: string) {
  if (ok) {
    lastSuccessfulSyncIso = new Date().toISOString();
  } else {
    failedApiRequestsCount += 1;
    lastFailedApiInfo = `${label || 'API request'} failed at ${new Date().toLocaleTimeString()}`;
  }
}

export function getApiDiagnostics() {
  return {
    failedRequests: failedApiRequestsCount,
    lastSuccessfulSync: lastSuccessfulSyncIso,
    lastFailure: lastFailedApiInfo
  };
}

export interface FreeTrialPayloadResponse {
  success: boolean;
  config: FreeTrialConfig;
  test: MockTest | null;
  available: boolean;
  status?: 'ACTIVE' | 'DISABLED' | 'TEST_UNAVAILABLE';
  warning?: string | null;
  error?: string;
}

export interface FreeTrialAuthorizeResponse {
  success: boolean;
  authorized: boolean;
  trialAttemptId?: string;
  test?: MockTest;
  durationOverrideMinutes?: number | null;
  error?: string;
  alreadyAttempted?: boolean;
}

/**
 * Fetches mock tests STRICTLY from the production database API (/api/db/mock-tests),
 * with zero localStorage or legacy RTDB ghost merging, so Admin can only pick real DB tests.
 */
export async function fetchProductionMockTestsForTrial(): Promise<{
  success: boolean;
  tests: MockTest[];
  error?: string;
}> {
  try {
    const resp = await fetch('/api/db/mock-tests', {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `GET /api/db/mock-tests (${resp.status})`);
      return {
        success: false,
        tests: [],
        error: data?.error || `Failed to load mock tests from database (HTTP ${resp.status}).`
      };
    }
    trackApiResult(true);
    const list: MockTest[] = Array.isArray(data.tests) ? data.tests : [];
    return { success: true, tests: list };
  } catch (err: any) {
    trackApiResult(false, 'GET /api/db/mock-tests');
    return {
      success: false,
      tests: [],
      error: err?.message || 'Network error loading mock tests from database.'
    };
  }
}

export async function fetchFreeTrialState(): Promise<FreeTrialPayloadResponse> {
  try {
    const resp = await fetch('/api/free-trial', {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `GET /api/free-trial (${resp.status})`);
      return {
        success: false,
        config: { ...DEFAULT_FREE_TRIAL_CONFIG },
        test: null,
        available: false,
        status: 'DISABLED',
        warning: data?.error || `Failed to load free trial settings (HTTP ${resp.status}).`,
        error: data?.error || `HTTP ${resp.status}`
      };
    }
    trackApiResult(true);
    const mergedConfig: FreeTrialConfig = { ...DEFAULT_FREE_TRIAL_CONFIG, ...(data.config || {}) };
    return {
      success: true,
      config: mergedConfig,
      test: data.test || null,
      available: Boolean(data.available),
      status: data.status || mergedConfig.status || (data.available ? 'ACTIVE' : mergedConfig.warning ? 'TEST_UNAVAILABLE' : 'DISABLED'),
      warning: data.warning || data.config?.warning || null
    };
  } catch (err: any) {
    trackApiResult(false, 'GET /api/free-trial');
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG },
      test: null,
      available: false,
      status: 'DISABLED',
      warning: null,
      error: err?.message || 'Network error loading free trial configuration.'
    };
  }
}

export async function saveFreeTrialConfig(
  payload: Partial<FreeTrialConfig>
): Promise<FreeTrialPayloadResponse> {
  // Guard: never send temporary blob: or data: URLs to the backend
  const rawImg = String(payload.bannerImageUrl || '').trim();
  if (rawImg.startsWith('blob:') || rawImg.startsWith('data:')) {
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(payload as any) },
      test: null,
      available: false,
      error: 'Please upload the image to Cloudflare R2 first. Temporary browser preview URLs cannot be saved.'
    };
  }

  try {
    const resp = await fetch('/api/free-trial', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminRequestHeaders()
      },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `POST /api/free-trial (${resp.status})`);
      return {
        success: false,
        config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(payload as any) },
        test: null,
        available: false,
        error: data?.error || `Failed to save free trial settings (HTTP ${resp.status}).`
      };
    }
    trackApiResult(true);
    const mergedConfig: FreeTrialConfig = { ...DEFAULT_FREE_TRIAL_CONFIG, ...(data.config || {}) };
    return {
      success: true,
      config: mergedConfig,
      test: data.test || null,
      available: Boolean(data.available),
      status: data.status || mergedConfig.status || (data.available ? 'ACTIVE' : mergedConfig.warning ? 'TEST_UNAVAILABLE' : 'DISABLED'),
      warning: data.warning || data.config?.warning || null
    };
  } catch (err: any) {
    trackApiResult(false, 'POST /api/free-trial');
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(payload as any) },
      test: null,
      available: false,
      error: err?.message || 'Network error saving free trial settings.'
    };
  }
}

export async function removeFreeTrialPopup(): Promise<{ success: boolean; config: FreeTrialConfig; error?: string }> {
  try {
    const resp = await fetch('/api/free-trial', {
      method: 'DELETE',
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `DELETE /api/free-trial (${resp.status})`);
      return {
        success: false,
        config: { ...DEFAULT_FREE_TRIAL_CONFIG },
        error: data?.error || `Failed to remove popup (HTTP ${resp.status}).`
      };
    }
    trackApiResult(true);
    return {
      success: true,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(data.config || {}) }
    };
  } catch (err: any) {
    trackApiResult(false, 'DELETE /api/free-trial');
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG },
      error: err?.message || 'Network error removing popup.'
    };
  }
}

export function uploadFreeTrialBannerWithProgress(
  fileOrBlob: File | Blob,
  filename: string,
  onProgress?: (percent: number) => void
): Promise<{ success: boolean; url?: string; key?: string; storage?: string; error?: string }> {
  return new Promise((resolve) => {
    const formData = new FormData();
    formData.append('file', fileOrBlob, filename);
    formData.append('folder', 'free-trial-banners');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload', true);
    const hdrs = getAdminRequestHeaders() as Record<string, string>;
    Object.entries(hdrs).forEach(([k, v]) => {
      if (v) xhr.setRequestHeader(k, String(v));
    });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        trackApiResult(false, `POST /api/upload (${xhr.status})`);
        return resolve({
          success: false,
          error: `Upload server returned non-JSON response (HTTP ${xhr.status}). Ensure Cloudflare Worker is redeployed.`
        });
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.success && (data.url || data.publicUrl)) {
        const uploadedUrl = String(data.url || data.publicUrl);
        if (uploadedUrl.startsWith('blob:') || uploadedUrl.startsWith('data:')) {
          trackApiResult(false, 'POST /api/upload (non-permanent url)');
          return resolve({ success: false, error: 'Server returned a non-permanent URL instead of Cloudflare R2 storage URL.' });
        }
        if (onProgress) onProgress(100);
        trackApiResult(true);
        return resolve({
          success: true,
          url: uploadedUrl,
          key: data.key,
          storage: data.storage || 'cloudflare_r2'
        });
      }
      trackApiResult(false, `POST /api/upload (${xhr.status})`);
      resolve({
        success: false,
        error: data?.error || data?.message || `Upload failed with HTTP ${xhr.status}.`
      });
    };

    xhr.onerror = () => {
      trackApiResult(false, 'POST /api/upload (network)');
      resolve({ success: false, error: 'Network error while uploading image to Cloudflare R2.' });
    };

    xhr.ontimeout = () => {
      trackApiResult(false, 'POST /api/upload (timeout)');
      resolve({ success: false, error: 'Upload timed out. Please try a smaller image or check your connection.' });
    };

    xhr.timeout = 45000;
    xhr.send(formData);
  });
}

export async function deleteUnreferencedR2File(urlOrKey: string): Promise<{ success: boolean; deleted?: boolean; error?: string }> {
  if (!urlOrKey || !urlOrKey.includes('/api/r2/file/')) {
    return { success: true, deleted: false };
  }
  try {
    const resp = await fetch('/api/r2/delete', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminRequestHeaders()
      },
      body: JSON.stringify({ url: urlOrKey })
    });
    const data = await resp.json().catch(() => ({}));
    return { success: resp.ok && Boolean(data.success), deleted: Boolean(data.deleted), error: data.error };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error deleting file.' };
  }
}

export async function authorizeFreeTrialStart(
  testId: string,
  userProfile?: UserProfile | null
): Promise<FreeTrialAuthorizeResponse> {
  try {
    const resp = await fetch('/api/free-trial/authorize', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminRequestHeaders()
      },
      body: JSON.stringify({
        testId,
        userId: userProfile?.uid || 'guest-trial-user',
        userEmail: userProfile?.email || '',
        userName: userProfile?.displayName || 'NEET Aspirant'
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.authorized) {
      return {
        success: false,
        authorized: false,
        alreadyAttempted: Boolean(data?.alreadyAttempted),
        error: data?.error || `Free trial access denied (HTTP ${resp.status}).`
      };
    }
    return {
      success: true,
      authorized: true,
      trialAttemptId: data.trialAttemptId,
      test: data.test,
      durationOverrideMinutes: data.durationOverrideMinutes ?? null
    };
  } catch (err: any) {
    trackApiResult(false, 'POST /api/free-trial/authorize');
    return {
      success: false,
      authorized: false,
      error: err?.message || 'Could not reach server to authorize free trial test.'
    };
  }
}

export async function recordFreeTrialAttempt(attempt: FreeTrialAttempt): Promise<{ success: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/free-trial/attempts', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminRequestHeaders()
      },
      body: JSON.stringify(attempt)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return { success: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error recording trial attempt.' };
  }
}

export async function fetchFreeTrialAttempts(testId?: string): Promise<{
  success: boolean;
  attempts: FreeTrialAttempt[];
  error?: string;
}> {
  try {
    const qs = testId ? `?testId=${encodeURIComponent(testId)}` : '';
    const resp = await fetch(`/api/free-trial/attempts${qs}`, {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `GET /api/free-trial/attempts (${resp.status})`);
      return { success: false, attempts: [], error: data?.error || `HTTP ${resp.status}` };
    }
    trackApiResult(true);
    return { success: true, attempts: Array.isArray(data.attempts) ? data.attempts : [] };
  } catch (err: any) {
    trackApiResult(false, 'GET /api/free-trial/attempts');
    return { success: false, attempts: [], error: err?.message || 'Network error' };
  }
}

export function getFreeTrialPopupKey(config: FreeTrialConfig, screen: string): string {
  return `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}:${screen}`;
}

export function shouldShowFreeTrialPopup(config: FreeTrialConfig | null, screen: string): boolean {
  if (!config || !config.enabled || !config.selectedTestId || config.autoDisabled || config.status === 'TEST_UNAVAILABLE') {
    return false;
  }
  if (typeof window === 'undefined') return false;

  const freq = config.frequency || 'once_per_session';
  const stamp = `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}`;

  if (freq === 'always') {
    return true;
  }

  // Even on 'every_visit', don't spam on every Home <-> Mock Tests switch inside the same tab load
  if (freq === 'every_visit' || freq === 'once_per_session') {
    try {
      return sessionStorage.getItem(POPUP_SESSION_KEY) !== stamp;
    } catch {
      return true;
    }
  }

  if (freq === 'once_ever') {
    try {
      return localStorage.getItem(POPUP_EVER_KEY) !== stamp;
    } catch {
      return true;
    }
  }

  if (freq === 'once_per_day') {
    return readPopupTimestamps(stamp).length < 1;
  }

  if (freq === 'twice_per_24h') {
    return readPopupTimestamps(stamp).length < 2;
  }

  if (freq === 'custom') {
    const maxShows = Math.max(1, Math.min(50, Math.floor(Number(config.maxShowsPer24h) || 1)));
    return readPopupTimestamps(stamp).length < maxShows;
  }

  void screen;
  return true;
}

export function markFreeTrialPopupDismissed(config: FreeTrialConfig): void {
  if (typeof window === 'undefined') return;
  const stamp = `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}`;
  const today = new Date().toISOString().slice(0, 10);
  const now = Date.now();

  if (config.frequency === 'always') {
    return;
  }

  if (config.frequency === 'once_ever') {
    try {
      localStorage.setItem(POPUP_EVER_KEY, stamp);
    } catch {}
    return;
  }

  if (config.frequency === 'once_per_day' || config.frequency === 'twice_per_24h' || config.frequency === 'custom') {
    writePopupTimestamp(stamp, now);
    if (config.frequency === 'once_per_day') {
      try {
        localStorage.setItem(POPUP_DAILY_KEY, `${stamp}:${today}`);
      } catch {}
    }
    return;
  }

  try {
    sessionStorage.setItem(POPUP_SESSION_KEY, stamp);
  } catch {}
}

export async function fetchDatabaseAuditReport(): Promise<{ success: boolean; audit?: any; error?: string }> {
  try {
    const resp = await fetch('/api/db/audit', {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `GET /api/db/audit (${resp.status})`);
      return { success: false, error: data?.error || `HTTP ${resp.status}` };
    }
    trackApiResult(true);
    return { success: true, audit: data };
  } catch (err: any) {
    trackApiResult(false, 'GET /api/db/audit');
    return { success: false, error: err?.message || 'Network error running audit' };
  }
}

export async function runDatabaseHealthProbe(): Promise<{ success: boolean; probe?: any; error?: string }> {
  try {
    const resp = await fetch('/api/db/health-probe', {
      method: 'POST',
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `POST /api/db/health-probe (${resp.status})`);
      return { success: false, error: data?.error || `HTTP ${resp.status}` };
    }
    trackApiResult(true);
    return { success: true, probe: data };
  } catch (err: any) {
    trackApiResult(false, 'POST /api/db/health-probe');
    return { success: false, error: err?.message || 'Network error running health probe' };
  }
}

export async function fetchSeoConfig(): Promise<{ success: boolean; config: SeoConfig; error?: string }> {
  try {
    const resp = await fetch('/api/seo-config', {
      cache: 'no-store'
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return { success: false, config: { ...DEFAULT_SEO_CONFIG }, error: data?.error || `HTTP ${resp.status}` };
    }
    return { success: true, config: { ...DEFAULT_SEO_CONFIG, ...(data.config || {}) } };
  } catch (err: any) {
    return { success: false, config: { ...DEFAULT_SEO_CONFIG }, error: err?.message };
  }
}

export async function saveSeoConfig(payload: Partial<SeoConfig>): Promise<{ success: boolean; config: SeoConfig; error?: string }> {
  try {
    const resp = await fetch('/api/seo-config', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminRequestHeaders()
      },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      trackApiResult(false, `POST /api/seo-config (${resp.status})`);
      return { success: false, config: { ...DEFAULT_SEO_CONFIG, ...(payload as any) }, error: data?.error || `HTTP ${resp.status}` };
    }
    trackApiResult(true);
    return { success: true, config: { ...DEFAULT_SEO_CONFIG, ...(data.config || {}) } };
  } catch (err: any) {
    trackApiResult(false, 'POST /api/seo-config');
    return { success: false, config: { ...DEFAULT_SEO_CONFIG, ...(payload as any) }, error: err?.message || 'Network error saving SEO settings.' };
  }
}
