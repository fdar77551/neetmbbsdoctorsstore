import React, { useEffect, useState } from 'react';
import {
  Globe,
  Save,
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Search,
  Image as ImageIcon,
  ShieldCheck
} from 'lucide-react';
import { SeoConfig, SeoPageOverride } from '../types';
import { DEFAULT_SEO_CONFIG, fetchSeoConfig, saveSeoConfig } from '../lib/freeTrialData';
import {
  CANONICAL_SITE_ORIGIN,
  SEO_EDITABLE_PAGES,
  applyGscVerificationMeta
} from '../lib/seo';

interface AdminSeoManagerProps {
  onConfigSaved?: (config: SeoConfig) => void;
}

export const AdminSeoManager: React.FC<AdminSeoManagerProps> = ({ onConfigSaved }) => {
  const [config, setConfig] = useState<SeoConfig>({ ...DEFAULT_SEO_CONFIG, pages: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchSeoConfig()
      .then((res) => {
        if (!active) return;
        setConfig({
          ...DEFAULT_SEO_CONFIG,
          ...(res.config || {}),
          pages: res.config?.pages && typeof res.config.pages === 'object' ? res.config.pages : {}
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updatePageOverride = (pageKey: string, patch: Partial<SeoPageOverride>) => {
    setConfig((prev) => ({
      ...prev,
      pages: {
        ...(prev.pages || {}),
        [pageKey]: {
          ...((prev.pages || {})[pageKey] || {}),
          ...patch
        }
      }
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await saveSeoConfig(config);
      if (!res.success) {
        setFeedback({ type: 'error', message: res.error || 'Failed to save SEO settings.' });
        return;
      }
      setConfig({
        ...DEFAULT_SEO_CONFIG,
        ...(res.config || {}),
        pages: res.config?.pages && typeof res.config.pages === 'object' ? res.config.pages : {}
      });
      applyGscVerificationMeta(res.config?.gscVerificationCode || '');
      if (onConfigSaved) onConfigSaved(res.config);
      setFeedback({
        type: 'success',
        message: 'SEO settings saved to database. Public pages and sitemap reflect your indexing settings immediately.'
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        <span>Loading SEO settings from database...</span>
      </div>
    );
  }

  const titleLen = config.defaultTitle.trim().length;
  const descLen = config.defaultDescription.trim().length;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
            <Search className="w-3.5 h-3.5" />
            <span>Search Engine Optimization</span>
          </div>
          <h3 className="text-lg sm:text-xl font-black mt-0.5 font-['Outfit',sans-serif]">
            Google Search &amp; SEO Controls
          </h3>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Manage homepage metadata, social share image, Google Search Console verification, and per-page titles, descriptions, and indexing for <span className="font-semibold text-white">{CANONICAL_SITE_ORIGIN}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold shrink-0">
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1.5 border border-white/15"
          >
            <span>robots.txt</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1.5 border border-white/15"
          >
            <span>sitemap.xml</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Homepage & Social Settings */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <Globe className="w-4 h-4 text-blue-600" />
          <h4 className="text-sm font-black text-slate-900">Homepage Metadata &amp; Social Sharing</h4>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">Homepage Title</label>
              <span className={`text-[11px] font-semibold tabular-nums ${titleLen > 75 ? 'text-amber-600' : 'text-slate-500'}`}>
                {titleLen}/100 chars
              </span>
            </div>
            <input
              type="text"
              value={config.defaultTitle}
              maxLength={100}
              onChange={(e) => setConfig((prev) => ({ ...prev, defaultTitle: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
              <span>Social Sharing Image (OG Image URL)</span>
            </label>
            <input
              type="text"
              value={config.defaultOgImage}
              maxLength={400}
              onChange={(e) => setConfig((prev) => ({ ...prev, defaultOgImage: e.target.value }))}
              placeholder="https://neetmbbsdoctors.site/logo.svg"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700">Homepage Meta Description</label>
            <span className={`text-[11px] font-semibold tabular-nums ${descLen > 200 ? 'text-amber-600' : 'text-slate-500'}`}>
              {descLen}/240 chars
            </span>
          </div>
          <textarea
            rows={2}
            value={config.defaultDescription}
            maxLength={240}
            onChange={(e) => setConfig((prev) => ({ ...prev, defaultDescription: e.target.value }))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Google Search Console Verification Token (Optional)</span>
          </label>
          <input
            type="text"
            value={config.gscVerificationCode}
            onChange={(e) => setConfig((prev) => ({ ...prev, gscVerificationCode: e.target.value }))}
            placeholder='Paste real code or <meta name="google-site-verification" content="..." />'
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-[11px] text-slate-500">
            Leave blank until you receive your real verification code or DNS TXT record from Google Search Console.
          </p>
        </div>

        {/* Live Google Search Snippet Preview */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Search Snippet Preview</div>
          <div className="text-xs text-emerald-700 font-medium">{CANONICAL_SITE_ORIGIN}/</div>
          <div className="text-sm sm:text-base font-semibold text-blue-700 leading-snug">
            {config.defaultTitle || DEFAULT_SEO_CONFIG.defaultTitle}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {config.defaultDescription || DEFAULT_SEO_CONFIG.defaultDescription}
          </p>
        </div>
      </div>

      {/* Per-Page SEO Overrides */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="border-b border-slate-100 pb-2.5">
          <h4 className="text-sm font-black text-slate-900">Page-Specific Titles, Descriptions &amp; Indexing</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Leave fields blank to use built-in defaults. Unchecking indexing sets <code className="bg-slate-100 px-1 rounded">noindex, follow</code> and removes the page from <code className="bg-slate-100 px-1 rounded">sitemap.xml</code>.
          </p>
        </div>

        <div className="space-y-3">
          {SEO_EDITABLE_PAGES.map((page) => {
            const override = config.pages?.[page.key] || {};
            const isIndexable = override.indexable !== false;
            return (
              <div key={page.key} className="rounded-xl border border-slate-200 p-3 sm:p-3.5 space-y-2.5 bg-slate-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-slate-900">{page.label}</div>
                    <div className="text-[11px] font-mono text-slate-500">{page.path}</div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isIndexable}
                      onChange={(e) => updatePageOverride(page.key, { indexable: e.target.checked })}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{isIndexable ? 'Index in Google' : 'Excluded (noindex)'}</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={override.title ?? ''}
                    maxLength={100}
                    onChange={(e) => updatePageOverride(page.key, { title: e.target.value })}
                    placeholder={page.title}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="text"
                    value={override.description ?? ''}
                    maxLength={220}
                    onChange={(e) => updatePageOverride(page.key, { description: e.target.value })}
                    placeholder={page.description}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 pt-1">
          Private routes (<code className="bg-slate-100 px-1 rounded">/admin</code>, <code className="bg-slate-100 px-1 rounded">/login</code>, <code className="bg-slate-100 px-1 rounded">/account</code>, <code className="bg-slate-100 px-1 rounded">/orders</code>, <code className="bg-slate-100 px-1 rounded">/my-pdfs</code>, <code className="bg-slate-100 px-1 rounded">/wishlist</code>, <code className="bg-slate-100 px-1 rounded">/mock-tests/cbt</code>) are always protected with <code className="bg-slate-100 px-1 rounded">noindex, nofollow</code>. Google automatically selects sitelinks and rankings cannot be guaranteed.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Saving SEO Settings...' : 'Save All SEO Settings'}</span>
        </button>
      </div>
    </form>
  );
};
