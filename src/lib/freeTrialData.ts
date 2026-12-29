import {
  FreeTrialAttempt,
  FreeTrialConfig,
  MockTest,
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
  bannerImageUrl: DEFAULT_FREE_TRIAL_BANNER,
  durationOverrideMinutes: null,
  frequency: 'once_per_session',
  attemptPolicy: 'unlimited',
  autoDisabled: false,
  warning: null
};

const POPUP_SESSION_KEY = 'neetmbbs_free_trial_seen_session_v1';
const POPUP_DAILY_KEY = 'neetmbbs_free_trial_seen_day_v1';

export interface FreeTrialPayloadResponse {
  success: boolean;
  config: FreeTrialConfig;
  test: MockTest | null;
  available: boolean;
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

export async function fetchFreeTrialState(): Promise<FreeTrialPayloadResponse> {
  try {
    const resp = await fetch('/api/free-trial', {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return {
        success: false,
        config: { ...DEFAULT_FREE_TRIAL_CONFIG },
        test: null,
        available: false,
        warning: data?.error || `Failed to load free trial settings (HTTP ${resp.status}).`,
        error: data?.error || `HTTP ${resp.status}`
      };
    }
    return {
      success: true,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(data.config || {}) },
      test: data.test || null,
      available: Boolean(data.available),
      warning: data.warning || data.config?.warning || null
    };
  } catch (err: any) {
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG },
      test: null,
      available: false,
      warning: null,
      error: err?.message || 'Network error loading free trial configuration.'
    };
  }
}

export async function saveFreeTrialConfig(
  payload: Partial<FreeTrialConfig>
): Promise<FreeTrialPayloadResponse> {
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
      return {
        success: false,
        config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(payload as any) },
        test: null,
        available: false,
        error: data?.error || `Failed to save free trial settings (HTTP ${resp.status}).`
      };
    }
    return {
      success: true,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(data.config || {}) },
      test: data.test || null,
      available: Boolean(data.available),
      warning: data.warning || data.config?.warning || null
    };
  } catch (err: any) {
    return {
      success: false,
      config: { ...DEFAULT_FREE_TRIAL_CONFIG, ...(payload as any) },
      test: null,
      available: false,
      error: err?.message || 'Network error saving free trial settings.'
    };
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
      return { success: false, attempts: [], error: data?.error || `HTTP ${resp.status}` };
    }
    return { success: true, attempts: Array.isArray(data.attempts) ? data.attempts : [] };
  } catch (err: any) {
    return { success: false, attempts: [], error: err?.message || 'Network error' };
  }
}

export function getFreeTrialPopupKey(config: FreeTrialConfig, screen: string): string {
  return `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}:${screen}`;
}

export function shouldShowFreeTrialPopup(config: FreeTrialConfig | null, screen: string): boolean {
  if (!config || !config.enabled || !config.selectedTestId || config.autoDisabled) return false;
  if (typeof window === 'undefined') return false;

  const freq = config.frequency || 'once_per_session';
  if (freq === 'every_visit') {
    return true;
  }

  const today = new Date().toISOString().slice(0, 10);
  const stamp = `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}`;

  if (freq === 'once_per_session') {
    try {
      return sessionStorage.getItem(POPUP_SESSION_KEY) !== stamp;
    } catch {
      return true;
    }
  }

  if (freq === 'once_per_day') {
    try {
      return localStorage.getItem(POPUP_DAILY_KEY) !== `${stamp}:${today}`;
    } catch {
      return true;
    }
  }

  void screen;
  return true;
}

export function markFreeTrialPopupDismissed(config: FreeTrialConfig): void {
  if (typeof window === 'undefined') return;
  const stamp = `${config.selectedTestId || 'none'}:${config.updatedAt || 'v1'}`;
  const today = new Date().toISOString().slice(0, 10);

  if (config.frequency === 'once_per_session') {
    try {
      sessionStorage.setItem(POPUP_SESSION_KEY, stamp);
    } catch {}
  } else if (config.frequency === 'once_per_day') {
    try {
      localStorage.setItem(POPUP_DAILY_KEY, `${stamp}:${today}`);
    } catch {}
  }
}

export async function fetchDatabaseAuditReport(): Promise<{ success: boolean; audit?: any; error?: string }> {
  try {
    const resp = await fetch('/api/db/audit', {
      cache: 'no-store',
      headers: getAdminRequestHeaders()
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return { success: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { success: true, audit: data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error running audit' };
  }
}
