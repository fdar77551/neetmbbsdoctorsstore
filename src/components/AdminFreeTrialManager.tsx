import React, { useEffect, useRef, useState } from 'react';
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
  RotateCcw,
  Trash2,
  Crop,
  Globe,
  ExternalLink,
  HardDrive,
  Activity,
  X
} from 'lucide-react';
import {
  FreeTrialAttempt,
  FreeTrialAttemptPolicy,
  FreeTrialConfig,
  FreeTrialFrequency,
  FreeTrialStatus,
  MockTest,
  SeoConfig
} from '../types';
import {
  DEFAULT_FREE_TRIAL_BANNER,
  DEFAULT_FREE_TRIAL_CONFIG,
  DEFAULT_SEO_CONFIG,
  deleteUnreferencedR2File,
  fetchDatabaseAuditReport,
  fetchFreeTrialAttempts,
  fetchFreeTrialState,
  fetchProductionMockTestsForTrial,
  fetchSeoConfig,
  getApiDiagnostics,
  removeFreeTrialPopup,
  runDatabaseHealthProbe,
  saveFreeTrialConfig,
  saveSeoConfig,
  uploadFreeTrialBannerWithProgress
} from '../lib/freeTrialData';
import { resolveImageUrl } from '../lib/storage';
import { applyGscVerificationMeta } from '../lib/seo';
import { FreeTrialPopup } from './FreeTrialPopup';

