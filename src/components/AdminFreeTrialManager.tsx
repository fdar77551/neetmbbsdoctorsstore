import React, { useEffect, useState } from 'react';
import {
  Gift,
  Save,
  Eye,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Upload,
  Database,
  ShieldCheck,
  Clock,
  Users,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import {
  FreeTrialAttempt,
  FreeTrialAttemptPolicy,
  FreeTrialConfig,
  FreeTrialFrequency,
  MockTest
} from '../types';
import {
  DEFAULT_FREE_TRIAL_BANNER,
  DEFAULT_FREE_TRIAL_CONFIG,
  fetchDatabaseAuditReport,
  fetchFreeTrialAttempts,
  fetchFreeTrialState,
  saveFreeTrialConfig
} from '../lib/freeTrialData';
import { getStoredMockTests, syncAllMockTestsFromSources } from '../lib/mockTestData';
import { getAdminRequestHeaders } from '../lib/firebase';
import { FreeTrialPopup } from './FreeTrialPopup';

export const AdminFreeTrialManager: React.FC = () => {
  const [config, setConfig] = useState<FreeTrialConfig>({ ...DEFAULT_FREE_TRIAL_CONFIG });
  const [tests, setTests] = useState<MockTest[]>(() => getStoredMockTests());
  const [selectedTestMeta, setSelectedTestMeta] = useState<MockTest | null>(null);
  const [attempts, setAttempts] = useState<FreeTrialAttempt[]>([]);
  const [audit, setAudit] = useState<any>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [serverWarning, setServerWarning] = useState<string | null>(null);

  const loadAll = async () => {
    setIsLoading(true);
    try {
      const [ftRes, syncedTests, attRes] = await Promise.all([
        fetchFreeTrialState(),
        syncAllMockTestsFromSources().catch(() => getStoredMockTests()),
        fetchFreeTrialAttempts()
      ]);
      if (Array.isArray(syncedTests) && syncedTests.length > 0) {
        setTests(syncedTests);
      }
      if (ftRes.success) {
        setConfig(ftRes.config);
        setSelectedTestMeta(ftRes.test);
        setServerWarning(ftRes.warning || null);
      } else if (ftRes.error) {
        setFeedback({ type: 'error', message: `Failed to load free trial settings: ${ftRes.error}` });
      }
      if (attRes.success) {
        setAttempts(attRes.attempts);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRunAudit = async () => {
    setIsAuditing(true);
    try {
      const res = await fetchDatabaseAuditReport();
      if (res.success && res.audit) {
        setAudit(res.audit);
      } else {
        setFeedback({ type: 'error', message: `Audit failed: ${res.error || 'Unknown error'}` });
      }
    } finally {
      setIsAuditing(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBanner(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'free-trial-banners');
      const resp = await fetch('/api/upload', {
        method: 'POST',
        headers: getAdminRequestHeaders(),
        body: formData
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && (data.url || data.publicUrl)) {
        const uploadedUrl = data.url || data.publicUrl;
        setConfig(prev => ({ ...prev, bannerImageUrl: uploadedUrl }));
        setFeedback({ type: 'success', message: 'Banner uploaded! Click "Save & Publish" to apply.' });
      } else {
        setFeedback({
          type: 'error',
          message: data.error || 'Image upload failed. You can paste a direct image URL below instead.'
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: `Upload error: ${err?.message || 'Network error'}` });
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveFreeTrialConfig(config);
      if (!res.success) {
        setFeedback({ type: 'error', message: res.error || 'Failed to save free trial settings.' });
        return;
      }
      setConfig(res.config);
      setSelectedTestMeta(res.test);
      setServerWarning(res.warning || null);

      if (res.warning) {
        setFeedback({ type: 'warning', message: res.warning });
      } else if (res.config.enabled) {
        setFeedback({
          type: 'success',
          message: `Published Free Trial Popup for "${res.test?.title || res.config.selectedTestId}". Students will now see it on Home & Mock Tests!`
        });
      } else {
        setFeedback({ type: 'success', message: 'Free Trial settings saved (popup is currently disabled).' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const chosenTest =
    tests.find(t => t.id === config.selectedTestId) ||
    selectedTestMeta ||
    null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-purple-700 rounded-2xl p-4 sm:p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <Sparkles className="w-4 h-4" />
            <span>Promotional Experience &amp; Database Audit</span>
          </div>
          <h3 className="text-base sm:text-lg font-black font-['Outfit',sans-serif]">
            Free Trial Test Settings
          </h3>
          <p className="text-xs text-blue-100 max-w-xl">
            Let students experience one admin-selected mock test inside the real CBT engine for free. All paid tests stay backend-protected.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            disabled={isLoading}
            className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            disabled={!chosenTest}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow transition cursor-pointer disabled:opacity-50"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Popup</span>
          </button>
        </div>
      </div>

      {/* Auto-disabled / Server Warning Banner */}
      {serverWarning && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-3 flex items-start gap-2.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-black">Admin Warning</p>
            <p className="font-medium mt-0.5">{serverWarning}</p>
          </div>
        </div>
      )}

      {/* Save Feedback */}
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-current shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Settings Form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        {/* Enable Toggle */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-indigo-600" />
              <span>Enable Free Trial Popup</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically shown when students open Home or Mock Tests.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={config.enabled}
              onChange={(e) => setConfig(prev => ({ ...prev, enabled: e.target.checked }))}
            />
            <div className="w-12 h-7 bg-slate-200 rounded-full peer peer-checked:bg-emerald-600 transition-colors after:content-[''] after:absolute after:top-1 after:left-1 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5 shadow-inner" />
          </label>
        </div>

        {/* Select Mock Test */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Select Free Trial Mock Test
            </label>
            <select
              value={config.selectedTestId || ''}
              onChange={(e) => setConfig(prev => ({ ...prev, selectedTestId: e.target.value || null }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Choose a test --</option>
              {tests.map(t => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status === 'published' ? 'Published' : 'Draft'} · {t.totalQuestions || t.questionsCount || 0} Qs · {t.durationMinutes || 60}m)
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              Only published tests with saved questions can be enabled. Deleting or unpublishing automatically disables the popup.
            </p>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Optional Duration Override (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={360}
              placeholder={chosenTest ? `Default: ${chosenTest.durationMinutes || 180} mins` : 'Leave blank for test default'}
              value={config.durationOverrideMinutes ?? ''}
              onChange={(e) =>
                setConfig(prev => ({
                  ...prev,
                  durationOverrideMinutes: e.target.value ? Number(e.target.value) : null
                }))
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-[11px] text-slate-500">
              Applied strictly when students launch via the Free Trial popup.
            </p>
          </div>
        </div>

        {/* Promo Text Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">Promotional Title</label>
            <input
              type="text"
              value={config.promoTitle}
              onChange={(e) => setConfig(prev => ({ ...prev, promoTitle: e.target.value }))}
              placeholder="FREE NEET TRIAL TEST"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Badge Label</label>
              <input
                type="text"
                value={config.badgeLabel}
                onChange={(e) => setConfig(prev => ({ ...prev, badgeLabel: e.target.value }))}
                placeholder="FREE ACCESS"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">CTA Button Text</label>
              <input
                type="text"
                value={config.ctaText}
                onChange={(e) => setConfig(prev => ({ ...prev, ctaText: e.target.value }))}
                placeholder="START FREE TEST"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Promotional Description</label>
          <textarea
            rows={2}
            value={config.promoDescription}
            onChange={(e) => setConfig(prev => ({ ...prev, promoDescription: e.target.value }))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Display Frequency & Attempt Policy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>Popup Display Frequency</span>
            </label>
            <select
              value={config.frequency}
              onChange={(e) => setConfig(prev => ({ ...prev, frequency: e.target.value as FreeTrialFrequency }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="every_visit">Show on every visit</option>
              <option value="once_per_session">Show once per browser session</option>
              <option value="once_per_day">Show once per day</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Free Trial Attempt Policy (Backend Enforced)</span>
            </label>
            <select
              value={config.attemptPolicy}
              onChange={(e) => setConfig(prev => ({ ...prev, attemptPolicy: e.target.value as FreeTrialAttemptPolicy }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="unlimited">Allow unlimited attempts</option>
              <option value="once_per_user">Once per student account</option>
              <option value="once_per_day">Once per day per student</option>
            </select>
          </div>
        </div>

        {/* Banner Artwork Upload & URL */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">Promotional Banner Artwork</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={config.bannerImageUrl}
              onChange={(e) => setConfig(prev => ({ ...prev, bannerImageUrl: e.target.value }))}
              placeholder="Paste image URL or upload below"
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <label className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
              {isUploadingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{isUploadingBanner ? 'Uploading...' : 'Upload'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
            </label>
            <button
              type="button"
              onClick={() => setConfig(prev => ({ ...prev, bannerImageUrl: DEFAULT_FREE_TRIAL_BANNER }))}
              className="px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1 shrink-0 cursor-pointer"
              title="Reset to default 3D NEET illustration"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Default Art</span>
            </button>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={!chosenTest}
            onClick={() => setIsPreviewOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Eye className="w-4 h-4" />
            <span>Preview</span>
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSaving ? 'Publishing...' : 'Save & Publish Settings'}</span>
          </button>
        </div>
      </form>

      {/* Free Trial Attempts (Stored Separately from Paid Attempts) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-purple-600" />
            <span>Free Trial Attempts ({attempts.length})</span>
          </h4>
          <button
            type="button"
            onClick={async () => {
              const res = await fetchFreeTrialAttempts();
              if (res.success) setAttempts(res.attempts);
            }}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {attempts.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            No free trial attempts recorded yet. Student trial attempts are tracked separately from paid mock test attempts.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Test</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Score</th>
                  <th className="py-2 pr-3 text-right">Accuracy</th>
                  <th className="py-2 text-right">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {attempts.slice(0, 25).map(a => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-3">
                      <div className="font-bold text-slate-900">{a.userName || 'Aspirant'}</div>
                      <div className="text-[11px] text-slate-500">{a.userEmail || 'Guest'}</div>
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-700 max-w-[180px] truncate">{a.testTitle || a.testId}</td>
                    <td className="py-2 pr-3 font-semibold text-slate-700">{a.status}</td>
                    <td className="py-2 pr-3 text-right font-bold text-slate-900">
                      {a.score !== undefined ? `${a.score}${a.maxMarks ? `/${a.maxMarks}` : ''}` : '—'}
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-700">
                      {a.accuracy !== undefined ? `${a.accuracy}%` : '—'}
                    </td>
                    <td className="py-2 text-right text-slate-500">
                      {a.startedAt ? new Date(a.startedAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Production Database & Storage Audit Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-600" />
              <span>Production Database &amp; R2 Storage Audit</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify live row counts and bindings across all D1 modules on the current deployment.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={isAuditing}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            {isAuditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{isAuditing ? 'Auditing...' : 'Run Live Audit'}</span>
          </button>
        </div>

        {audit && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600 tabular-nums">
              <span>Platform: <strong className="text-slate-900">{audit.platform}</strong></span>
              <span aria-hidden="true">·</span>
              <span>DB: <strong className="text-slate-900">{audit.databaseName}</strong></span>
              <span aria-hidden="true">·</span>
              <span>R2 Bucket ({audit.r2Bucket}): <strong className={audit.hasR2Bucket ? 'text-emerald-700' : 'text-amber-700'}>{audit.hasR2Bucket ? 'Connected' : 'Fallback'}</strong></span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 tabular-nums">
              {Object.entries(audit.modules || {}).map(([key, val]: [string, any]) => (
                <div key={key} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-semibold text-slate-500 capitalize">
                    {key.replace(/([A-Z])/g, ' $1')}
                  </div>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {val.total ?? val.rows ?? 0}
                    {val.public !== undefined && (
                      <span className="text-[11px] font-semibold text-emerald-700 ml-1">({val.public} public)</span>
                    )}
                    {val.published !== undefined && (
                      <span className="text-[11px] font-semibold text-blue-700 ml-1">({val.published} pub)</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Preview Popup */}
      {chosenTest && (
        <FreeTrialPopup
          isOpen={isPreviewOpen}
          config={config}
          test={chosenTest}
          isPreview={true}
          onClose={() => setIsPreviewOpen(false)}
          onStartTrial={() => setIsPreviewOpen(false)}
        />
      )}
    </div>
  );
};
