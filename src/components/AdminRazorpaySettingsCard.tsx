import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Key,
  Eye,
  EyeOff,
  Send,
  Copy,
  Check,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Terminal,
  RotateCcw,
  Share2,
  ShieldCheck
} from 'lucide-react';

interface AdminRazorpaySettingsCardProps {
  adminEmail: string;
}

interface PaymentSettingsStatus {
  keyId: string;
  mode: 'test' | 'live' | 'unconfigured';
  source: 'admin_panel' | 'env_secret' | 'unconfigured';
  hasKeySecret: boolean;
  keySecretMasked: string;
  pipedreamWebhookUrl: string;
  webhookConfigured: boolean;
  lastVerifiedAt: string | null;
  verifiedOk?: boolean | null;
  verifyError?: string | null;
}

const PIPEDREAM_NODE_SNIPPET = `import crypto from "crypto";

export default defineComponent({
  async run({ steps, $ }) {
    const body = steps.trigger.event?.body || {};
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    const secret = process.env.RAZORPAY_KEY_SECRET || "";

    if (!secret || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return { verified: false, reason: "Missing secret or Razorpay fields", event: body.event || "unknown" };
    }

    const expected = crypto
      .createHmac("sha256", secret)
      .update(\`\${razorpay_order_id}|\${razorpay_payment_id}\`)
      .digest("hex");

    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(String(razorpay_signature), "hex");
    const verified = a.length === b.length && crypto.timingSafeEqual(a, b);

    return {
      verified,
      order_id: razorpay_order_id,
      payment_id: razorpay_payment_id,
      amount_paise: body.amount_paise || body.amount || 0,
      received_at: new Date().toISOString()
    };
  }
});`;