export const AdminFreeTrialManager: React.FC = () => {
  const [config, setConfig] = useState<FreeTrialConfig>({ ...DEFAULT_FREE_TRIAL_CONFIG });
  const [status, setStatus] = useState<FreeTrialStatus>('DISABLED');
  const [tests, setTests] = useState<MockTest[]>([]);
  const [selectedTestMeta, setSelectedTestMeta] = useState<MockTest | null>(null);
  const [attempts, setAttempts] = useState<FreeTrialAttempt[]>([]);

  // Health & Audit States
  const [audit, setAudit] = useState<any>(null);
  const [probe, setProbe] = useState<any>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [isProbing, setIsProbing] = useState(false);

  // SEO / GSC Config States
  const [seoConfig, setSeoConfig] = useState<SeoConfig>({ ...DEFAULT_SEO_CONFIG });
  const [isSavingSeo, setIsSavingSeo] = useState(false);
  const [seoFeedback, setSeoFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Loading & UI States
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRemovingPopup, setIsRemovingPopup] = useState(false);
  const [confirmRemovePopup, setConfirmRemovePopup] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [serverWarning, setServerWarning] = useState<string | null>(null);
  const [testsError, setTestsError] = useState<string | null>(null);

  // Image Upload + Interactive Cropper States
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropSourceFile, setCropSourceFile] = useState<File | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropPosX, setCropPosX] = useState(50);
  const [cropPosY, setCropPosY] = useState(50);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadAll = async () => {
    setIsLoading(true);
    setTestsError(null);
    try {
      const [ftRes, dbTestsRes, attRes, seoRes] = await Promise.all([
        fetchFreeTrialState(),
        fetchProductionMockTestsForTrial(),
        fetchFreeTrialAttempts(),
        fetchSeoConfig()
      ]);

      // STRICT: dropdown shows ONLY tests that exist in the production database!
      if (dbTestsRes.success) {
        setTests(dbTestsRes.tests);
      } else {
        setTests([]);
        setTestsError(dbTestsRes.error || 'Could not fetch mock tests from database.');
      }

      if (ftRes.success) {
        setConfig(ftRes.config);
        setSelectedTestMeta(ftRes.test);
        setStatus(ftRes.status || ftRes.config.status || 'DISABLED');
        setServerWarning(ftRes.warning || null);
      } else if (ftRes.error) {
        setFeedback({ type: 'error', message: `Failed to load free trial settings: ${ftRes.error}` });
      }

      if (attRes.success) {
        setAttempts(attRes.attempts);
      }

      if (seoRes.success) {
        setSeoConfig(seoRes.config);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // Cleanup any temporary object URL on unmount
    return () => {
      if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
    };
  }, []);

  const handleRunFullHealthCheck = async () => {
    setIsAuditing(true);
    setIsProbing(true);
    try {
      const [auditRes, probeRes] = await Promise.all([
        fetchDatabaseAuditReport(),
        runDatabaseHealthProbe()
      ]);
      if (auditRes.success && auditRes.audit) {
        setAudit(auditRes.audit);
      } else {
        setFeedback({ type: 'error', message: `Database audit failed: ${auditRes.error || 'Unknown error'}` });
      }
      if (probeRes.probe) {
        setProbe(probeRes.probe);
      } else if (probeRes.error) {
        setProbe({ success: false, d1: { ok: false, error: probeRes.error }, r2: { ok: false, error: probeRes.error } });
      }
    } finally {
      setIsAuditing(false);
      setIsProbing(false);
    }
  };

  const handlePickBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setUploadStatusMsg({ type: 'error', message: `Unsupported image format "${file.type}". Please choose JPG, PNG, WebP, or GIF.` });
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setUploadStatusMsg({ type: 'error', message: `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max input size is 12 MB.` });
      return;
    }

    if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
    const localPreviewUrl = URL.createObjectURL(file);
    setCropSourceFile(file);
    setCropSourceUrl(localPreviewUrl);
    setCropZoom(1);
    setCropPosX(50);
    setCropPosY(50);
    setUploadStatusMsg(null);
  };

  const cancelCrop = () => {
    if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
    setCropSourceUrl(null);
    setCropSourceFile(null);
    setUploadProgress(0);
  };

  const cropAndUploadToR2 = async () => {
    if (!cropSourceUrl || !cropSourceFile) return;
    setIsUploadingBanner(true);
    setUploadProgress(5);
    setUploadStatusMsg(null);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode selected image.'));
        el.src = cropSourceUrl;
      });

      // Render crisp 16:9 crop onto canvas (1280x720)
      const targetW = 1280;
      const targetH = 720;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas cropping is not supported in this browser.');

      const imgRatio = img.naturalWidth / img.naturalHeight;
      const targetRatio = targetW / targetH;
      let baseDrawW = img.naturalWidth;
      let baseDrawH = img.naturalHeight;
      if (imgRatio > targetRatio) {
        baseDrawW = img.naturalHeight * targetRatio;
      } else {
        baseDrawH = img.naturalWidth / targetRatio;
      }

      const cropW = baseDrawW / cropZoom;
      const cropH = baseDrawH / cropZoom;
      const maxOffsetX = Math.max(0, img.naturalWidth - cropW);
      const maxOffsetY = Math.max(0, img.naturalHeight - cropH);
      const sx = (cropPosX / 100) * maxOffsetX;
      const sy = (cropPosY / 100) * maxOffsetY;

      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not encode cropped image.'))),
          'image/jpeg',
          0.9
        );
      });

      const baseName = cropSourceFile.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'trial-banner';
      const uploadRes = await uploadFreeTrialBannerWithProgress(blob, `${baseName}.jpg`, (pct) => {
        setUploadProgress(pct);
      });

      if (!uploadRes.success || !uploadRes.url) {
        setUploadStatusMsg({
          type: 'error',
          message: uploadRes.error || 'Upload to Cloudflare R2 failed. Check Worker R2 binding and redeploy.'
        });
        return;
      }

      // Clean up temporary preview URL after real R2 upload succeeds
      cancelCrop();

      // Update local state AND remind admin to save
      setConfig((prev) => ({
        ...prev,
        bannerImageUrl: uploadRes.url!,
        bannerObjectPosition: '50% 50%'
      }));
      setUploadStatusMsg({
        type: 'success',
        message: 'Uploaded to Cloudflare R2! Click "Save & Publish Settings" below to persist on the live website.'
      });
    } catch (err: any) {
      setUploadStatusMsg({
        type: 'error',
        message: err?.message || 'Unexpected error cropping/uploading image.'
      });
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleRemoveBannerImage = async () => {
    const previousUrl = config.bannerImageUrl;
    setConfig((prev) => ({ ...prev, bannerImageUrl: '', bannerObjectPosition: '50% 50%' }));
    if (previousUrl && previousUrl.includes('/api/r2/file/')) {
      const del = await deleteUnreferencedR2File(previousUrl);
      setUploadStatusMsg({
        type: 'success',
        message: del.deleted
          ? 'Banner removed from form and unreferenced file deleted from R2. Click "Save & Publish Settings".'
          : 'Banner cleared (default 3D art will display). Click "Save & Publish Settings" to apply.'
      });
    } else {
      setUploadStatusMsg({ type: 'success', message: 'Banner cleared (default 3D art will display). Click "Save & Publish Settings".' });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cropSourceUrl) {
      setFeedback({ type: 'warning', message: 'Please finish uploading or cancel your pending cropped image before saving.' });
      return;
    }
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
      setStatus(res.status || res.config.status || 'DISABLED');
      setServerWarning(res.warning || null);

      // Avoid showing the same warning twice!
      if (!res.warning) {
        if (res.config.enabled) {
          setFeedback({
            type: 'success',
            message: `Published Free Trial Popup for "${res.test?.title || res.config.selectedTestId}". Students will now see it on Home & Mock Tests.`
          });
        } else {
          setFeedback({ type: 'success', message: 'Free Trial settings saved to database (popup is currently disabled).' });
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveEntirePopup = async () => {
    setIsRemovingPopup(true);
    setFeedback(null);
    try {
      const res = await removeFreeTrialPopup();
      if (!res.success) {
        setFeedback({ type: 'error', message: res.error || 'Failed to remove promotional popup.' });
        return;
      }
      setConfig(res.config);
      setSelectedTestMeta(null);
      setStatus('DISABLED');
      setServerWarning(null);
      setConfirmRemovePopup(false);
      setFeedback({ type: 'success', message: 'Promotional popup removed and cleared from the database.' });
    } finally {
      setIsRemovingPopup(false);
    }
  };

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSeo(true);
    setSeoFeedback(null);
    try {
      const res = await saveSeoConfig(seoConfig);
      if (!res.success) {
        setSeoFeedback({ type: 'error', message: res.error || 'Failed to save SEO settings.' });
        return;
      }
      setSeoConfig(res.config);
      applyGscVerificationMeta(res.config.gscVerificationCode);
      setSeoFeedback({
        type: 'success',
        message: res.config.gscVerificationCode
          ? 'SEO settings & Google Search Console verification meta tag saved to database.'
          : 'SEO settings saved to database.'
      });
    } finally {
      setIsSavingSeo(false);
    }
  };

  const chosenTest = tests.find((t) => t.id === config.selectedTestId) || selectedTestMeta || null;
  const publishedCount = tests.filter((t) => t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted').length;
  const selectedIdMissingFromDb = Boolean(config.selectedTestId && !tests.some((t) => t.id === config.selectedTestId));
  const diagnostics = getApiDiagnostics();

  const resolvedSavedPreview =
    config.bannerImageUrl && !config.bannerImageUrl.startsWith('/src/')
      ? resolveImageUrl(config.bannerImageUrl)
      : DEFAULT_FREE_TRIAL_BANNER;

  const statusStyle =
    status === 'ACTIVE'
      ? 'bg-emerald-400 text-slate-950'
      : status === 'TEST_UNAVAILABLE'
        ? 'bg-amber-300 text-slate-950'
        : 'bg-white/20 text-white border border-white/30';
  const statusLabel =
    status === 'ACTIVE' ? 'ACTIVE' : status === 'TEST_UNAVAILABLE' ? 'TEST UNAVAILABLE' : 'DISABLED';

  return (
    <div className="space-y-5">
      {/* Header with Live Status Pill */}
      <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-purple-700 rounded-2xl p-4 sm:p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Sparkles className="w-4 h-4" />
              <span>Free Trial &amp; Database Health</span>
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide ${statusStyle}`}>
              {statusLabel}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-black font-['Outfit',sans-serif]">
            Free Trial Test Settings
          </h3>
          <p className="text-xs text-blue-100 max-w-xl">
            Reads directly from production Cloudflare D1. Select any published test and upload a permanent R2 banner image.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={loadAll}
            disabled={isLoading}
            className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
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

      {/* Single Deduplicated Admin Warning Banner */}
      {serverWarning && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-3 flex items-start gap-2.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-black">Admin Warning — Popup Status: {statusLabel}</p>
            <p className="font-medium">{serverWarning}</p>
          </div>
        </div>
      )}

      {/* Tests Fetch Error */}
      {testsError && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{testsError}</span>
        </div>
      )}

      {/* Save / Action Feedback */}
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

      {/* Main Free Trial Settings Form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        {/* Enable Toggle */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-indigo-600" />
              <span>Enable Free Trial Popup</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Shown automatically when students open Home or Mock Tests.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={config.enabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            />
            <div className="w-12 h-7 bg-slate-200 rounded-full peer peer-checked:bg-emerald-600 transition-colors after:content-[''] after:absolute after:top-1 after:left-1 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5 shadow-inner" />
          </label>
        </div>

        {/* Select Published Mock Test (STRICT D1 List) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Select Mock Test (Production Database · {publishedCount} published)
            </label>
            <select
              value={config.selectedTestId || ''}
              onChange={(e) => {
                setServerWarning(null);
                setConfig((prev) => ({ ...prev, selectedTestId: e.target.value || null }));
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Choose a published D1 test --</option>
              {selectedIdMissingFromDb && config.selectedTestId && (
                <option value={config.selectedTestId}>
                  ⚠ Missing in DB: {config.selectedTestId} (select another test)
                </option>
              )}
              {tests.map((t) => {
                const isPub = t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted';
                return (
                  <option key={t.id} value={t.id} disabled={!isPub}>
                    {t.title} ({isPub ? 'Published' : 'Draft/Unlisted'} · {t.totalQuestions || t.questionsCount || 0} Qs · {t.durationMinutes || 60}m)
                  </option>
                );
              })}
            </select>
            <p className="text-[11px] text-slate-500">
              Only tests currently saved &amp; published in production Cloudflare D1 appear here.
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
                setConfig((prev) => ({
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
            <label className="block text-xs font-bold text-slate-700">Popup Heading</label>
            <input
              type="text"
              value={config.promoTitle}
              onChange={(e) => setConfig((prev) => ({ ...prev, promoTitle: e.target.value }))}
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
                onChange={(e) => setConfig((prev) => ({ ...prev, badgeLabel: e.target.value }))}
                placeholder="FREE ACCESS"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Button Text</label>
              <input
                type="text"
                value={config.ctaText}
                onChange={(e) => setConfig((prev) => ({ ...prev, ctaText: e.target.value }))}
                placeholder="START FREE TEST"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Popup Description</label>
          <textarea
            rows={2}
            value={config.promoDescription}
            onChange={(e) => setConfig((prev) => ({ ...prev, promoDescription: e.target.value }))}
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
              onChange={(e) => setConfig((prev) => ({ ...prev, frequency: e.target.value as FreeTrialFrequency }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="always">Always (every site open / refresh)</option>
              <option value="once_per_session">Once per browser session (Recommended)</option>
              <option value="once_per_day">Once in 24 hours</option>
              <option value="twice_per_24h">Twice in 24 hours</option>
              <option value="once_ever">Once per user (ever)</option>
              <option value="every_visit">Once per tab visit</option>
              <option value="custom">Custom times per 24 hours</option>
            </select>
            {config.frequency === 'custom' && (
              <div className="flex items-center gap-2 pt-1.5">
                <label className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                  Max shows per 24 hrs:
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={config.maxShowsPer24h ?? 3}
                  onChange={(e) => {
                    const n = Math.max(1, Math.min(50, Math.floor(Number(e.target.value) || 1)));
                    setConfig((prev) => ({ ...prev, maxShowsPer24h: n }));
                  }}
                  className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Attempt Policy (Backend Enforced)</span>
            </label>
            <select
              value={config.attemptPolicy}
              onChange={(e) => setConfig((prev) => ({ ...prev, attemptPolicy: e.target.value as FreeTrialAttemptPolicy }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="unlimited">Allow unlimited attempts</option>
              <option value="once_per_user">Once per student account</option>
              <option value="once_per_day">Once per day per student</option>
            </select>
          </div>
        </div>

        {/* Promotional Banner Image Upload + Interactive Cropper */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="block text-xs font-bold text-slate-700">
              Promotional Banner Image (Stored permanently in Cloudflare R2)
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handlePickBannerFile}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingBanner}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{config.bannerImageUrl ? 'Replace Image' : 'Upload Image'}</span>
              </button>
              {config.bannerImageUrl && (
                <button
                  type="button"
                  onClick={handleRemoveBannerImage}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  cancelCrop();
                  setConfig((prev) => ({ ...prev, bannerImageUrl: '', bannerObjectPosition: '50% 50%' }));
                  setUploadStatusMsg({ type: 'success', message: 'Switched back to built-in 3D NEET illustration. Click "Save & Publish Settings".' });
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Default Art</span>
              </button>
            </div>
          </div>

          {/* Pending Image Cropper & Position Editor */}
          {cropSourceUrl ? (
            <div className="rounded-2xl border-2 border-indigo-300 bg-indigo-50/40 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-indigo-900 flex items-center gap-1.5">
                  <Crop className="w-4 h-4" />
                  <span>Crop &amp; Position Banner (16:9)</span>
                </span>
                <button
                  type="button"
                  onClick={cancelCrop}
                  disabled={isUploadingBanner}
                  className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                  aria-label="Cancel crop"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative aspect-[16/9] w-full max-w-md mx-auto overflow-hidden rounded-xl bg-slate-900 shadow-inner border border-indigo-200">
                <img
                  src={cropSourceUrl}
                  alt="Crop preview"
                  style={{
                    objectPosition: `${cropPosX}% ${cropPosY}%`,
                    transform: `scale(${cropZoom})`,
                    transformOrigin: `${cropPosX}% ${cropPosY}%`
                  }}
                  className="w-full h-full object-cover select-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] font-bold text-slate-700">
                <label className="space-y-1">
                  <span className="flex justify-between"><span>Zoom</span><span>{cropZoom.toFixed(1)}×</span></span>
                  <input type="range" min={1} max={2.5} step={0.1} value={cropZoom} onChange={(e) => setCropZoom(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between"><span>Horizontal</span><span>{cropPosX}%</span></span>
                  <input type="range" min={0} max={100} step={1} value={cropPosX} onChange={(e) => setCropPosX(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between"><span>Vertical</span><span>{cropPosY}%</span></span>
                  <input type="range" min={0} max={100} step={1} value={cropPosY} onChange={(e) => setCropPosY(Number(e.target.value))} className="w-full accent-indigo-600" />
                </label>
              </div>

              {isUploadingBanner && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-indigo-800">
                    <span>Uploading to Cloudflare R2…</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-indigo-100 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-600 to-blue-500 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelCrop}
                  disabled={isUploadingBanner}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={cropAndUploadToR2}
                  disabled={isUploadingBanner}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isUploadingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{isUploadingBanner ? `Uploading ${uploadProgress}%` : 'Crop & Upload to R2'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Current Banner Live Preview */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                <img
                  src={resolvedSavedPreview}
                  alt="Current banner preview"
                  style={{ objectPosition: config.bannerObjectPosition || '50% 50%' }}
                  className="w-full h-full object-cover"
                />
                {!config.bannerImageUrl && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold">
                    Built-in Default 3D Art
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-600">
                  Saved R2 Image URL (permanent)
                </label>
                <input
                  type="text"
                  value={config.bannerImageUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, bannerImageUrl: e.target.value }))}
                  placeholder="/api/r2/file/free-trial-banners/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-500">
                  Upload via the button above to store permanently in Cloudflare R2. Temporary blob/base64 URLs are blocked.
                </p>
              </div>
            </div>
          )}

          {uploadStatusMsg && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                uploadStatusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {uploadStatusMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{uploadStatusMsg.message}</span>
            </div>
          )}
        </div>

        {/* Save, Preview & Remove Popup Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div>
            {!confirmRemovePopup ? (
              <button
                type="button"
                onClick={() => setConfirmRemovePopup(true)}
                className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Promotional Popup</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-700">Clear popup from DB?</span>
                <button
                  type="button"
                  disabled={isRemovingPopup}
                  onClick={handleRemoveEntirePopup}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer disabled:opacity-60"
                >
                  {isRemovingPopup ? 'Removing…' : 'Confirm Remove'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemovePopup(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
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
              disabled={isSaving || isUploadingBanner}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'Publishing...' : 'Save & Publish Settings'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Database & R2 Storage Health Check */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-600" />
              <span>Database &amp; Storage Health Check</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Runs real D1 and R2 read/write/delete probes plus live table counts without exposing secrets.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunFullHealthCheck}
            disabled={isAuditing || isProbing}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            {(isAuditing || isProbing) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
            <span>{(isAuditing || isProbing) ? 'Checking...' : 'Run Health Check'}</span>
          </button>
        </div>

        {/* Live Health Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Database className="w-3 h-3" /> Database (D1)</div>
            <div className={`font-black mt-0.5 ${probe?.d1?.ok ? 'text-emerald-700' : probe ? 'text-rose-700' : 'text-slate-700'}`}>
              {probe ? (probe.d1?.ok ? `Connected · ${probe.d1.latencyMs}ms` : 'Error') : 'Click Check'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><HardDrive className="w-3 h-3" /> Storage (R2)</div>
            <div className={`font-black mt-0.5 ${probe?.r2?.ok ? 'text-emerald-700' : probe ? 'text-amber-700' : 'text-slate-700'}`}>
              {probe ? (probe.r2?.ok ? `Verified · ${probe.r2.latencyMs}ms` : probe.r2?.error || 'Unavailable') : 'Click Check'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500">Last Sync</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {diagnostics.lastSuccessfulSync ? new Date(diagnostics.lastSuccessfulSync).toLocaleTimeString() : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <div className="text-[11px] font-semibold text-slate-500">Failed API Requests</div>
            <div className={`font-black mt-0.5 ${diagnostics.failedRequests > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
              {diagnostics.failedRequests}
            </div>
          </div>
        </div>

        {audit && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600 tabular-nums">
              <span>Platform: <strong className="text-slate-900">{audit.platform}</strong></span>
              <span aria-hidden="true">·</span>
              <span>DB: <strong className="text-slate-900">{audit.databaseName}</strong></span>
              <span aria-hidden="true">·</span>
              <span>R2 Bucket: <strong className="text-slate-900">{audit.r2Bucket}</strong></span>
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

      {/* Google Search Console & Technical SEO Settings */}
      <form onSubmit={handleSaveSeo} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-blue-600" />
              <span>Google Search Console &amp; SEO (neetmbbsdoctors.site)</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Add your optional Google HTML verification tag or token. Do not paste fake codes — leave blank until obtained from Google Search Console.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1">
              <span>robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1">
              <span>sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Google Search Console Verification Token or Meta Tag (Optional)
            </label>
            <input
              type="text"
              value={seoConfig.gscVerificationCode}
              onChange={(e) => setSeoConfig((prev) => ({ ...prev, gscVerificationCode: e.target.value }))}
              placeholder='Paste code or <meta name="google-site-verification" content="..." />'
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">Default Homepage SEO Title</label>
            <input
              type="text"
              value={seoConfig.defaultTitle}
              onChange={(e) => setSeoConfig((prev) => ({ ...prev, defaultTitle: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Default Homepage Meta Description</label>
          <textarea
            rows={2}
            value={seoConfig.defaultDescription}
            onChange={(e) => setSeoConfig((prev) => ({ ...prev, defaultDescription: e.target.value }))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {seoFeedback && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
              seoFeedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {seoFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{seoFeedback.message}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingSeo}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {isSavingSeo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSavingSeo ? 'Saving SEO...' : 'Save SEO Settings'}</span>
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
                {attempts.slice(0, 25).map((a) => (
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
