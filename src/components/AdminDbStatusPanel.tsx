import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  FileText,
  BookOpen,
  ClipboardList,
  ShoppingBag,
  Users,
  Layers,
  Cpu,
  Gift,
  Activity,
  ExternalLink
} from 'lucide-react';
import { fetchDatabaseAuditReport, runDatabaseHealthProbe } from '../lib/freeTrialData';

interface StatTileProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent: string;
}

const StatTile: React.FC<StatTileProps> = ({ label, value, sublabel, icon, accent }) => (
  <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs flex items-start gap-3">
    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
      {icon}
    </div>
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide truncate">{label}</div>
      <div className="text-xl font-black text-slate-900 font-['Outfit',sans-serif] tabular-nums leading-tight mt-0.5">
        {value}
      </div>
      {sublabel && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sublabel}</div>}
    </div>
  </div>
);

export const AdminDbStatusPanel: React.FC = () => {
  const [audit, setAudit] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<any>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchDatabaseAuditReport();
    if (res.success && res.audit) {
      setAudit(res.audit);
    } else {
      setError(res.error || 'Could not load Cloudflare D1 status');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const handleProbe = async () => {
    setProbing(true);
    setProbeError(null);
    setProbeResult(null);
    const res = await runDatabaseHealthProbe();
    if (res.success && res.probe) {
      setProbeResult(res.probe);
    } else {
      setProbeError(res.error || 'Health probe failed');
    }
    setProbing(false);
  };

  const modules = audit?.modules || {};
  const products = modules.products || audit?.products || {};
  const books = modules.books || {};
  const pdfs = modules.pdfs || {};
  const mockTests = modules.mockTests || audit?.mockTests || {};
  const testCategories = modules.testCategories || audit?.testCategories || {};
  const parser2Jobs = modules.parser2Jobs || audit?.parser2Jobs || {};
  const orders = modules.orders || audit?.orders || {};
  const usersCount = typeof modules.users?.total === 'number' ? modules.users.total : (audit?.users ?? 0);
  const reviewsCount = typeof modules.reviews?.total === 'number' ? modules.reviews.total : (audit?.reviews ?? 0);
  const couponsCount = typeof modules.coupons?.total === 'number' ? modules.coupons.total : (audit?.coupons ?? 0);
  const trialAttemptsCount = typeof modules.freeTrialAttempts?.total === 'number' ? modules.freeTrialAttempts.total : (audit?.freeTrialAttempts ?? 0);
  const freeTrial = audit?.freeTrial || {};
  const isLocalPreview = audit?.platform === 'nodejs_express';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-black font-['Outfit',sans-serif] leading-tight">
              Cloudflare D1 &amp; R2 Status
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Live counts directly from Cloudflare production storage (Firebase RTDB writes disabled).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAudit}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Counts</span>
          </button>
          <button
            type="button"
            onClick={handleProbe}
            disabled={probing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer"
          >
            <Activity className={`w-3.5 h-3.5 ${probing ? 'animate-pulse' : ''}`} />
            <span>{probing ? 'Testing...' : 'Test Read/Write'}</span>
          </button>
        </div>
      </div>

      {/* Environment clarity banner */}
      {audit && isLocalPreview && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-black">Local AI Studio Preview Database:</span> You are viewing the local preview store (<code className="font-mono">store_database.json</code>), NOT your live <code className="font-mono">neetmbbsdoctors.site</code> Cloudflare D1 database. Open <strong>Admin → DB Status</strong> on <code className="font-mono">neetmbbsdoctors.site</code> (after deploying) to view and edit live production records.
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 flex items-center gap-2.5 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Probe result */}
      {probeResult && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {isLocalPreview ? 'Local database' : 'Cloudflare D1'} read/write check passed
              {probeResult.latencyMs !== undefined ? ` in ${probeResult.latencyMs}ms` : ''}.
            </span>
          </div>
          {probeResult.checkedAt && (
            <span className="text-[11px] text-emerald-700 font-mono">
              {new Date(probeResult.checkedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      )}
      {probeError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 flex items-center gap-2 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Read/write check failed: {probeError}</span>
        </div>
      )}

      {/* Loading state */}
      {loading && !audit && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500 font-semibold">
          Loading live Cloudflare D1 counts...
        </div>
      )}

      {/* Live audit details */}
      {audit && (
        <>
          {/* Connection strip */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-slate-800">{isLocalPreview ? 'DB (Preview):' : 'D1 (Live):'}</span>
              <span className="font-mono text-slate-600">{audit.databaseName || 'Connected'}</span>
            </div>
            <div className="flex items-center gap-2">
              <HardDrive className={`w-4 h-4 ${audit.hasR2Bucket ? 'text-emerald-600' : 'text-amber-500'}`} />
              <span className="font-bold text-slate-800">R2:</span>
              <span className="font-mono text-slate-600">
                {audit.hasR2Bucket ? audit.r2Bucket || 'Connected' : 'Not bound'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">Mode:</span>
              <span className="text-blue-700 font-bold">Cloudflare Only (no RTDB writes)</span>
            </div>
            {audit.timestamp && (
              <div className="ml-auto text-[11px] text-slate-400 font-mono">
                Checked {new Date(audit.timestamp).toLocaleString()}
              </div>
            )}
          </div>

          {/* Count tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <StatTile
              label="Mock Tests"
              value={mockTests.total ?? 0}
              sublabel={`${mockTests.published ?? 0} published · ${Math.max(0, (mockTests.total ?? 0) - (mockTests.published ?? 0))} draft`}
              icon={<ClipboardList className="w-4 h-4 text-blue-600" />}
              accent="bg-blue-50"
            />
            <StatTile
              label="Total Products"
              value={products.total ?? 0}
              sublabel={`${products.public ?? 0} visible on storefront`}
              icon={<ShoppingBag className="w-4 h-4 text-indigo-600" />}
              accent="bg-indigo-50"
            />
            <StatTile
              label="PDF Materials"
              value={pdfs.total ?? products.pdfs ?? 0}
              sublabel="Stored in D1 + R2"
              icon={<FileText className="w-4 h-4 text-rose-600" />}
              accent="bg-rose-50"
            />
            <StatTile
              label="Physical Books"
              value={books.total ?? products.books ?? 0}
              sublabel="Stored in D1"
              icon={<BookOpen className="w-4 h-4 text-amber-600" />}
              accent="bg-amber-50"
            />
            <StatTile
              label="Test Categories"
              value={testCategories.total ?? 0}
              sublabel="Default + custom"
              icon={<Layers className="w-4 h-4 text-purple-600" />}
              accent="bg-purple-50"
            />
            <StatTile
              label="Parser 2.0 Jobs"
              value={parser2Jobs.total ?? 0}
              sublabel="Saved job history"
              icon={<Cpu className="w-4 h-4 text-cyan-600" />}
              accent="bg-cyan-50"
            />
            <StatTile
              label="Orders"
              value={orders.total ?? 0}
              sublabel={`${reviewsCount} reviews · ${couponsCount} coupons`}
              icon={<ShoppingBag className="w-4 h-4 text-emerald-600" />}
              accent="bg-emerald-50"
            />
            <StatTile
              label="Registered Users"
              value={usersCount}
              sublabel={`${trialAttemptsCount} trial attempts`}
              icon={<Users className="w-4 h-4 text-slate-700" />}
              accent="bg-slate-100"
            />
            <StatTile
              label="Payment Records"
              value={modules.paymentEvents?.total ?? modules.mockPurchases?.total ?? 0}
              sublabel={`${modules.mockPurchases?.total ?? 0} mock unlocks`}
              icon={<Activity className="w-4 h-4 text-teal-600" />}
              accent="bg-teal-50"
            />
          </div>

          {/* Separate PASS / FAIL Health Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-900">Module Health Checks</span>
              <span className="text-[10px] text-slate-500">Isolated probe removes temporary records automatically</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
              {[
                { name: 'D1 Database', ok: Boolean(audit.databaseName && products.total !== -1) },
                { name: 'R2 Storage', ok: Boolean(audit.hasR2Bucket) },
                { name: 'Products', ok: typeof products.total === 'number' && products.total >= 0 },
                { name: 'Mock Tests', ok: typeof mockTests.total === 'number' && mockTests.total >= 0 },
                { name: 'Orders', ok: typeof orders.total === 'number' && orders.total >= 0 },
                { name: 'Users', ok: typeof usersCount === 'number' && usersCount >= 0 },
                { name: 'Payments', ok: typeof (modules.paymentEvents?.total ?? 0) === 'number' && (modules.paymentEvents?.total ?? 0) >= 0 }
              ].map((item) => (
                <div
                  key={item.name}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border font-bold ${
                    item.ok
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span className="truncate">{item.name}</span>
                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${item.ok ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                    {item.ok ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Free Trial status */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center">
                <Gift className="w-4 h-4 text-orange-600" />
              </div>
              <div>
                <div className="font-black text-slate-900">
                  Free Trial Popup: {freeTrial.enabled && freeTrial.available ? 'Active' : 'Inactive'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {freeTrial.selectedTestId ? `Test ID: ${freeTrial.selectedTestId}` : 'No test selected'}
                  {freeTrial.warning ? ` — ${freeTrial.warning}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                <span>/api/health</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/api/db/audit"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                <span>/api/db/audit</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