export const AdminRazorpaySettingsCard: React.FC<AdminRazorpaySettingsCardProps> = ({ adminEmail }) => {
  const [status, setStatus] = useState<PaymentSettingsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pinging, setPinging] = useState(false);

  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [pipedreamUrl, setPipedreamUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pingFeedback, setPingFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [testingOrder, setTestingOrder] = useState(false);
  const [orderTestResult, setOrderTestResult] = useState<{ ok: boolean; orderId?: string; mode?: string; error?: string; checkedAt?: string } | null>(null);

  const effectiveAdminEmail = (adminEmail || '').trim().toLowerCase();

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/admin/payment-settings?verify=1', {
        cache: 'no-store',
        headers: {
          'X-User-Email': effectiveAdminEmail
        }
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        const s: PaymentSettingsStatus = {
          keyId: data.keyId || '',
          mode: data.mode || 'unconfigured',
          source: data.source || 'unconfigured',
          hasKeySecret: Boolean(data.hasKeySecret),
          keySecretMasked: data.keySecretMasked || '',
          pipedreamWebhookUrl: data.pipedreamWebhookUrl || '',
          webhookConfigured: Boolean(data.webhookConfigured),
          lastVerifiedAt: data.lastVerifiedAt || null,
          verifiedOk: typeof data.verifiedOk === 'boolean' ? data.verifiedOk : null,
          verifyError: data.verifyError || null
        };
        setStatus(s);
        setKeyId(s.keyId);
        setPipedreamUrl(s.pipedreamWebhookUrl);
        if (s.verifiedOk === false) {
          setFeedback({
            type: 'error',
            message: `Current keys (${s.keyId || 'unset'}) were rejected by Razorpay (${s.verifyError || 'Authentication failed'}). Paste an active matching Key ID and Key Secret below and click "Save & Verify Keys".`
          });
        }
      } else {
        setFeedback({ type: 'error', message: data?.error || 'Could not load payment settings.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to connect to server.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveAdminEmail]);

  useEffect(() => {
    if (effectiveAdminEmail) {
      loadSettings();
    } else {
      setLoading(false);
    }
  }, [effectiveAdminEmail, loadSettings]);

  const handleSave = async () => {
    setFeedback(null);
    const trimmedKeyId = keyId.trim();
    const trimmedSecret = keySecret.trim();
    const trimmedUrl = pipedreamUrl.trim();

    if (trimmedKeyId && !trimmedKeyId.startsWith('rzp_test_') && !trimmedKeyId.startsWith('rzp_live_')) {
      setFeedback({ type: 'error', message: 'Razorpay Key ID must start with rzp_test_ or rzp_live_.' });
      return;
    }
    if (trimmedUrl && !trimmedUrl.startsWith('https://')) {
      setFeedback({ type: 'error', message: 'Pipedream Webhook URL must start with https://.' });
      return;
    }

    setSaving(true);
    try {
      const resp = await fetch('/api/admin/payment-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Email': effectiveAdminEmail
        },
        body: JSON.stringify({
          adminEmail: effectiveAdminEmail,
          keyId: (trimmedSecret || trimmedKeyId !== (status?.keyId || '')) ? trimmedKeyId : undefined,
          keySecret: trimmedSecret || undefined,
          pipedreamWebhookUrl: trimmedUrl
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        setKeySecret('');
        setShowSecret(false);
        const updated: PaymentSettingsStatus = {
          keyId: data.keyId || trimmedKeyId,
          mode: data.mode || 'unconfigured',
          source: data.source || 'admin_panel',
          hasKeySecret: Boolean(data.hasKeySecret),
          keySecretMasked: data.keySecretMasked || '',
          pipedreamWebhookUrl: data.pipedreamWebhookUrl || trimmedUrl,
          webhookConfigured: Boolean(data.webhookConfigured),
          lastVerifiedAt: data.lastVerifiedAt || new Date().toISOString(),
          verifiedOk: true,
          verifyError: null
        };
        setStatus(updated);
        setKeyId(updated.keyId);
        setPipedreamUrl(updated.pipedreamWebhookUrl);
        setFeedback({
          type: 'success',
          message: data.message || 'Razorpay settings verified and saved on the server!'
        });
      } else {
        setFeedback({
          type: 'error',
          message: data?.errorDescription || data?.error || 'Could not save Razorpay settings.'
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Network error while saving settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToEnv = async () => {
    setFeedback(null);
    setResetting(true);
    try {
      const resp = await fetch('/api/admin/payment-settings', {
        method: 'DELETE',
        headers: { 'X-User-Email': effectiveAdminEmail }
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        setKeySecret('');
        setFeedback({ type: 'success', message: 'Cleared Admin Panel override. Using server environment secrets.' });
        await loadSettings();
      } else {
        setFeedback({ type: 'error', message: data?.error || 'Could not reset override.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Network error.' });
    } finally {
      setResetting(false);
    }
  };

  const handleTestPing = async () => {
    setPingFeedback(null);
    const trimmedUrl = pipedreamUrl.trim();
    if (!trimmedUrl || !trimmedUrl.startsWith('https://')) {
      setPingFeedback({ type: 'error', message: 'Enter a valid https:// Pipedream webhook URL first.' });
      return;
    }
    setPinging(true);
    try {
      const resp = await fetch('/api/admin/payment-settings/test-pipedream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Email': effectiveAdminEmail
        },
        body: JSON.stringify({
          adminEmail: effectiveAdminEmail,
          pipedreamWebhookUrl: trimmedUrl
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success) {
        setPingFeedback({ type: 'success', message: `Test ping delivered (HTTP ${data.status || 200}).` });
      } else {
        setPingFeedback({ type: 'error', message: data?.error || 'Ping failed.' });
      }
    } catch (err: any) {
      setPingFeedback({ type: 'error', message: err?.message || 'Network error sending ping.' });
    } finally {
      setPinging(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(PIPEDREAM_NODE_SNIPPET);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      setFeedback({ type: 'error', message: 'Clipboard copy not allowed on this browser.' });
    }
  };

  const handleTestOrder = async () => {
    setTestingOrder(true);
    setOrderTestResult(null);
    try {
      const resp = await fetch('/api/admin/payment-settings/test-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Email': effectiveAdminEmail
        },
        body: JSON.stringify({ adminEmail: effectiveAdminEmail })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.success && data?.orderId) {
        setOrderTestResult({
          ok: true,
          orderId: data.orderId,
          mode: data.mode,
          checkedAt: data.checkedAt || new Date().toISOString()
        });
      } else {
        setOrderTestResult({
          ok: false,
          mode: data?.mode,
          error: data?.error || `Failed (HTTP ${resp.status})`,
          checkedAt: new Date().toISOString()
        });
      }
    } catch (err: any) {
      setOrderTestResult({
        ok: false,
        error: err?.message || 'Could not reach backend server.',
        checkedAt: new Date().toISOString()
      });
    } finally {
      setTestingOrder(false);
    }
  };

  const isReady = Boolean(status?.keyId && status?.hasKeySecret && status?.mode !== 'unconfigured');
  const isRejected = isReady && status?.verifiedOk === false;
  const badgeLabel = !status
    ? 'Checking...'
    : isRejected
      ? 'Auth Failed'
      : isReady
        ? status.mode === 'live'
          ? 'Razorpay Ready'
          : 'Test Mode Ready'
        : 'Needs Keys';
  const badgeClasses = !status
    ? 'bg-slate-100 text-slate-600'
    : isRejected
      ? 'bg-red-100 text-red-700'
      : isReady
        ? status.mode === 'live'
          ? 'bg-emerald-100 text-emerald-800'
          : 'bg-blue-100 text-blue-800'
        : 'bg-amber-100 text-amber-800';

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900 leading-tight">
              Razorpay Online Payment &amp; Pipedream Automation
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Razorpay checkout is fully set up. Simply enter your Key ID and Key Secret to activate real UPI/Card payments
            </p>
          </div>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${badgeClasses}`}>
          {badgeLabel}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Loading server payment status...</span>
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          {/* Razorpay Key ID */}
          <div>
            <label className="font-bold text-slate-800 text-xs mb-1.5 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-blue-600" />
              <span>Razorpay Key ID</span>
            </label>
            <input
              type="text"
              value={keyId}
              onChange={(e) => setKeyId(e.target.value)}
              placeholder="e.g. rzp_live_xxxxxxxxxxxxxx or rzp_test_xxxxxxxxxxxxxx"
              autoComplete="off"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">
              Found in Razorpay Dashboard &gt; Settings &gt; API Keys
            </span>
          </div>

          {/* Razorpay Key Secret */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-slate-700" />
                <span>Razorpay Key Secret</span>
              </label>
              <button
                type="button"
                onClick={() => setShowSecret((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showSecret ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <input
              type={showSecret ? 'text' : 'password'}
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              placeholder={
                status?.hasKeySecret
                  ? `${status.keySecretMasked || '••••••••••••••••'} (saved on server — enter new to replace)`
                  : 'e.g. xxxxxxxxxxxxxxxxxxxxxxxx'
              }
              autoComplete="new-password"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">
              Stored securely on the server for backend order creation &amp; HMAC signature validation (never sent to browsers)
            </span>
          </div>

          {/* Pipedream Webhook Endpoint URL */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-purple-600" />
                <span>Pipedream Webhook Endpoint URL</span>
              </label>
              <button
                type="button"
                onClick={handleTestPing}
                disabled={pinging}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {pinging ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                <span>Send Test Ping</span>
              </button>
            </div>
            <input
              type="url"
              value={pipedreamUrl}
              onChange={(e) => setPipedreamUrl(e.target.value)}
              placeholder="https://your-endpoint.m.pipedream.net"
              autoComplete="off"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">
              Your custom Pipedream HTTP trigger endpoint to receive live payments and order notifications
            </span>
            {pingFeedback && (
              <div
                className={`mt-2 px-3 py-2 rounded-xl text-[11px] font-medium flex items-center gap-1.5 ${
                  pingFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {pingFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{pingFeedback.message}</span>
              </div>
            )}
          </div>

          {/* Save & Source Info */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{saving ? 'Verifying & Saving...' : 'Save & Verify Keys'}</span>
            </button>
            {status?.source === 'admin_panel' && (
              <button
                type="button"
                onClick={handleResetToEnv}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>Use Server Env Default</span>
              </button>
            )}
            <span className="text-[10px] text-slate-400 ml-auto">
              Active source:{' '}
              <strong className="text-slate-600">
                {status?.source === 'admin_panel'
                  ? 'Admin Panel (Server DB)'
                  : status?.source === 'env_secret'
                    ? 'Server Secrets'
                    : 'Not configured'}
              </strong>
              {status?.lastVerifiedAt && (
                <> · Verified {new Date(status.lastVerifiedAt).toLocaleDateString()}</>
              )}
            </span>
          </div>

          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-[11px] font-medium flex items-start gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Payment Health Check */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-black text-slate-900">Payment Gateway Health Check</div>
              <button
                type="button"
                onClick={handleTestOrder}
                disabled={testingOrder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
              >
                {testingOrder ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
                <span>{testingOrder ? 'Testing...' : 'Test Order Creation (₹1 unpaid)'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-2">
                <div className="text-[10px] text-slate-400 font-semibold">Razorpay Keys</div>
                <div className={`font-black ${isReady ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isReady ? `${status?.mode?.toUpperCase()} READY` : 'NOT SET'}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-2">
                <div className="text-[10px] text-slate-400 font-semibold">Server Status</div>
                <div className="font-black text-emerald-700">CONNECTED</div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-2">
                <div className="text-[10px] text-slate-400 font-semibold">Webhook Secret</div>
                <div className={`font-black ${status?.webhookConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {status?.webhookConfigured ? 'CONFIGURED' : 'NOT SET'}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-2">
                <div className="text-[10px] text-slate-400 font-semibold">Last Order Test</div>
                <div className={`font-black ${orderTestResult ? (orderTestResult.ok ? 'text-emerald-700' : 'text-rose-700') : 'text-slate-500'}`}>
                  {orderTestResult ? (orderTestResult.ok ? 'PASS' : 'FAIL') : 'NOT RUN'}
                </div>
              </div>
            </div>
            {orderTestResult && (
              <div
                className={`px-3 py-2 rounded-xl text-[11px] font-medium flex items-start gap-2 ${
                  orderTestResult.ok
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {orderTestResult.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span className="break-words">
                  {orderTestResult.ok
                    ? `Order creation succeeded in ${String(orderTestResult.mode || '').toUpperCase()} mode! Order ID: ${orderTestResult.orderId} (unpaid, ₹0 charged).`
                    : `Order creation failed: ${orderTestResult.error}`}
                </span>
              </div>
            )}
          </div>

          {/* Dark Pipedream Node.js Code Snippet Card */}
          <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Terminal className="w-4 h-4 text-emerald-400 shrink-0" />
                <h5 className="text-xs font-extrabold text-white leading-tight">
                  Ready-to-Use Pipedream Node.js Code Snippet
                </h5>
              </div>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied!' : 'Copy Pipedream Code'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Copy and paste this code step directly into your Pipedream workflow. It verifies Razorpay&apos;s HMAC signature using your secret key and extracts verified payment and order data.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
