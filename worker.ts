// Cloudflare Worker entrypoint with Static Assets, Authoritative D1 Database Bindings,
// R2 Asset Streaming, Firebase RTDB / R2 Hydration Parity, and Strict /api/* JSON Routing.

export interface D1Database {
  exec(query: string): Promise<any>;
  prepare(query: string): any;
  batch?(statements: any[]): Promise<any[]>;
}

export interface Fetcher {
  fetch(request: Request | string, init?: any): Promise<Response>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<any>): void;
  passThroughOnException(): void;
}

export interface R2ObjectBody {
  body: ReadableStream | null;
  httpEtag?: string;
  size?: number;
  httpMetadata?: { contentType?: string; cacheControl?: string };
  writeHttpMetadata?(headers: Headers): void;
  text(): Promise<string>;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: any, options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }): Promise<any>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  DB?: D1Database;
  R2_BUCKET?: R2Bucket;
  ASSETS?: Fetcher;
  DEFAULT_R2_PUBLIC_DOMAIN?: string;
  GEMINI_API_KEY?: string;
  MISTRAL_API_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  PIPEDREAM_WEBHOOK_URL?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  ALLOW_SANDBOX_PAYMENTS?: string;
  VITE_GEMINI_API_KEY?: string;
  PARSER_BACKEND_URL?: string;
  ADMIN_EMAIL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_CHAT_ID_2?: string;
}

const R2_FALLBACK_BASE = 'https://pub-fe249f0325e741c9bb12b22f8850f331.r2.dev';
const FIREBASE_RTDB_BASE = 'https://ncertify-neet-master-tests-default-rtdb.firebaseio.com';
const DEFAULT_ADMIN_EMAILS = ['fdar77551@gmail.com', 'shahzaibhusain6@gmail.com'];
const ADMIN_EMAILS = new Set<string>(DEFAULT_ADMIN_EMAILS);

function parseAdminEmails(raw?: string): Set<string> {
  const result = new Set<string>(DEFAULT_ADMIN_EMAILS);
  if (raw && typeof raw === 'string') {
    for (const part of raw.split(',')) {
      const normalized = part.trim().toLowerCase();
      if (normalized && normalized.includes('@')) result.add(normalized);
    }
  }
  return result;
}

function syncAdminEmailsFromEnv(env: Env): Set<string> {
  const allowed = parseAdminEmails(env.ADMIN_EMAIL);
  ADMIN_EMAILS.clear();
  for (const e of allowed) ADMIN_EMAILS.add(e);
  return allowed;
}

function getTelegramChatIds(env: Env): string[] {
  const ids = [env.TELEGRAM_CHAT_ID, env.TELEGRAM_CHAT_ID_2]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  return Array.from(new Set(ids));
}

function escapeTelegramHtml(text: any): string {
  if (text === undefined || text === null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function resolveTelegramBotToken(env: Env, db: D1Database, overrideToken?: string): Promise<string> {
  const override = String(overrideToken || '').trim();
  if (override.length > 10) return override;
  const envToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  if (envToken.length > 10) return envToken;
  try {
    const stored = await getStoreConfigJson(db, 'telegram_config');
    const savedToken = String(stored?.botToken || '').trim();
    if (savedToken.length > 10) return savedToken;
  } catch {
    // ignore config read failure
  }
  return '';
}

async function sendTelegramMessageWithFallback(
  token: string,
  chatId: string,
  htmlText: string,
  plainText: string
): Promise<{ chatId: string; ok: boolean; fallback?: boolean; error?: string }> {
  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: htmlText, parse_mode: 'HTML' })
    });
    const data: any = await resp.json().catch(() => ({}));
    if (data?.ok) return { chatId, ok: true };
  } catch {
    // fall through to plain text fallback
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: plainText })
    });
    const data: any = await resp.json().catch(() => ({}));
    if (data?.ok) return { chatId, ok: true, fallback: true };
    return { chatId, ok: false, error: data?.description || `HTTP ${resp.status}` };
  } catch (err: any) {
    return { chatId, ok: false, error: err?.message || 'Network error' };
  }
}

const workerSentTelegramOrderIds = new Set<string>();

async function sendWorkerTelegramOrderNotification(
  env: Env,
  db: D1Database,
  order: any,
  customBotToken?: string
) {
  const token = await resolveTelegramBotToken(env, db, customBotToken);
  if (!token) {
    return {
      success: false,
      message: 'TELEGRAM_BOT_TOKEN secret is not configured in Cloudflare Worker.'
    };
  }
  const chatIds = getTelegramChatIds(env);
  if (chatIds.length === 0) {
    return {
      success: false,
      message: 'No TELEGRAM_CHAT_ID configured in Cloudflare Worker vars.'
    };
  }

  const orderId = String(order?.id || order?.orderId || order?.invoiceNumber || `ORD-${Date.now()}`).replace(/^#/, '');
  if (!String(orderId).startsWith('TEST-') && workerSentTelegramOrderIds.has(orderId)) {
    return { success: true, duplicate: true, orderId };
  }

  const rawCustomerName = order?.userName || order?.customer?.name || order?.shippingAddress?.fullName || 'Valued Customer';
  const rawCustomerPhone = order?.shippingAddress?.phoneNumber || order?.customer?.contact || 'N/A';
  let rawCustomerAddress = 'Digital Access / Instant PDF';
  if (order?.shippingAddress) {
    const a = order.shippingAddress;
    const parts = [
      a.addressLine1,
      a.addressLine2,
      a.district,
      a.state ? `${a.state} - ${a.pincode || ''}` : a.pincode
    ].filter(Boolean);
    rawCustomerAddress = parts.join(', ') || 'Physical Delivery';
  }

  const items = Array.isArray(order?.items) ? order.items : [];
  const rawProductNames = items.length > 0
    ? items.map((i: any) => `${i.title || i.name} (x${i.quantity || 1})`).join(', ')
    : (order?.productName || 'NEET Study Material');
  const totalQuantity = items.length > 0
    ? items.reduce((sum: number, i: any) => sum + (Number(i.quantity) || 1), 0)
    : (Number(order?.quantity) || 1);
  const totalPrice = order?.totalAmount || order?.price || order?.amount || 0;
  const isCod = String(order?.paymentStatus || '').toLowerCase().includes('cod')
    || String(order?.paymentStatus || '').toLowerCase().includes('cash');

  const paymentStatusHtml = isCod
    ? `💵 <b>Cash on Delivery (COD)</b> (₹${totalPrice} to collect)`
    : `✅ <b>PAID Online</b> (${escapeTelegramHtml(order?.paymentId || 'Verified Online')})`;
  const paymentStatusPlain = isCod
    ? `Cash on Delivery (COD) - Collect ₹${totalPrice}`
    : `PAID Online (${order?.paymentId || 'Verified Online'})`;

  const htmlMessageText =
`🛒 <b>NEW ORDER</b>
👤 <b>Name:</b> ${escapeTelegramHtml(rawCustomerName)}
📞 <b>Phone:</b> ${escapeTelegramHtml(rawCustomerPhone)}
📍 <b>Address:</b> ${escapeTelegramHtml(rawCustomerAddress)}
📦 <b>Product:</b> ${escapeTelegramHtml(rawProductNames)}
🔢 <b>Quantity:</b> ${totalQuantity}
💰 <b>Price:</b> ₹${totalPrice}
💳 <b>Payment:</b> ${paymentStatusHtml}
🆔 <b>Order ID:</b> #${escapeTelegramHtml(orderId)}`;

  const plainTextMessage =
`🛒 NEW ORDER
👤 Name: ${rawCustomerName}
📞 Phone: ${rawCustomerPhone}
📍 Address: ${rawCustomerAddress}
📦 Product: ${rawProductNames}
🔢 Quantity: ${totalQuantity}
💰 Price: ₹${totalPrice}
💳 Payment: ${paymentStatusPlain}
🆔 Order ID: #${orderId}`;

  const results = [];
  let anySuccess = false;
  for (const chatId of chatIds) {
    const r = await sendTelegramMessageWithFallback(token, chatId, htmlMessageText, plainTextMessage);
    if (r.ok) anySuccess = true;
    results.push(r);
  }
  if (anySuccess && !String(orderId).startsWith('TEST-')) {
    workerSentTelegramOrderIds.add(orderId);
  }
  return { success: anySuccess, results, orderId };
}

async function sendWorkerTelegramAdminAlert(env: Env, db: D1Database, eventData: any) {
  const token = await resolveTelegramBotToken(env, db);
  if (!token) {
    return { success: false, message: 'TELEGRAM_BOT_TOKEN secret is not configured in Cloudflare Worker.' };
  }
  const chatIds = getTelegramChatIds(env);
  if (chatIds.length === 0) {
    return { success: false, message: 'No TELEGRAM_CHAT_ID configured in Cloudflare Worker vars.' };
  }

  let icon = '📢';
  let header = 'ADMIN ALERT';
  if (eventData?.eventType === 'mock_test_purchase') {
    icon = '📝';
    header = 'MOCK TEST ENROLLED';
  } else if (eventData?.eventType === 'mock_test_completed') {
    icon = '🎯';
    header = 'MOCK TEST SUBMITTED & EVALUATED';
  } else if (eventData?.eventType === 'pdf_purchase') {
    icon = '📑';
    header = 'DIGITAL PDF UNLOCKED';
  }

  let extraLines = '';
  let extraPlain = '';
  if (eventData?.details && typeof eventData.details === 'object') {
    for (const [k, v] of Object.entries(eventData.details)) {
      if (v !== undefined && v !== null && v !== '') {
        extraLines += `\n🔹 <b>${escapeTelegramHtml(k)}:</b> ${escapeTelegramHtml(String(v))}`;
        extraPlain += `\n- ${k}: ${String(v)}`;
      }
    }
  }

  const timeStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const htmlMsg = `${icon} <b>${header}</b>
👤 <b>Student:</b> ${escapeTelegramHtml(eventData?.studentName || 'Verified Aspirant')}
📧 <b>Email:</b> ${escapeTelegramHtml(eventData?.studentEmail || 'N/A')}
📚 <b>Subject / Item:</b> ${escapeTelegramHtml(eventData?.title || 'NEET Study Item')}${extraLines}
⏰ <b>Time:</b> ${escapeTelegramHtml(timeStr)}`;

  const plainMsg = `${icon} ${header}\nStudent: ${eventData?.studentName || 'Verified Aspirant'}\nEmail: ${eventData?.studentEmail || 'N/A'}\nItem: ${eventData?.title || ''}${extraPlain}\nTime: ${timeStr}`;

  const results = [];
  let anySuccess = false;
  for (const chatId of chatIds) {
    const r = await sendTelegramMessageWithFallback(token, chatId, htmlMsg, plainMsg);
    if (r.ok) anySuccess = true;
    results.push(r);
  }
  return { success: anySuccess, results };
}

const DEFAULT_TEST_CATEGORIES = [
  {
    id: 'chapter_wise',
    slug: 'chapter_wise',
    name: 'Chapter Wise Tests',
    description: 'Deep-dive topic by topic across NCERT Physics, Chemistry & Biology chapters',
    bannerImageUrl: '/src/assets/images/category_chapter_wise_1794238280926.jpg',
    themePreset: 'blue',
    displayOrder: 1,
    isVisible: true,
    isDefault: true,
    badgeText: '90+ Chapters',
    accentTags: ['Physics', 'Chemistry', 'Biology'],
    ctaText: 'Explore Chapters',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'full_subject',
    slug: 'full_subject',
    name: 'Full Subject Tests',
    description: 'Complete 100% syllabus evaluation for individual subjects (180 Marks)',
    bannerImageUrl: '/src/assets/images/category_full_subject_1794238281273.jpg',
    themePreset: 'purple',
    displayOrder: 2,
    isVisible: true,
    isDefault: true,
    badgeText: '180 Marks / Paper',
    accentTags: ['45 Qs Standard', 'All 3 Subjects', 'Subject Mastery'],
    ctaText: 'Explore Subject Series',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'full_syllabus',
    slug: 'full_syllabus',
    name: 'Full Syllabus Tests',
    description: 'Comprehensive 720-marks NTA NEET simulation with live All India Rank',
    bannerImageUrl: '/src/assets/images/category_full_syllabus_1794238281967.jpg',
    themePreset: 'amber',
    displayOrder: 3,
    isVisible: true,
    isDefault: true,
    badgeText: '720M Full PCB',
    accentTags: ['720 Marks NEET', '180/200 Qs NTA', 'AIR Ranking'],
    ctaText: 'Explore Grand Mocks',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
];

const REMOVED_LEGACY_CATS = new Set(['cbt_mock', 'pyq', 'custom_practice']);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-User-Email'
};

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
  'Surrogate-Control': 'no-store'
};

function jsonResponse(data: any, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...NO_CACHE_HEADERS,
      ...CORS_HEADERS,
      ...(extraHeaders || {})
    }
  });
}

async function proxyToParserBackend(request: Request, url: URL, env: Env): Promise<Response | null> {
  const rawBase = (env.PARSER_BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!rawBase) return null;

  let targetUrl: URL;
  try {
    targetUrl = new URL(`${url.pathname}${url.search}`, `${rawBase}/`);
  } catch {
    return jsonResponse(
      {
        success: false,
        error: 'Invalid PARSER_BACKEND_URL configured in Cloudflare Worker Variables. Must be a full https:// URL (no trailing slash).'
      },
      502
    );
  }

  if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') {
    return jsonResponse(
      {
        success: false,
        error: 'PARSER_BACKEND_URL must use https:// (or http:// for local tunnels).'
      },
      502
    );
  }

  // Prevent infinite proxy loop if PARSER_BACKEND_URL points back to this Worker
  if (targetUrl.hostname.toLowerCase() === url.hostname.toLowerCase()) {
    return jsonResponse(
      {
        success: false,
        error: 'PARSER_BACKEND_URL cannot point to this Cloudflare Worker domain itself. Point it to your Node.js server (e.g., Google Cloud Run, Render, or Railway).'
      },
      502
    );
  }

  const forwardHeaders = new Headers();
  const skipHeaders = new Set([
    'host',
    'connection',
    'keep-alive',
    'transfer-encoding',
    'cf-connecting-ip',
    'cf-ipcountry',
    'cf-ray',
    'cf-visitor',
    'x-forwarded-host',
    'x-forwarded-proto'
  ]);
  request.headers.forEach((value, key) => {
    if (!skipHeaders.has(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  });

  try {
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: forwardHeaders,
      body: hasBody ? request.body : undefined,
      redirect: 'manual'
    });

    const respHeaders = new Headers(upstreamRes.headers);
    Object.entries(CORS_HEADERS).forEach(([k, v]) => respHeaders.set(k, v));

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: respHeaders
    });
  } catch (err: any) {
    return jsonResponse(
      {
        success: false,
        error: `Failed to reach Node.js parser backend (${targetUrl.origin}): ${err?.message || 'Network error'}. Verify PARSER_BACKEND_URL is online and reachable.`
      },
      502
    );
  }
}

function isAdminAuthorized(request: Request, body?: any): { ok: boolean; email?: string } {
  const email = String(request.headers.get('x-user-email') || body?.adminEmail || '')
    .toLowerCase()
    .trim();
  if (email && !ADMIN_EMAILS.has(email)) {
    return { ok: false, email };
  }
  return { ok: true, email };
}

async function fetchJsonSafe(url: string): Promise<any> {
  try {
    const resp = await fetch(url, { headers: { 'User-Agent': 'Cloudflare-Worker-Sync' } });
    if (!resp.ok) return null;
    const text = await resp.text();
    if (!text || text.trim() === 'null') return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function fetchR2Json(key: string): Promise<any> {
  return fetchJsonSafe(`${R2_FALLBACK_BASE}/${key.replace(/^\/+/, '')}`);
}

async function putRtdbJson(_path: string, _data: any): Promise<boolean> {
  // Cloudflare D1 & R2 are the sole source of truth for app data.
  // Legacy Firebase RTDB writes are disabled to avoid free-tier quota exhaustion and stale resurrection.
  return false;
}

async function deleteRtdbJson(_path: string): Promise<boolean> {
  // Legacy Firebase RTDB writes disabled; Cloudflare D1 is authoritative.
  // Use deleteProductFromFirebaseRtdb() strictly during explicit product deletion cleanup.
  return false;
}

/**
 * Removes a deleted product from legacy Firebase RTDB whether it was stored
 * under products/<productId> or inside a legacy numeric array (products/0, products/1, ...).
 */
async function deleteProductFromFirebaseRtdb(productId: string): Promise<boolean> {
  const cleanId = String(productId || '').trim();
  if (!cleanId) return false;
  let removed = false;
  try {
    const directRes = await fetch(`${FIREBASE_RTDB_BASE}/products/${encodeURIComponent(cleanId)}.json`, {
      method: 'DELETE',
      headers: { 'User-Agent': 'Cloudflare-Worker-Sync' }
    });
    if (directRes.ok) removed = true;
  } catch {}
  try {
    const snapshot = await fetchJsonSafe(`${FIREBASE_RTDB_BASE}/products.json`);
    if (snapshot && typeof snapshot === 'object') {
      const entries = Array.isArray(snapshot)
        ? snapshot.map((v, i) => [String(i), v] as const)
        : Object.entries(snapshot);
      const matchingKeys = entries
        .filter(([key, val]: readonly [string, any]) => key === cleanId || (val && String(val.id || '').trim() === cleanId))
        .map(([key]) => key);
      await Promise.allSettled(
        matchingKeys.map(key =>
          fetch(`${FIREBASE_RTDB_BASE}/products/${encodeURIComponent(key)}.json`, {
            method: 'DELETE',
            headers: { 'User-Agent': 'Cloudflare-Worker-Sync' }
          })
        )
      );
      if (matchingKeys.length > 0) removed = true;
    }
  } catch {}
  return removed;
}

function isProductPubliclyVisible(p: any): boolean {
  if (!p || !p.id) return false;
  if (p.isDeleted === true) return false;
  if (p.isHidden === true) return false;
  if (p.isActive === false) return false;
  if (p.isPublished === false) return false;
  const status = String(p.status || '').toLowerCase().trim();
  if (status === 'draft' || status === 'inactive' || status === 'deleted' || status === 'archived') return false;
  const visibility = String(p.visibility || '').toLowerCase().trim();
  if (visibility === 'draft' || visibility === 'private' || visibility === 'unlisted' || visibility === 'hidden') return false;
  return true;
}

function safeParseJsonArray(val: any): any[] {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseD1ProductRow(r: any): any {
  if (!r || typeof r !== 'object') return null;
  let dataObj: any = {};
  if (typeof r.data === 'string' && r.data.trim()) {
    try {
      const parsed = JSON.parse(r.data);
      if (parsed && typeof parsed === 'object') dataObj = parsed;
    } catch {}
  }

  const id = String(dataObj.id || r.id || '').trim();
  if (!id) return null;

  const merged: any = {
    ...dataObj,
    id,
    title: dataObj.title ?? r.title ?? '',
    author: dataObj.author ?? r.author ?? 'Verified Specialists',
    type: dataObj.type ?? r.type ?? 'book',
    category: dataObj.category ?? r.category ?? 'General',
    price: Number(dataObj.price ?? r.price ?? 0),
    originalPrice: Number(dataObj.originalPrice ?? r.originalPrice ?? dataObj.price ?? r.price ?? 0),
    rating: Number(dataObj.rating ?? r.rating ?? 4.8),
    reviewsCount: Number(dataObj.reviewsCount ?? r.reviewsCount ?? 0),
    coverImage: dataObj.coverImage ?? r.coverImage ?? '',
    sampleImages: Array.isArray(dataObj.sampleImages) ? dataObj.sampleImages : safeParseJsonArray(r.sampleImages),
    pdfUrl: dataObj.pdfUrl ?? r.pdfUrl ?? undefined,
    description: dataObj.description ?? r.description ?? '',
    features: Array.isArray(dataObj.features) ? dataObj.features : safeParseJsonArray(r.features),
    tags: Array.isArray(dataObj.tags) ? dataObj.tags : safeParseJsonArray(r.tags),
    pages: dataObj.pages !== undefined ? Number(dataObj.pages) : (r.pages !== undefined && r.pages !== null ? Number(r.pages) : undefined),
    edition: dataObj.edition ?? r.edition ?? undefined,
    isbn: dataObj.isbn ?? r.isbn ?? undefined,
    inStock: dataObj.inStock !== undefined ? Boolean(dataObj.inStock) : (r.inStock !== undefined && r.inStock !== null ? r.inStock !== 0 : true),
    isBestSeller: dataObj.isBestSeller !== undefined ? Boolean(dataObj.isBestSeller) : Boolean(r.isBestSeller),
    createdAt: dataObj.createdAt ?? r.createdAt ?? r.updated_at ?? new Date().toISOString(),
    updatedAt: dataObj.updatedAt ?? r.updated_at ?? r.createdAt ?? undefined
  };
  return merged;
}

function parseD1GenericRow(r: any): any {
  if (!r || typeof r !== 'object') return null;
  if (typeof r.data === 'string' && r.data.trim()) {
    try {
      const parsed = JSON.parse(r.data);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {}
  }
  const clone: any = { ...r };
  delete clone.data;
  for (const key of ['items', 'shippingAddress', 'sampleImages', 'features', 'tags']) {
    if (typeof clone[key] === 'string' && (clone[key].startsWith('[') || clone[key].startsWith('{'))) {
      try { clone[key] = JSON.parse(clone[key]); } catch {}
    }
  }
  if (clone.active !== undefined && typeof clone.active === 'number') {
    clone.active = clone.active !== 0;
  }
  return clone;
}

async function getStoreConfigJson(db: D1Database, key: string): Promise<any> {
  try {
    const row: any = await db.prepare(`SELECT value FROM store_config WHERE key = ?1`).bind(key).first();
    if (row?.value) return JSON.parse(row.value);
  } catch {}
  return null;
}

async function setStoreConfigJson(db: D1Database, key: string, value: any): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES (?1, ?2, ?3)`)
    .bind(key, JSON.stringify(value), now)
    .run();
}

async function getDeletedProductIdsFromD1(db: D1Database): Promise<Set<string>> {
  const raw = await getStoreConfigJson(db, 'deleted_product_ids');
  if (Array.isArray(raw)) {
    return new Set(raw.map((id: any) => String(id || '').trim()).filter(Boolean));
  }
  return new Set<string>();
}

async function saveDeletedProductIdsToD1(db: D1Database, ids: Set<string>): Promise<void> {
  await setStoreConfigJson(db, 'deleted_product_ids', Array.from(ids));
}

async function getDeletedTestIdsFromD1(db: D1Database): Promise<Set<string>> {
  const raw = await getStoreConfigJson(db, 'deleted_test_ids');
  if (Array.isArray(raw)) {
    return new Set(raw.map((id: any) => String(id || '').trim()).filter(Boolean));
  }
  return new Set<string>();
}

async function saveDeletedTestIdsToD1(db: D1Database, ids: Set<string>): Promise<void> {
  await setStoreConfigJson(db, 'deleted_test_ids', Array.from(ids));
}

function extractR2KeyFromUrl(inputUrl?: string): string | null {
  if (!inputUrl || typeof inputUrl !== 'string') return null;
  const trimmed = inputUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  let key = '';
  if (trimmed.startsWith('/api/r2/file/')) {
    key = trimmed.slice('/api/r2/file/'.length);
  } else if (trimmed.startsWith('api/r2/file/')) {
    key = trimmed.slice('api/r2/file/'.length);
  } else if (trimmed.startsWith('/api/pdf/download/')) {
    key = trimmed.slice('/api/pdf/download/'.length);
  } else if (trimmed.startsWith('/storage/')) {
    key = trimmed.slice('/storage/'.length);
  } else if (trimmed.includes('.r2.dev/')) {
    key = trimmed.split('.r2.dev/')[1] || '';
  } else if (trimmed.includes('.r2.cloudflarestorage.com/')) {
    const afterHost = trimmed.split('.r2.cloudflarestorage.com/')[1] || '';
    const parts = afterHost.split('/');
    key = (parts.length > 1 && (parts[0] === 'ncertify' || parts[0] === 'bucket'))
      ? parts.slice(1).join('/')
      : afterHost;
  } else if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    // External non-R2 URL (e.g. Unsplash, GitHub) — never delete from R2
    return null;
  } else {
    key = trimmed;
  }

  key = key.split('?')[0].split('#')[0].replace(/^\/+/, '');
  try { key = decodeURIComponent(key); } catch {}
  return key || null;
}

function collectProductR2Keys(product: any): string[] {
  if (!product || typeof product !== 'object') return [];
  const urls: string[] = [];
  if (typeof product.coverImage === 'string') urls.push(product.coverImage);
  if (typeof product.pdfUrl === 'string') urls.push(product.pdfUrl);
  if (Array.isArray(product.sampleImages)) {
    for (const img of product.sampleImages) {
      if (typeof img === 'string') urls.push(img);
    }
  }
  const keys = new Set<string>();
  for (const u of urls) {
    const k = extractR2KeyFromUrl(u);
    if (k) keys.add(k);
  }
  return Array.from(keys);
}

async function getReferencedR2KeysAcrossD1(
  db: D1Database,
  remainingProducts: any[]
): Promise<Set<string>> {
  const referenced = new Set<string>();

  for (const p of remainingProducts) {
    for (const k of collectProductR2Keys(p)) referenced.add(k);
  }

  // Also protect R2 files still referenced by banners, orders, test categories, and store config
  try {
    const bannersRes = await db.prepare(`SELECT * FROM banners`).all();
    for (const r of bannersRes.results || []) {
      const b = parseD1GenericRow(r);
      const k = extractR2KeyFromUrl(b?.imageUrl);
      if (k) referenced.add(k);
    }
  } catch {}

  try {
    const ordersRes = await db.prepare(`SELECT * FROM orders`).all();
    for (const r of ordersRes.results || []) {
      const o = parseD1GenericRow(r);
      if (Array.isArray(o?.items)) {
        for (const item of o.items) {
          const ck = extractR2KeyFromUrl(item?.coverImage);
          const pk = extractR2KeyFromUrl(item?.pdfUrl);
          if (ck) referenced.add(ck);
          if (pk) referenced.add(pk);
        }
      }
    }
  } catch {}

  try {
    const catsRes = await db.prepare(`SELECT bannerImageUrl FROM test_categories`).all();
    for (const r of catsRes.results || []) {
      const k = extractR2KeyFromUrl(r?.bannerImageUrl);
      if (k) referenced.add(k);
    }
  } catch {}

  try {
    const cfg = await getStoreConfigJson(db, 'store_settings');
    if (cfg && typeof cfg === 'object') {
      for (const val of Object.values(cfg)) {
        if (typeof val === 'string') {
          const k = extractR2KeyFromUrl(val);
          if (k) referenced.add(k);
        }
      }
    }
  } catch {}

  return referenced;
}

async function deleteUnreferencedR2Keys(
  env: Env,
  db: D1Database,
  candidateKeys: string[],
  remainingProducts: any[]
): Promise<{ deletedR2Keys: string[]; skippedSharedR2Keys: string[]; r2CleanupError?: string }> {
  const uniqueCandidates = Array.from(new Set(candidateKeys.filter(Boolean)));
  if (uniqueCandidates.length === 0) {
    return { deletedR2Keys: [], skippedSharedR2Keys: [] };
  }

  const referenced = await getReferencedR2KeysAcrossD1(db, remainingProducts);
  const toDelete: string[] = [];
  const skippedSharedR2Keys: string[] = [];

  for (const key of uniqueCandidates) {
    if (referenced.has(key)) {
      skippedSharedR2Keys.push(key);
    } else {
      toDelete.push(key);
    }
  }

  if (toDelete.length === 0) {
    return { deletedR2Keys: [], skippedSharedR2Keys };
  }

  if (!env.R2_BUCKET) {
    return {
      deletedR2Keys: [],
      skippedSharedR2Keys,
      r2CleanupError: 'R2_BUCKET binding is not configured in Cloudflare Worker environment'
    };
  }

  const deletedR2Keys: string[] = [];
  const errors: string[] = [];
  for (const key of toDelete) {
    try {
      await env.R2_BUCKET.delete(key);
      deletedR2Keys.push(key);
    } catch (err: any) {
      errors.push(`${key}: ${err?.message || 'delete failed'}`);
    }
  }

  return {
    deletedR2Keys,
    skippedSharedR2Keys,
    ...(errors.length > 0 ? { r2CleanupError: errors.join('; ') } : {})
  };
}

async function purgeWorkerProductCache(requestUrl: URL): Promise<void> {
  try {
    const cache = (caches as any)?.default;
    if (!cache) return;
    const origin = requestUrl.origin;
    const urls = [
      `${origin}/api/db/products`,
      `${origin}/api/db/products?scope=public`,
      `${origin}/api/d1/products`,
      `${origin}/api/d1/products?scope=public`,
      `${origin}/api/db/mock-tests`,
      `${origin}/api/d1/tests`,
      `${origin}/api/free-trial`,
      `${origin}/sitemap.xml`,
      `${origin}/robots.txt`,
      `${origin}/api/db/audit`,
      `${origin}/`,
      `${origin}/mock-tests`,
      `${origin}/books`,
      `${origin}/pdfs`,
      `${origin}/categories`,
      `${origin}/neet-pass`,
      `${origin}/course`
    ];
    await Promise.allSettled(urls.map(u => cache.delete(new Request(u))));
  } catch {}
}

async function upsertProductInD1(db: D1Database, product: any, now: string): Promise<void> {
  let cols = await getTableCols(db, 'products');
  if (!cols.has('data') || !cols.has('updated_at')) {
    if (!cols.has('data')) {
      await db.prepare(`ALTER TABLE products ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (!cols.has('updated_at')) {
      await db.prepare(`ALTER TABLE products ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }
    cols = await getTableCols(db, 'products');
  }
  const fullJson = JSON.stringify({ ...product, updatedAt: product.updatedAt || now });
  const safeCover = typeof product.coverImage === 'string' && !product.coverImage.startsWith('data:') ? product.coverImage : '';
  const safePdf = typeof product.pdfUrl === 'string' && !product.pdfUrl.startsWith('data:') ? product.pdfUrl : '';

  if (cols.has('author') && cols.has('type') && cols.has('category')) {
    if (cols.has('data') && cols.has('updated_at')) {
      await db
        .prepare(
          `INSERT INTO products (id, title, author, type, category, price, originalPrice, rating, reviewsCount, coverImage, sampleImages, pdfUrl, description, features, tags, pages, edition, isbn, inStock, isBestSeller, createdAt, data, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)
           ON CONFLICT(id) DO UPDATE SET
             title=?2, author=?3, type=?4, category=?5, price=?6, originalPrice=?7, rating=?8, reviewsCount=?9,
             coverImage=?10, sampleImages=?11, pdfUrl=?12, description=?13, features=?14, tags=?15,
             pages=?16, edition=?17, isbn=?18, inStock=?19, isBestSeller=?20, createdAt=?21, data=?22, updated_at=?23`
        )
        .bind(
          product.id,
          product.title || '',
          product.author || 'Verified Specialists',
          product.type || 'book',
          product.category || 'General',
          Number(product.price || 0),
          Number(product.originalPrice || product.price || 0),
          Number(product.rating || 4.8),
          Number(product.reviewsCount || 0),
          safeCover,
          JSON.stringify(product.sampleImages || []),
          safePdf,
          product.description || '',
          JSON.stringify(product.features || []),
          JSON.stringify(product.tags || []),
          Number(product.pages || 0),
          product.edition || '',
          product.isbn || '',
          product.inStock !== false ? 1 : 0,
          product.isBestSeller ? 1 : 0,
          product.createdAt || now,
          fullJson,
          now
        )
        .run();
      return;
    }

    await db
      .prepare(
        `INSERT INTO products (id, title, author, type, category, price, originalPrice, rating, reviewsCount, coverImage, sampleImages, pdfUrl, description, features, tags, pages, edition, isbn, inStock, isBestSeller, createdAt)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)
         ON CONFLICT(id) DO UPDATE SET
           title=?2, author=?3, type=?4, category=?5, price=?6, originalPrice=?7, rating=?8, reviewsCount=?9,
           coverImage=?10, sampleImages=?11, pdfUrl=?12, description=?13, features=?14, tags=?15,
           pages=?16, edition=?17, isbn=?18, inStock=?19, isBestSeller=?20, createdAt=?21`
      )
      .bind(
        product.id,
        product.title || '',
        product.author || 'Verified Specialists',
        product.type || 'book',
        product.category || 'General',
        Number(product.price || 0),
        Number(product.originalPrice || product.price || 0),
        Number(product.rating || 4.8),
        Number(product.reviewsCount || 0),
        safeCover,
        JSON.stringify(product.sampleImages || []),
        safePdf,
        product.description || '',
        JSON.stringify(product.features || []),
        JSON.stringify(product.tags || []),
        Number(product.pages || 0),
        product.edition || '',
        product.isbn || '',
        product.inStock !== false ? 1 : 0,
        product.isBestSeller ? 1 : 0,
        product.createdAt || now
      )
      .run();
    return;
  }

  await db
    .prepare(
      `INSERT INTO products (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`
    )
    .bind(product.id, product.title || '', fullJson, now)
    .run();
}

async function getAllProductsFromD1(db: D1Database, _allowOneTimeBootstrap = false): Promise<any[]> {
  const { results } = await db.prepare(`SELECT * FROM products`).all();
  const products = (results || []).map(parseD1ProductRow).filter(Boolean);

  // Cloudflare D1 is the SOLE authoritative database for products.
  // Never re-seed or resurrect deleted products from legacy Firebase RTDB.
  const initialized = await getStoreConfigJson(db, 'products_d1_initialized');
  if (initialized !== true) {
    await setStoreConfigJson(db, 'products_d1_initialized', true).catch(() => {});
  }

  // Sort newest first deterministically
  products.sort((a: any, b: any) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tB !== tA) return tB - tA;
    const nA = parseInt(String(a.id || '').replace(/\D/g, ''), 10) || 0;
    const nB = parseInt(String(b.id || '').replace(/\D/g, ''), 10) || 0;
    if (nB !== nA) return nB - nA;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });

  return products;
}

let d1Initialized = false;

async function getTableCols(db: D1Database, table: string): Promise<Set<string>> {
  try {
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
    return new Set((results || []).map((r: any) => String(r?.name || '').toLowerCase()).filter(Boolean));
  } catch {
    return new Set();
  }
}

async function ensureD1Tables(db: D1Database) {
  if (d1Initialized) return;
  try {
    const ddls = [
      `CREATE TABLE IF NOT EXISTS mock_tests (id TEXT PRIMARY KEY, title TEXT, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS mock_questions (test_id TEXT PRIMARY KEY, questions TEXT, count INTEGER, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, title TEXT, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS store_config (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS test_categories (id TEXT PRIMARY KEY, slug TEXT, name TEXT, description TEXT, bannerImageUrl TEXT, themePreset TEXT, displayOrder INTEGER, isVisible INTEGER, isDefault INTEGER, badgeText TEXT, accentTags TEXT, ctaText TEXT, createdAt TEXT, updatedAt TEXT)`,
      `CREATE TABLE IF NOT EXISTS mock_purchases (id TEXT PRIMARY KEY, user_id TEXT, user_email TEXT, test_id TEXT, data TEXT, purchased_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS mock_test_attempts (id TEXT PRIMARY KEY, test_id TEXT, user_email TEXT, score INTEGER, data TEXT, submitted_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS parser2_jobs (id TEXT PRIMARY KEY, test_name TEXT, subject TEXT, chapter TEXT, question_range TEXT, ocr_engine TEXT DEFAULT 'mistral', gemini_model TEXT DEFAULT 'gemini-4-hydrogen', enable_gemini_verification INTEGER DEFAULT 1, status TEXT DEFAULT 'queued', current_stage TEXT, total_pages INTEGER DEFAULT 0, completed_pages INTEGER DEFAULT 0, failed_pages INTEGER DEFAULT 0, total_questions INTEGER DEFAULT 0, questions_detected INTEGER DEFAULT 0, questions_saved INTEGER DEFAULT 0, saved_verified INTEGER DEFAULT 0, verified_questions INTEGER DEFAULT 0, review_required_count INTEGER DEFAULT 0, figure_count INTEGER DEFAULT 0, estimated_cost_usd REAL DEFAULT 0.0, retry_count INTEGER DEFAULT 0, manually_edited_count INTEGER DEFAULT 0, has_answer_key INTEGER DEFAULT 0, quality_score INTEGER DEFAULT 0, reconciliation_json TEXT, quality_breakdown_json TEXT, published_test_id TEXT, error_message TEXT, original_pdf_file_name TEXT, source_question_pdf_name TEXT, source_solution_pdf_name TEXT, data TEXT, last_activity_at TEXT, created_at TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS parser2_job_blobs (job_id TEXT PRIMARY KEY, pages_json TEXT, questions_json TEXT, figures_json TEXT, answer_keys_json TEXT, validation_json TEXT, logs_json TEXT, source_files_json TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS coupons (code TEXT PRIMARY KEY, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, product_id TEXT, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS banners (id TEXT PRIMARY KEY, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, data TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS support_messages (id TEXT PRIMARY KEY, status TEXT, data TEXT, created_at TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS free_trial_attempts (id TEXT PRIMARY KEY, test_id TEXT, user_id TEXT, user_email TEXT, status TEXT, score INTEGER, data TEXT, started_at TEXT, submitted_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS payment_events (id TEXT PRIMARY KEY, razorpay_order_id TEXT, razorpay_payment_id TEXT, event_type TEXT, status TEXT, amount_paise INTEGER DEFAULT 0, currency TEXT DEFAULT 'INR', user_email TEXT, error_code TEXT, error_description TEXT, payload_json TEXT, created_at TEXT)`
    ];
    for (const sql of ddls) {
      await db.prepare(sql).run().catch(() => {});
    }

    // Non-destructive column checks for tables that may pre-exist from older deployments
    const mtCols = await getTableCols(db, 'mock_tests');
    if (mtCols.size > 0 && !mtCols.has('data')) {
      await db.prepare(`ALTER TABLE mock_tests ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (mtCols.size > 0 && !mtCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE mock_tests ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    const mqCols = await getTableCols(db, 'mock_questions');
    if (mqCols.size > 0 && !mqCols.has('questions')) {
      await db.prepare(`ALTER TABLE mock_questions ADD COLUMN questions TEXT`).run().catch(() => {});
    }
    if (mqCols.size > 0 && !mqCols.has('test_id')) {
      await db.prepare(`ALTER TABLE mock_questions ADD COLUMN test_id TEXT`).run().catch(() => {});
    }

    const p2Cols = await getTableCols(db, 'parser2_jobs');
    if (p2Cols.size > 0 && !p2Cols.has('data')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('questions_saved')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN questions_saved INTEGER DEFAULT 0`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('questions_detected')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN questions_detected INTEGER DEFAULT 0`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('saved_verified')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN saved_verified INTEGER DEFAULT 0`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('failed_stage')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN failed_stage TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('lock_owner_id')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN lock_owner_id TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('lock_expires_at')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN lock_expires_at TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('stalled_at')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN stalled_at TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('stall_reason')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN stall_reason TEXT`).run().catch(() => {});
    }
    if (p2Cols.size > 0 && !p2Cols.has('import_source')) {
      await db.prepare(`ALTER TABLE parser2_jobs ADD COLUMN import_source TEXT`).run().catch(() => {});
    }

    // Non-destructive column checks for storefront tables created with legacy column-based schemas
    const prodCols = await getTableCols(db, 'products');
    if (prodCols.size > 0 && !prodCols.has('data')) {
      await db.prepare(`ALTER TABLE products ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (prodCols.size > 0 && !prodCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE products ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    const orderCols = await getTableCols(db, 'orders');
    if (orderCols.size > 0 && !orderCols.has('data')) {
      await db.prepare(`ALTER TABLE orders ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (orderCols.size > 0 && !orderCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE orders ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    const bannerCols = await getTableCols(db, 'banners');
    if (bannerCols.size > 0 && !bannerCols.has('data')) {
      await db.prepare(`ALTER TABLE banners ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (bannerCols.size > 0 && !bannerCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE banners ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    const couponCols = await getTableCols(db, 'coupons');
    if (couponCols.size > 0 && !couponCols.has('data')) {
      await db.prepare(`ALTER TABLE coupons ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (couponCols.size > 0 && !couponCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE coupons ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    const reviewCols = await getTableCols(db, 'reviews');
    if (reviewCols.size > 0 && !reviewCols.has('data')) {
      await db.prepare(`ALTER TABLE reviews ADD COLUMN data TEXT`).run().catch(() => {});
    }
    if (reviewCols.size > 0 && !reviewCols.has('updated_at')) {
      await db.prepare(`ALTER TABLE reviews ADD COLUMN updated_at TEXT`).run().catch(() => {});
    }

    d1Initialized = true;
  } catch (e) {
    console.warn('ensureD1Tables note:', e);
  }
}

function mapJobRow(r: any): any {
  if (!r) return null;
  let parsedData: any = {};
  if (r.data && typeof r.data === 'string') {
    try { parsedData = JSON.parse(r.data); } catch {}
  }
  const totalQ = Number(r.total_questions ?? parsedData.totalQuestions ?? 0);
  const rawSaved = Number(r.questions_saved ?? parsedData.questionsSaved ?? 0);
  const status = String(r.status || parsedData.status || 'queued');
  const finished = ['completed', 'review_required', 'published', 'approved'].includes(status);
  const resolvedSaved = rawSaved > 0 ? rawSaved : finished && totalQ > 0 ? totalQ : rawSaved;

  const resolvedQualityScore =
    totalQ === 0 && resolvedSaved === 0
      ? null
      : parsedData.qualityScore === null
      ? null
      : typeof parsedData.qualityScore === 'number'
      ? parsedData.qualityScore
      : typeof r.quality_score === 'number' && r.quality_score > 0
      ? r.quality_score
      : null;

  return {
    ...parsedData,
    id: r.id || parsedData.id,
    testName: r.test_name || parsedData.testName || 'Untitled Test',
    subject: r.subject || parsedData.subject || 'Combined',
    chapter: r.chapter ?? parsedData.chapter ?? '',
    questionRange: r.question_range ?? parsedData.questionRange ?? '',
    ocrEngine: parsedData.ocrEngine || r.ocr_engine || 'gemini',
    geminiModel: parsedData.geminiModel || r.gemini_model || 'gemini-4-hydrogen',
    enableGeminiVerification: Boolean(r.enable_gemini_verification ?? parsedData.enableGeminiVerification ?? true),
    status,
    currentStage: r.current_stage || parsedData.currentStage,
    failedStage: r.failed_stage || parsedData.failedStage || undefined,
    totalPages: Number(r.total_pages ?? parsedData.totalPages ?? 0),
    completedPages: Number(r.completed_pages ?? parsedData.completedPages ?? 0),
    failedPages: Number(r.failed_pages ?? parsedData.failedPages ?? 0),
    totalQuestions: totalQ,
    questionsDetected: Number(r.questions_detected ?? parsedData.questionsDetected ?? totalQ) || totalQ,
    questionsSaved: resolvedSaved,
    savedVerified: resolvedSaved > 0 && Boolean(r.saved_verified ?? parsedData.savedVerified ?? true),
    verifiedQuestions: Number(r.verified_questions ?? parsedData.verifiedQuestions ?? 0),
    reviewRequiredCount: Number(r.review_required_count ?? parsedData.reviewRequiredCount ?? 0),
    figureCount: Number(r.figure_count ?? parsedData.figureCount ?? 0),
    estimatedCostUsd: Number(r.estimated_cost_usd ?? parsedData.estimatedCostUsd ?? 0),
    retryCount: Number(r.retry_count ?? parsedData.retryCount ?? 0),
    manuallyEditedCount: Number(r.manually_edited_count ?? parsedData.manuallyEditedCount ?? 0),
    hasAnswerKey: Boolean(r.has_answer_key ?? parsedData.hasAnswerKey),
    qualityScore: resolvedQualityScore,
    publishedTestId: r.published_test_id || parsedData.publishedTestId || undefined,
    errorMessage: r.error_message || parsedData.errorMessage || undefined,
    originalPdfFileName: r.original_pdf_file_name || parsedData.originalPdfFileName || parsedData.sourceQuestionPdfName,
    sourceQuestionPdfName: r.source_question_pdf_name || parsedData.sourceQuestionPdfName,
    sourceSolutionPdfName: r.source_solution_pdf_name || parsedData.sourceSolutionPdfName,
    batchId: r.batch_id || parsedData.batchId || undefined,
    batchName: r.batch_name || parsedData.batchName || undefined,
    batchOrder: r.batch_order != null ? Number(r.batch_order) : parsedData.batchOrder,
    batchTotal: r.batch_total != null ? Number(r.batch_total) : parsedData.batchTotal,
    batchCreatedAt: r.batch_created_at || parsedData.batchCreatedAt || undefined,
    lastActivityAt: r.last_activity_at || parsedData.lastActivityAt || r.updated_at,
    createdAt: r.created_at || parsedData.createdAt || new Date().toISOString(),
    updatedAt: r.updated_at || parsedData.updatedAt || new Date().toISOString()
  };
}

async function upsertJobInD1(db: D1Database, j: any) {
  if (!j?.id) return;
  const now = new Date().toISOString();
  const totalQ = Number(j.totalQuestions || 0);
  const savedQ = Number(j.questionsSaved || 0) > 0
    ? Number(j.questionsSaved)
    : ['completed', 'review_required', 'published', 'approved'].includes(String(j.status || '')) && totalQ > 0
    ? totalQ
    : Number(j.questionsSaved || 0);
  const cleanJob = { ...j, questionsSaved: savedQ, savedVerified: savedQ > 0 && (j.savedVerified !== false) };

  await db
    .prepare(
      `INSERT INTO parser2_jobs (id, test_name, subject, chapter, question_range, ocr_engine, gemini_model, enable_gemini_verification, status, current_stage, total_pages, completed_pages, failed_pages, total_questions, questions_detected, questions_saved, saved_verified, verified_questions, review_required_count, figure_count, estimated_cost_usd, retry_count, manually_edited_count, has_answer_key, quality_score, published_test_id, error_message, original_pdf_file_name, source_question_pdf_name, source_solution_pdf_name, data, last_activity_at, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34)
       ON CONFLICT(id) DO UPDATE SET
         test_name=?2, subject=?3, chapter=?4, status=?9, current_stage=?10,
         total_pages=?11, completed_pages=?12, failed_pages=?13, total_questions=?14,
         questions_detected=?15, questions_saved=?16, saved_verified=?17,
         verified_questions=?18, review_required_count=?19, figure_count=?20,
         has_answer_key=?24, quality_score=?25, published_test_id=?26, error_message=?27,
         data=?31, last_activity_at=?32, updated_at=?34`
    )
    .bind(
      cleanJob.id,
      cleanJob.testName || 'Untitled',
      cleanJob.subject || 'Combined',
      cleanJob.chapter || '',
      cleanJob.questionRange || '',
      cleanJob.ocrEngine || 'mistral',
      cleanJob.geminiModel || 'gemini-4-hydrogen',
      cleanJob.enableGeminiVerification ? 1 : 0,
      cleanJob.status || 'queued',
      cleanJob.currentStage || '',
      Number(cleanJob.totalPages || 0),
      Number(cleanJob.completedPages || 0),
      Number(cleanJob.failedPages || 0),
      totalQ,
      Number(cleanJob.questionsDetected || totalQ),
      savedQ,
      cleanJob.savedVerified ? 1 : 0,
      Number(cleanJob.verifiedQuestions || 0),
      Number(cleanJob.reviewRequiredCount || 0),
      Number(cleanJob.figureCount || 0),
      Number(cleanJob.estimatedCostUsd || 0),
      Number(cleanJob.retryCount || 0),
      Number(cleanJob.manuallyEditedCount || 0),
      cleanJob.hasAnswerKey ? 1 : 0,
      Number(cleanJob.qualityScore || 0),
      cleanJob.publishedTestId || '',
      cleanJob.errorMessage || '',
      cleanJob.originalPdfFileName || cleanJob.sourceQuestionPdfName || '',
      cleanJob.sourceQuestionPdfName || '',
      cleanJob.sourceSolutionPdfName || '',
      JSON.stringify(cleanJob),
      cleanJob.lastActivityAt || now,
      cleanJob.createdAt || now,
      cleanJob.updatedAt || now
    )
    .run();
}

async function hydrateParser2JobsIfEmpty(db: D1Database): Promise<void> {
  try {
    const countRow: any = await db.prepare(`SELECT COUNT(*) AS cnt FROM parser2_jobs`).first();
    if (Number(countRow?.cnt || 0) > 0) return;

    const deletedData = await fetchR2Json('parser2/db/deleted_jobs.json');
    const deletedSet = new Set<string>(Array.isArray(deletedData?.ids) ? deletedData.ids : []);

    const [r2Index, rtdbJobs] = await Promise.all([
      fetchR2Json('parser2/db/jobs_index.json'),
      fetchJsonSafe(`${FIREBASE_RTDB_BASE}/parser2_jobs.json`)
    ]);

    const merged = new Map<string, any>();
    if (Array.isArray(r2Index?.jobs)) {
      for (const j of r2Index.jobs) {
        if (j?.id && !deletedSet.has(j.id)) merged.set(j.id, j);
      }
    }
    if (rtdbJobs && typeof rtdbJobs === 'object') {
      const list = Array.isArray(rtdbJobs) ? rtdbJobs : Object.values(rtdbJobs);
      for (const j of list) {
        if (j?.id && !deletedSet.has(j.id) && !merged.has(j.id)) merged.set(j.id, j);
      }
    }

    for (const j of merged.values()) {
      await upsertJobInD1(db, j).catch(() => {});
    }
  } catch (e) {
    console.warn('hydrateParser2JobsIfEmpty note:', e);
  }
}

async function ensureJobBlobs(db: D1Database, jobId: string): Promise<any> {
  const existing: any = await db.prepare(`SELECT * FROM parser2_job_blobs WHERE job_id = ?`).bind(jobId).first();
  if (existing && (existing.questions_json || existing.pages_json)) {
    return {
      pages: existing.pages_json ? JSON.parse(existing.pages_json) : [],
      questions: existing.questions_json ? JSON.parse(existing.questions_json) : [],
      figures: existing.figures_json ? JSON.parse(existing.figures_json) : [],
      answerKeys: existing.answer_keys_json ? JSON.parse(existing.answer_keys_json) : {},
      validationReport: existing.validation_json ? JSON.parse(existing.validation_json) : null,
      logs: existing.logs_json ? JSON.parse(existing.logs_json) : [],
      sourceFiles: existing.source_files_json ? JSON.parse(existing.source_files_json) : []
    };
  }

  // Hydrate child blobs on demand from R2
  const [pages, questions, figures, answerKeys, validationReport, logs, sourceFiles] = await Promise.all([
    fetchR2Json(`parser2/db/jobs/${jobId}/pages.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/questions.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/figures.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/answerKeys.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/validationReport.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/logs.json`),
    fetchR2Json(`parser2/db/jobs/${jobId}/sourceFiles.json`)
  ]);

  const payload = {
    pages: Array.isArray(pages) ? pages : [],
    questions: Array.isArray(questions) ? questions : [],
    figures: Array.isArray(figures) ? figures : [],
    answerKeys: answerKeys && typeof answerKeys === 'object' ? answerKeys : {},
    validationReport: validationReport || null,
    logs: Array.isArray(logs) ? logs : [],
    sourceFiles: Array.isArray(sourceFiles) ? sourceFiles : []
  };

  if (payload.questions.length > 0 || payload.pages.length > 0) {
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO parser2_job_blobs (job_id, pages_json, questions_json, figures_json, answer_keys_json, validation_json, logs_json, source_files_json, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(job_id) DO UPDATE SET pages_json=?2, questions_json=?3, figures_json=?4, answer_keys_json=?5, validation_json=?6, logs_json=?7, source_files_json=?8, updated_at=?9`
      )
      .bind(
        jobId,
        JSON.stringify(payload.pages),
        JSON.stringify(payload.questions),
        JSON.stringify(payload.figures),
        JSON.stringify(payload.answerKeys),
        payload.validationReport ? JSON.stringify(payload.validationReport) : '',
        JSON.stringify(payload.logs),
        JSON.stringify(payload.sourceFiles),
        now
      )
      .run()
      .catch(() => {});
  }
  return payload;
}

async function hydrateMockTestsIfEmpty(db: D1Database): Promise<void> {
  try {
    const countRow: any = await db.prepare(`SELECT COUNT(*) AS cnt FROM mock_tests`).first();
    if (Number(countRow?.cnt || 0) > 0) return;

    const deletedIds = await getDeletedTestIdsFromD1(db);
    // Do NOT re-hydrate from legacy Firebase RTDB; only consult R2 backup if D1 is completely empty
    // and never resurrect any test ID recorded in deleted_test_ids.
    const r2Index = await fetchR2Json('parser2/db/mock_tests_index.json');
    if (!Array.isArray(r2Index?.tests) || r2Index.tests.length === 0) return;

    const now = new Date().toISOString();
    for (const t of r2Index.tests) {
      if (!t?.id || deletedIds.has(String(t.id))) continue;
      const { questions: _, ...cleanTest } = t;
      await db
        .prepare(
          `INSERT INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`
        )
        .bind(cleanTest.id, cleanTest.title || 'Untitled', JSON.stringify(cleanTest), cleanTest.updatedAt || now)
        .run()
        .catch(() => {});
    }
  } catch (e) {
    console.warn('hydrateMockTestsIfEmpty note:', e);
  }
}

async function getAllTestsFromD1(db: D1Database): Promise<any[]> {
  await hydrateMockTestsIfEmpty(db);
  const [queryRes, deletedIds] = await Promise.all([
    db.prepare(`SELECT * FROM mock_tests`).all(),
    getDeletedTestIdsFromD1(db)
  ]);
  const results = queryRes.results;
  const tests = (results || [])
    .filter((r: any) => r?.id && !deletedIds.has(String(r.id)))
    .map((r: any) => {
      if (r.data) {
        try {
          const parsed = JSON.parse(r.data);
          if (parsed && parsed.id) return parsed;
        } catch {}
      }
      return {
        id: r.id,
        testNumber: r.testNumber || '',
        title: r.title || 'Untitled Test',
        subject: r.subject || 'Combined',
        subjects: r.subjects ? safeParseJsonArray(r.subjects) : [r.subject || 'Combined'],
        totalQuestions: Number(r.totalQuestions || 0),
        durationMinutes: Number(r.durationMinutes || 60),
        maxMarks: Number(r.maxMarks || (Number(r.totalQuestions || 0) * 4) || 720),
        correctMarks: Number(r.correctMarks || 4),
        negativeMarks: Number(r.negativeMarks || 1),
        price: Number(r.price || 0),
        isFree: Boolean(r.isFree),
        status: r.status || 'published',
        visibility: r.visibility || 'public',
        description: r.description || '',
        difficulty: r.difficulty || 'Moderate',
        allowMultipleAttempts: r.allowMultipleAttempts !== 0,
        showLeaderboard: r.showLeaderboard !== 0,
        createdAt: r.createdAt || r.updated_at || new Date().toISOString(),
        updatedAt: r.updated_at || r.createdAt || new Date().toISOString()
      };
    })
    .filter((t: any) => t && t.id);

  tests.sort((a: any, b: any) => {
    const tA = a.updatedAt ? new Date(a.updatedAt).getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
    const tB = b.updatedAt ? new Date(b.updatedAt).getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
    return tB - tA;
  });
  return tests;
}

const DEFAULT_FREE_TRIAL_WORKER_CONFIG = {
  enabled: false,
  selectedTestId: null as string | null,
  promoTitle: 'FREE NEET TRIAL TEST',
  promoDescription: 'Experience our real NTA-style NEET CBT examination platform with full timer, question palette, mark for review, and instant score analysis.',
  badgeLabel: 'FREE ACCESS',
  ctaText: 'START FREE TEST',
  bannerImageUrl: '',
  bannerObjectPosition: '50% 50%',
  durationOverrideMinutes: null as number | null,
  frequency: 'once_per_session',
  attemptPolicy: 'unlimited',
  autoDisabled: false,
  warning: null as string | null
};

const CANONICAL_ORIGIN = 'https://neetmbbsdoctors.site';
interface SeoPageOverrideWorker {
  title?: string;
  description?: string;
  indexable?: boolean;
}
interface SeoWorkerConfig {
  gscVerificationCode: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultOgImage: string;
  pages?: Record<string, SeoPageOverrideWorker>;
}
const DEFAULT_SEO_WORKER_CONFIG: SeoWorkerConfig = {
  gscVerificationCode: '',
  defaultTitle: 'NEET MBBS Doctors – Online NEET Preparation & Mock Tests',
  defaultDescription: 'NEET MBBS Doctors offers online NEET CBT mock tests, chapter-wise, subject-wise and full syllabus tests, NEET online courses, NCERT PDF notes, study materials and books.',
  defaultOgImage: `${CANONICAL_ORIGIN}/favicon-512x512.png`,
  pages: {}
};

function sanitizeSeoPagesMap(rawPages: any): Record<string, SeoPageOverrideWorker> {
  const allowedKeys = new Set([
    'home',
    'mock-tests',
    'chapter-wise-tests',
    'full-subject-tests',
    'full-syllabus-tests',
    'pdf-materials',
    'books',
    'categories',
    'neet-pass',
    'neet-full-course'
  ]);
  const clean: Record<string, SeoPageOverrideWorker> = {};
  if (!rawPages || typeof rawPages !== 'object') return clean;
  for (const key of Object.keys(rawPages)) {
    if (!allowedKeys.has(key)) continue;
    const entry = rawPages[key];
    if (!entry || typeof entry !== 'object') continue;
    const item: SeoPageOverrideWorker = {};
    if (typeof entry.title === 'string' && entry.title.trim()) item.title = entry.title.trim().slice(0, 100);
    if (typeof entry.description === 'string' && entry.description.trim()) item.description = entry.description.trim().slice(0, 220);
    if (typeof entry.indexable === 'boolean') item.indexable = entry.indexable;
    if (Object.keys(item).length > 0) clean[key] = item;
  }
  return clean;
}

function toAbsoluteSeoUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return `${CANONICAL_ORIGIN}/logo.svg`;
  if (/^https?:\/\//i.test(s)) return s;
  return `${CANONICAL_ORIGIN}${s.startsWith('/') ? s : `/${s}`}`;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractSafeGscToken(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const m = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  const val = m ? m[1].trim() : trimmed;
  return val.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 128);
}

function isInternalTempTest(t: any): boolean {
  const title = String(t?.title || '');
  const id = String(t?.id || '');
  return /^__(TMP|AUDIT)/i.test(title) || /^__(tmp|audit)/i.test(id);
}

function buildRobotsTxt(): string {
  return `# Robots.txt for NEET MBBS Doctors (${CANONICAL_ORIGIN})
# Allow public pages, favicons, brand assets, and rendering resources; block private/admin/API routes.

User-agent: *
Allow: /
Allow: /mock-tests
Allow: /study-materials
Allow: /pdf-materials
Allow: /pdfs
Allow: /softcopy-pdf
Allow: /notes
Allow: /products
Allow: /books
Allow: /courses
Allow: /course
Allow: /notifications
Allow: /updates
Allow: /about
Allow: /contact
Allow: /categories
Allow: /neet-pass
Allow: /login
Allow: /assets/
Allow: /favicon.ico
Allow: /favicon.svg
Allow: /favicon-16x16.png
Allow: /favicon-32x32.png
Allow: /favicon-48x48.png
Allow: /favicon-192x192.png
Allow: /favicon-512x512.png
Allow: /apple-touch-icon.png
Allow: /site.webmanifest
Allow: /logo.svg
Allow: /api/r2/file/

Disallow: /admin
Disallow: /admin/
Disallow: /signup
Disallow: /account
Disallow: /profile
Disallow: /orders
Disallow: /my-pdfs
Disallow: /wishlist
Disallow: /cart
Disallow: /checkout
Disallow: /mock-tests/cbt
Disallow: /mock-tests/result
Disallow: /api/db/
Disallow: /api/admin/
Disallow: /api/payment/
Disallow: /api/free-trial/authorize
Disallow: /api/free-trial/attempts
Disallow: /api/parser2/
Disallow: /api/telegram/
Disallow: /api/upload
Disallow: /api/r2/upload
Disallow: /api/r2/delete

Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml
`;
}

async function buildDynamicSitemapXml(db: D1Database): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set<string>();
  const entries: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [];

  const storedSeo = await getStoreConfigJson(db, 'seo_config').catch(() => null);
  const pagesCfg: Record<string, SeoPageOverrideWorker> =
    storedSeo && typeof storedSeo === 'object' && storedSeo.pages && typeof storedSeo.pages === 'object'
      ? storedSeo.pages
      : {};
  const isPageIndexable = (key: string) => pagesCfg[key]?.indexable !== false;

  const addEntry = (pathOrUrl: string, rawDate?: string, changefreq = 'weekly', priority = '0.8') => {
    const loc = pathOrUrl.startsWith('http') ? pathOrUrl : `${CANONICAL_ORIGIN}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;
    if (seen.has(loc)) return;
    seen.add(loc);
    const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate)) ? new Date(rawDate).toISOString().slice(0, 10) : today;
    entries.push({ loc, lastmod: parsedDate, changefreq, priority });
  };

  // Core canonical public routes (exclude /admin, /checkout, /cart, private user pages)
  addEntry('/', today, 'daily', '1.0');
  if (isPageIndexable('mock-tests')) addEntry('/mock-tests', today, 'daily', '0.95');
  if (isPageIndexable('neet-full-course')) addEntry('/courses', today, 'weekly', '0.92');
  if (isPageIndexable('pdf-materials')) addEntry('/study-materials', today, 'daily', '0.92');
  if (isPageIndexable('books')) addEntry('/products', today, 'daily', '0.9');
  addEntry('/login', today, 'monthly', '0.85');
  if (isPageIndexable('about')) addEntry('/about', today, 'monthly', '0.85');
  if (isPageIndexable('contact')) addEntry('/contact', today, 'monthly', '0.8');
  if (isPageIndexable('notifications')) addEntry('/notifications', today, 'daily', '0.8');
  if (isPageIndexable('updates')) addEntry('/updates', today, 'daily', '0.8');
  if (isPageIndexable('categories')) addEntry('/categories', today, 'weekly', '0.75');
  if (isPageIndexable('neet-pass')) addEntry('/neet-pass', today, 'weekly', '0.75');

  try {
    const [products, tests, categories] = await Promise.all([
      getAllProductsFromD1(db, false).catch(() => []),
      getAllTestsFromD1(db).catch(() => []),
      getCategoriesFromD1(db).catch(() => [])
    ]);

    for (const c of categories) {
      if (c?.isVisible === false || !c?.slug) continue;
      if (c.slug === 'chapter_wise' && !isPageIndexable('chapter-wise-tests')) continue;
      if (c.slug === 'full_subject' && !isPageIndexable('full-subject-tests')) continue;
      if (c.slug === 'full_syllabus' && !isPageIndexable('full-syllabus-tests')) continue;
      addEntry(`/mock-tests?category=${encodeURIComponent(c.slug)}`, c.updatedAt || c.createdAt, 'weekly', '0.8');
    }

    if (isPageIndexable('mock-tests')) {
      for (const t of tests) {
        if (!t?.id || isInternalTempTest(t)) continue;
        if (t.status !== 'published' || t.visibility === 'draft' || t.visibility === 'unlisted') continue;
        addEntry(`/mock-tests?testId=${encodeURIComponent(t.id)}`, t.updatedAt || t.createdAt, 'weekly', '0.78');
      }
    }

    for (const p of products) {
      if (!p?.id || !isProductPubliclyVisible(p)) continue;
      if (p.type === 'pdf' && !isPageIndexable('pdf-materials')) continue;
      if (p.type === 'book' && !isPageIndexable('books')) continue;
      addEntry(`/?productId=${encodeURIComponent(String(p.id))}`, p.updatedAt || p.createdAt, 'weekly', '0.72');
    }
  } catch (e) {
    console.warn('Sitemap dynamic fetch fallback:', e);
  }

  const urlsXml = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

async function getSsrRouteSeo(
  urlObj: URL,
  defaults: SeoWorkerConfig,
  db?: D1Database
) {
  const clean = urlObj.pathname.replace(/\/+$/, '') || '/';
  const pagesCfg = defaults.pages || {};
  const privateTitles: Record<string, string> = {
    '/signup': 'Student Sign Up – NEET MBBS Doctors',
    '/admin': 'Admin Console – NEET MBBS Doctors',
    '/account': 'My Account – NEET MBBS Doctors',
    '/profile': 'My Profile – NEET MBBS Doctors',
    '/orders': 'My Orders – NEET MBBS Doctors',
    '/my-pdfs': 'My PDF Library – NEET MBBS Doctors',
    '/wishlist': 'My Wishlist – NEET MBBS Doctors',
    '/cart': 'Shopping Cart – NEET MBBS Doctors',
    '/checkout': 'Checkout – NEET MBBS Doctors',
    '/mock-tests/cbt': 'NEET CBT Exam Session – NEET MBBS Doctors',
    '/mock-tests/result': 'Mock Test Scorecard – NEET MBBS Doctors'
  };
  const privatePrefixes = Object.keys(privateTitles);
  const matchedPrivate = privatePrefixes.find((p) => clean === p || clean.startsWith(`${p}/`));
  if (matchedPrivate) {
    return {
      title: privateTitles[matchedPrivate],
      description: 'Private account page on NEET MBBS Doctors.',
      canonical: `${CANONICAL_ORIGIN}${clean}`,
      robots: 'noindex, nofollow',
      ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
      ogType: 'website',
      breadcrumb: null as string | null,
      extraGraph: [] as any[],
      noscriptHeading: privateTitles[matchedPrivate]
    };
  }

  const productId = urlObj.searchParams.get('productId');
  if (productId && db) {
    try {
      const products = await getAllProductsFromD1(db, false);
      const found = products.find((p: any) => String(p?.id) === productId && isProductPubliclyVisible(p));
      if (found) {
        const canonical = `${CANONICAL_ORIGIN}/?productId=${encodeURIComponent(String(found.id))}`;
        const desc = String(
          found.description ||
            `${found.title} (${found.type === 'pdf' ? 'Digital PDF Study Material' : 'Physical NEET Book'}) on NEET MBBS Doctors.`
        ).replace(/\s+/g, ' ').trim().slice(0, 160);
        const img = toAbsoluteSeoUrl(found.coverImage || found.imageUrl || defaults.defaultOgImage);
        return {
          title: `${found.title} – NEET MBBS Doctors`,
          description: desc,
          canonical,
          robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
          ogImage: img,
          ogType: 'product',
          breadcrumb: String(found.title),
          extraGraph: [
            {
              '@type': 'Product',
              name: String(found.title),
              description: desc,
              image: [img],
              sku: String(found.id),
              brand: { '@type': 'Brand', name: 'NEET MBBS Doctors' },
              category: String(found.category || (found.type === 'pdf' ? 'NEET PDF Notes' : 'NEET Books')),
              offers: {
                '@type': 'Offer',
                url: canonical,
                priceCurrency: 'INR',
                price: String(Math.max(0, Number(found.price || 0))),
                availability: found.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
              }
            }
          ],
          noscriptHeading: String(found.title)
        };
      }
    } catch {}
  }

  const testId = urlObj.searchParams.get('testId') || urlObj.searchParams.get('mockTest');
  if (testId && db) {
    try {
      const tests = await getAllTestsFromD1(db);
      const found = tests.find((t: any) => String(t?.id) === testId && !isInternalTempTest(t) && t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted');
      if (found) {
        const canonical = `${CANONICAL_ORIGIN}/mock-tests?testId=${encodeURIComponent(String(found.id))}`;
        const desc = String(
          found.description ||
            `Attempt ${found.title} online in NTA-style CBT mode (${found.totalQuestions || 0} questions, ${found.durationMinutes || 0} mins, ${found.maxMarks || 0} marks).`
        ).replace(/\s+/g, ' ').trim().slice(0, 160);
        return {
          title: `${found.title} – NEET CBT Mock Test | NEET MBBS Doctors`,
          description: desc,
          canonical,
          robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
          ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
          ogType: 'website',
          breadcrumb: String(found.title),
          extraGraph: [
            {
              '@type': 'LearningResource',
              name: String(found.title),
              description: desc,
              url: canonical,
              inLanguage: 'en-IN',
              learningResourceType: 'Practice Test',
              educationalLevel: 'NEET UG',
              provider: {
                '@type': 'EducationalOrganization',
                name: 'NEET MBBS Doctors',
                url: `${CANONICAL_ORIGIN}/`
              }
            }
          ],
          noscriptHeading: String(found.title)
        };
      }
    } catch {}
  }

  const categoryParam = String(urlObj.searchParams.get('category') || '').toLowerCase();
  if (clean === '/mock-tests' && categoryParam === 'chapter_wise') {
    const ov = pagesCfg['chapter-wise-tests'];
    return {
      title: ov?.title || 'NEET Chapter-wise Mock Tests – Physics, Chemistry & Biology',
      description: ov?.description || 'Master NCERT chapter by chapter with focused NEET UG Physics, Chemistry, and Biology chapter-wise CBT mock tests and instant evaluation.',
      canonical: `${CANONICAL_ORIGIN}/mock-tests?category=chapter_wise`,
      robots: ov?.indexable === false ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
      ogType: 'website',
      breadcrumb: 'Chapter-wise Tests',
      extraGraph: [],
      noscriptHeading: 'NEET Chapter-wise Mock Tests – Physics, Chemistry & Biology'
    };
  }
  if (clean === '/mock-tests' && categoryParam === 'full_subject') {
    const ov = pagesCfg['full-subject-tests'];
    return {
      title: ov?.title || 'NEET Full Subject Mock Tests – Physics, Chemistry & Biology',
      description: ov?.description || 'Evaluate complete subject readiness with full-length Physics, Chemistry, and Biology NEET mock tests built around NCERT concepts.',
      canonical: `${CANONICAL_ORIGIN}/mock-tests?category=full_subject`,
      robots: ov?.indexable === false ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
      ogType: 'website',
      breadcrumb: 'Full Subject Tests',
      extraGraph: [],
      noscriptHeading: 'NEET Full Subject Mock Tests – Physics, Chemistry & Biology'
    };
  }
  if (clean === '/mock-tests' && categoryParam === 'full_syllabus') {
    const ov = pagesCfg['full-syllabus-tests'];
    return {
      title: ov?.title || 'NEET Full Syllabus Mock Tests – Practice Online',
      description: ov?.description || 'Practice 720-mark full syllabus NEET UG CBT mock tests under exam conditions with detailed accuracy, time tracking, and scorecards.',
      canonical: `${CANONICAL_ORIGIN}/mock-tests?category=full_syllabus`,
      robots: ov?.indexable === false ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
      ogType: 'website',
      breadcrumb: 'Full Syllabus Tests',
      extraGraph: [],
      noscriptHeading: 'NEET Full Syllabus Mock Tests – Practice Online'
    };
  }

  const map: Record<string, { key: string; title: string; description: string; canonicalPath: string; breadcrumb: string | null }> = {
    '/': {
      key: 'home',
      title: defaults.defaultTitle,
      description: defaults.defaultDescription,
      canonicalPath: '/',
      breadcrumb: null
    },
    '/mock-tests': {
      key: 'mock-tests',
      title: 'NEET Mock Tests – Chapter-wise, Subject-wise & Full Syllabus',
      description: 'Attempt NTA-pattern NEET CBT mock tests online: chapter-wise, subject-wise, and full syllabus tests with live timer and instant score analysis.',
      canonicalPath: '/mock-tests',
      breadcrumb: 'Mock Tests'
    },
    '/study-materials': {
      key: 'pdf-materials',
      title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
      description: 'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
      canonicalPath: '/study-materials',
      breadcrumb: 'Study Materials & PDFs'
    },
    '/pdf-materials': {
      key: 'pdf-materials',
      title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
      description: 'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
      canonicalPath: '/study-materials',
      breadcrumb: 'Study Materials & PDFs'
    },
    '/pdfs': {
      key: 'pdf-materials',
      title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
      description: 'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
      canonicalPath: '/study-materials',
      breadcrumb: 'Study Materials & PDFs'
    },
    '/softcopy-pdf': {
      key: 'pdf-materials',
      title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
      description: 'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
      canonicalPath: '/study-materials',
      breadcrumb: 'Study Materials & PDFs'
    },
    '/notes': {
      key: 'pdf-materials',
      title: 'NEET Study Materials, Books & PDFs – NEET MBBS Doctors',
      description: 'Download concise NEET study materials, PDF notes, NCERT short notes, formula sheets, and revision resources from NEET MBBS Doctors.',
      canonicalPath: '/study-materials',
      breadcrumb: 'Study Materials & PDFs'
    },
    '/products': {
      key: 'books',
      title: 'NEET Books & Printed Study Materials – NEET MBBS Doctors',
      description: 'Browse NCERT-aligned NEET UG printed books, question banks, and physical study materials from NEET MBBS Doctors.',
      canonicalPath: '/products',
      breadcrumb: 'Physical Books'
    },
    '/books': {
      key: 'books',
      title: 'NEET Books & Printed Study Materials – NEET MBBS Doctors',
      description: 'Browse NCERT-aligned NEET UG printed books, question banks, and physical study materials from NEET MBBS Doctors.',
      canonicalPath: '/products',
      breadcrumb: 'Physical Books'
    },
    '/about': {
      key: 'about',
      title: 'About Us – NEET MBBS Doctors',
      description: 'Learn about NEET MBBS Doctors, our mission, and our NCERT-aligned NEET mock tests, online courses, PDF study materials, and printed books.',
      canonicalPath: '/about',
      breadcrumb: 'About Us'
    },
    '/notifications': {
      key: 'notifications',
      title: 'Notifications & Announcements – NEET MBBS Doctors',
      description: 'Latest announcements, new NEET CBT mock test releases, special offers, and important platform notices from NEET MBBS Doctors.',
      canonicalPath: '/notifications',
      breadcrumb: 'Notifications'
    },
    '/updates': {
      key: 'updates',
      title: 'Latest Updates & Notices – NEET MBBS Doctors',
      description: 'Stay updated with recently published NEET mock tests, newly added PDF notes, books, and important exam preparation updates.',
      canonicalPath: '/updates',
      breadcrumb: 'Latest Updates'
    },
    '/contact': {
      key: 'contact',
      title: 'Contact NEET MBBS Doctors',
      description: 'Contact the NEET MBBS Doctors support team for help with mock tests, courses, PDF downloads, book orders, payments, or account questions.',
      canonicalPath: '/contact',
      breadcrumb: 'Contact Us'
    },
    '/login': {
      key: 'login',
      title: 'Student Login – NEET MBBS Doctors',
      description: 'Sign in to your NEET MBBS Doctors student account to access mock tests, online courses, scorecards, and PDF downloads.',
      canonicalPath: '/login',
      breadcrumb: 'Login'
    },
    '/categories': {
      key: 'categories',
      title: 'NEET Study Resources & Test Categories – NEET MBBS Doctors',
      description: 'Explore organized NEET UG preparation categories including chapter-wise tests, subject-wise tests, full syllabus mocks, books, and PDF notes.',
      canonicalPath: '/categories',
      breadcrumb: 'Categories'
    },
    '/neet-pass': {
      key: 'neet-pass',
      title: 'NEET Study Pass & Digital Notes – NEET MBBS Doctors',
      description: 'Explore downloadable NEET PDF study resources, high-yield NCERT short notes, and organized revision materials on NEET MBBS Doctors.',
      canonicalPath: '/neet-pass',
      breadcrumb: 'Study Pass'
    },
    '/courses': {
      key: 'neet-full-course',
      title: 'NEET Online Courses – NEET MBBS Doctors',
      description: 'Explore structured Class 11 and Class 12 NEET online courses with chapter-wise notes, formula sheets, and guided preparation on NEET MBBS Doctors.',
      canonicalPath: '/courses',
      breadcrumb: 'Courses'
    },
    '/course': {
      key: 'neet-full-course',
      title: 'NEET Online Courses – NEET MBBS Doctors',
      description: 'Explore structured Class 11 and Class 12 NEET online courses with chapter-wise notes, formula sheets, and guided preparation on NEET MBBS Doctors.',
      canonicalPath: '/courses',
      breadcrumb: 'Courses'
    }
  };
  const matched = map[clean] || map['/'];
  const ov = pagesCfg[matched.key];
  const title = ov?.title?.trim() || matched.title;
  const description = ov?.description?.trim() || matched.description;
  const indexable = matched.key === 'home' ? true : ov?.indexable !== false;
  return {
    title,
    description,
    canonical: `${CANONICAL_ORIGIN}${matched.canonicalPath}`,
    robots: indexable
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : 'noindex, follow',
    ogImage: toAbsoluteSeoUrl(defaults.defaultOgImage),
    ogType: 'website',
    breadcrumb: matched.breadcrumb,
    extraGraph: [] as any[],
    noscriptHeading: title
  };
}

function sanitizeUploadSegment(input: string, fallback: string): string {
  const cleaned = String(input || '')
    .replace(/\.\./g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

async function getFreeTrialStateFromD1(db: D1Database) {
  // D1 is strictly authoritative — never silently resurrect stale RTDB config when D1 has saved state
  const stored = await getStoreConfigJson(db, 'free_trial_config');
  const config: any = { ...DEFAULT_FREE_TRIAL_WORKER_CONFIG, ...(stored && typeof stored === 'object' ? stored : {}) };
  let warning: string | null = config.warning || null;
  let selectedTest: any = null;
  let available = false;
  let status: 'ACTIVE' | 'DISABLED' | 'TEST_UNAVAILABLE' = 'DISABLED';

  if (config.selectedTestId) {
    const tests = await getAllTestsFromD1(db);
    selectedTest = tests.find((t: any) => t.id === config.selectedTestId) || null;
    if (!selectedTest) {
      warning = `Selected free trial test ("${config.selectedTestId}") was deleted or not found in production D1. Popup automatically disabled.`;
      status = 'TEST_UNAVAILABLE';
      if (config.enabled || !config.autoDisabled || config.warning !== warning) {
        config.enabled = false;
        config.autoDisabled = true;
        config.warning = warning;
        await setStoreConfigJson(db, 'free_trial_config', config).catch(() => {});
        await putRtdbJson('config/free_trial_config', config).catch(() => {});
      }
    } else if (
      selectedTest.status === 'draft' ||
      selectedTest.visibility === 'draft' ||
      selectedTest.visibility === 'unlisted' ||
      selectedTest.visibility === 'hidden' ||
      selectedTest.isHidden === true
    ) {
      warning = `Selected free trial test ("${selectedTest.title}") is currently unpublished, hidden, or unlisted. Popup automatically disabled.`;
      status = 'TEST_UNAVAILABLE';
      if (config.enabled || !config.autoDisabled || config.warning !== warning) {
        config.enabled = false;
        config.autoDisabled = true;
        config.warning = warning;
        await setStoreConfigJson(db, 'free_trial_config', config).catch(() => {});
        await putRtdbJson('config/free_trial_config', config).catch(() => {});
      }
    } else {
      const qs = await getQuestionsForTestFromD1(db, selectedTest.id);
      const qCount = qs.length || Number(selectedTest.totalQuestions || 0);
      if (qs.length === 0) {
        warning = `Selected free trial test ("${selectedTest.title}") currently has 0 saved questions. Upload or attach questions before enabling.`;
        status = 'TEST_UNAVAILABLE';
      } else {
        selectedTest = { ...selectedTest, totalQuestions: qCount, questionsCount: qs.length };
        warning = null;
        if (config.enabled) {
          available = true;
          status = 'ACTIVE';
          if (config.autoDisabled || config.warning) {
            config.autoDisabled = false;
            config.warning = null;
            await setStoreConfigJson(db, 'free_trial_config', config).catch(() => {});
          }
        } else {
          status = 'DISABLED';
        }
      }
    }
  } else if (config.enabled) {
    warning = 'No test is selected for the Free Trial Popup. Popup automatically disabled.';
    status = 'TEST_UNAVAILABLE';
    config.enabled = false;
    config.autoDisabled = true;
    config.warning = warning;
    await setStoreConfigJson(db, 'free_trial_config', config).catch(() => {});
  } else {
    warning = null;
    status = 'DISABLED';
  }

  return { config: { ...config, warning, status }, test: selectedTest, available, status, warning };
}

async function getQuestionsForTestFromD1(db: D1Database, testId: string): Promise<any[]> {
  const row: any = await db.prepare(`SELECT * FROM mock_questions WHERE test_id = ?`).bind(testId).first();
  const rawQuestions = row?.questions || row?.questions_json;
  if (rawQuestions) {
    try {
      const parsed = JSON.parse(rawQuestions);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
  }

  // On-demand hydrate from R2 published snapshot or Firebase RTDB
  const [r2Snap, rtdbQs] = await Promise.all([
    fetchR2Json(`parser2/db/published/${testId}.json`),
    fetchJsonSafe(`${FIREBASE_RTDB_BASE}/mock_questions/${encodeURIComponent(testId)}.json`)
  ]);
  const recovered = Array.isArray(r2Snap?.questions) && r2Snap.questions.length > 0
    ? r2Snap.questions
    : Array.isArray(rtdbQs) && rtdbQs.length > 0
    ? rtdbQs
    : [];

  if (recovered.length > 0) {
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO mock_questions (test_id, questions, count, updated_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(test_id) DO UPDATE SET questions=?2, count=?3, updated_at=?4`
      )
      .bind(testId, JSON.stringify(recovered), recovered.length, now)
      .run()
      .catch(() => {});
  }
  return recovered;
}

function normalizeCategories(input: any[]): any[] {
  const map = new Map<string, any>();
  for (const d of DEFAULT_TEST_CATEGORIES) map.set(d.id, { ...d });
  if (Array.isArray(input)) {
    for (const raw of input) {
      if (!raw?.id || REMOVED_LEGACY_CATS.has(String(raw.id).trim())) continue;
      const cleanId = String(raw.id).trim();
      const ex = map.get(cleanId);
      map.set(cleanId, ex ? { ...ex, ...raw, id: ex.id, slug: ex.slug, isDefault: true } : { ...raw, id: cleanId, isDefault: false });
    }
  }
  return Array.from(map.values()).sort((a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99));
}

async function getCategoriesFromD1(db: D1Database): Promise<any[]> {
  let { results } = await db.prepare(`SELECT * FROM test_categories ORDER BY displayOrder ASC`).all();
  if (!results || results.length === 0) {
    const rtdbCats = await fetchJsonSafe(`${FIREBASE_RTDB_BASE}/test_categories.json`);
    const list = normalizeCategories(Array.isArray(rtdbCats) ? rtdbCats : Object.values(rtdbCats || {}));
    for (const c of list) {
      await db
        .prepare(
          `INSERT OR REPLACE INTO test_categories (id, slug, name, description, bannerImageUrl, themePreset, displayOrder, isVisible, isDefault, badgeText, accentTags, ctaText, createdAt, updatedAt)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
        )
        .bind(
          c.id, c.slug || c.id, c.name || '', c.description || '', c.bannerImageUrl || '',
          c.themePreset || 'indigo', Number(c.displayOrder || 1), c.isVisible !== false ? 1 : 0,
          c.isDefault ? 1 : 0, c.badgeText || '', JSON.stringify(c.accentTags || []),
          c.ctaText || 'Explore Tests', c.createdAt || new Date().toISOString(), c.updatedAt || new Date().toISOString()
        )
        .run()
        .catch(() => {});
    }
    return list;
  }

  return normalizeCategories(
    results.map((r: any) => ({
      id: r.id,
      slug: r.slug || r.id,
      name: r.name,
      description: r.description || '',
      bannerImageUrl: r.bannerImageUrl || '',
      themePreset: r.themePreset || 'indigo',
      displayOrder: Number(r.displayOrder || 1),
      isVisible: r.isVisible !== 0,
      isDefault: Boolean(r.isDefault),
      badgeText: r.badgeText || '',
      accentTags: r.accentTags ? JSON.parse(r.accentTags) : [],
      ctaText: r.ctaText || 'Explore Tests',
      createdAt: r.createdAt,
      updatedAt: r.updatedAt
    }))
  );
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const s1 = String(a || '').toLowerCase();
  const s2 = String(b || '').toLowerCase();
  if (!s1 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function getRazorpayMode(keyId?: string): 'test' | 'live' | 'unconfigured' {
  const k = String(keyId || '').trim();
  if (!k) return 'unconfigured';
  if (k.startsWith('rzp_test_')) return 'test';
  if (k.startsWith('rzp_live_')) return 'live';
  return 'unconfigured';
}

function maskRazorpayKeyId(keyId?: string): string {
  const k = String(keyId || '').trim();
  if (!k) return '';
  if (k.length <= 12) return `${k.slice(0, 4)}***`;
  return `${k.slice(0, 9)}...${k.slice(-4)}`;
}

function cleanSecretValue(val?: string): string {
  return String(val || '').trim().replace(/^(['"])([\s\S]*)\1$/, '$2').trim();
}

function maskSecretValue(val?: string): string {
  const s = String(val || '');
  if (!s) return '';
  return s.length <= 4 ? '••••' : `${'•'.repeat(Math.min(16, s.length - 4))}${s.slice(-4)}`;
}

function isStrictAdminRequest(request: Request, env: Env, body?: any): { ok: boolean; email: string } {
  const allowed = parseAdminEmails(env.ADMIN_EMAIL);
  const email = String(request.headers.get('x-user-email') || body?.adminEmail || '')
    .toLowerCase()
    .trim();
  if (!email || !allowed.has(email)) return { ok: false, email };
  return { ok: true, email };
}

function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (!h || h === 'localhost' || h.endsWith('.local') || h.includes(':')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

async function resolveWorkerRazorpayConfig(env: Env, db?: D1Database): Promise<{
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  pipedreamWebhookUrl: string;
  mode: 'test' | 'live' | 'unconfigured';
  source: 'admin_panel' | 'env_secret' | 'unconfigured';
  lastVerifiedAt: string | null;
}> {
  let saved: any = null;
  if (db) {
    try {
      saved = await getStoreConfigJson(db, 'razorpay_private_config');
    } catch {}
  }
  const envKeyId = cleanSecretValue(env.RAZORPAY_KEY_ID);
  const envKeySecret = cleanSecretValue(env.RAZORPAY_KEY_SECRET);
  const webhookSecret = cleanSecretValue(env.RAZORPAY_WEBHOOK_SECRET);
  const hasSavedPair = Boolean(saved?.keyId && saved?.keySecret);
  const keyId = hasSavedPair ? cleanSecretValue(saved.keyId) : envKeyId;
  const keySecret = hasSavedPair ? cleanSecretValue(saved.keySecret) : envKeySecret;
  const pipedreamWebhookUrl = cleanSecretValue(saved?.pipedreamWebhookUrl) || cleanSecretValue(env.PIPEDREAM_WEBHOOK_URL);
  const mode = getRazorpayMode(keyId);
  const source: 'admin_panel' | 'env_secret' | 'unconfigured' = hasSavedPair
    ? 'admin_panel'
    : (envKeyId && envKeySecret)
      ? 'env_secret'
      : 'unconfigured';
  return {
    keyId,
    keySecret,
    webhookSecret,
    pipedreamWebhookUrl,
    mode,
    source,
    lastVerifiedAt: saved?.lastVerifiedAt || null
  };
}

async function logPaymentEvent(
  db: D1Database | undefined,
  event: {
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    eventType: string;
    status: string;
    amountPaise?: number;
    currency?: string;
    userEmail?: string;
    errorCode?: string;
    errorDescription?: string;
    meta?: Record<string, any>;
  }
): Promise<void> {
  if (!db) return;
  try {
    const id = `pe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db
      .prepare(
        `INSERT INTO payment_events (id, razorpay_order_id, razorpay_payment_id, event_type, status, amount_paise, currency, user_email, error_code, error_description, payload_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
      )
      .bind(
        id,
        String(event.razorpayOrderId || ''),
        String(event.razorpayPaymentId || ''),
        String(event.eventType || 'unknown'),
        String(event.status || 'info'),
        Number(event.amountPaise || 0),
        String(event.currency || 'INR'),
        String(event.userEmail || '').toLowerCase().trim(),
        String(event.errorCode || '').slice(0, 120),
        String(event.errorDescription || '').slice(0, 500),
        JSON.stringify(event.meta || {}),
        new Date().toISOString()
      )
      .run()
      .catch(() => {});
  } catch {}
}

async function upsertVerifiedOrderInD1(db: D1Database, o: any): Promise<{ inserted: boolean; orderId: string }> {
  const now = new Date().toISOString();
  const orderId = String(o.id || o.orderId || `NMD-${Date.now()}`);
  const cols = await getTableCols(db, 'orders');

  // Idempotency: skip inserting a duplicate row for the same razorpay_payment_id
  if (o.paymentId) {
    try {
      const existing: any = cols.has('paymentId')
        ? await db.prepare(`SELECT id FROM orders WHERE paymentId = ?1 LIMIT 1`).bind(String(o.paymentId)).first()
        : await db.prepare(`SELECT id, data FROM orders WHERE data LIKE ?1 LIMIT 1`).bind(`%${o.paymentId}%`).first();
      if (existing?.id) {
        return { inserted: false, orderId: existing.id };
      }
    } catch {}
  }

  const record = { ...o, id: orderId, paymentStatus: 'paid', orderDate: o.orderDate || now, updatedAt: now };
  if (cols.has('userEmail') && cols.has('items')) {
    await db
      .prepare(
        `INSERT INTO orders (id, userId, userEmail, userName, items, totalAmount, paymentId, razorpayOrderId, paymentStatus, shippingAddress, status, orderDate, invoiceNumber, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
         ON CONFLICT(id) DO UPDATE SET
           status=?11, paymentStatus=?9, paymentId=?7, razorpayOrderId=?8, notes=?14, items=?5, totalAmount=?6`
      )
      .bind(
        orderId,
        record.userId || record.userEmail || '',
        record.userEmail || '',
        record.userName || 'NEET Aspirant',
        JSON.stringify(record.items || []),
        Number(record.totalAmount || 0),
        record.paymentId || '',
        record.razorpayOrderId || '',
        'paid',
        JSON.stringify(record.shippingAddress || {}),
        record.status || 'new',
        record.orderDate,
        record.invoiceNumber || '',
        record.notes || 'Verified via Razorpay HMAC SHA-256'
      )
      .run();
    if (cols.has('data')) {
      await db.prepare(`UPDATE orders SET data = ?1, updated_at = ?2 WHERE id = ?3`).bind(JSON.stringify(record), now, orderId).run().catch(() => {});
    }
  } else {
    await db
      .prepare(`INSERT OR REPLACE INTO orders (id, data, updated_at) VALUES (?1, ?2, ?3)`)
      .bind(orderId, JSON.stringify(record), now)
      .run();
  }
  return { inserted: true, orderId };
}

async function sendBrevoOrderEmail(env: Env, order: any): Promise<boolean> {
  if (!env.BREVO_API_KEY || !order?.userEmail || !String(order.userEmail).includes('@')) return false;
  try {
    const senderEmail = env.BREVO_SENDER_EMAIL || 'noreply@neetmbbsdoctors.site';
    const senderName = env.BREVO_SENDER_NAME || 'NEET MBBS Doctors';
    const itemsHtml = (Array.isArray(order.items) ? order.items : [])
      .map((i: any) => `<li>${String(i.title || 'Item').replace(/</g, '&lt;')} &times; ${Number(i.quantity || 1)} — ₹${Number(i.price || 0)}</li>`)
      .join('');
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: order.userEmail, name: order.userName || 'NEET Aspirant' }],
        subject: `Order Confirmed #${String(order.id || '').replace(/^#/, '')} — NEET MBBS Doctors`,
        htmlContent: `<h2>Thank you for your order!</h2><p>Order ID: <strong>${String(order.id || '')}</strong></p><p>Payment ID: <code>${String(order.paymentId || '')}</code></p><p>Total Paid: <strong>₹${Number(order.totalAmount || 0)}</strong></p><ul>${itemsHtml}</ul><p>Access your orders and digital PDFs anytime at <a href="https://neetmbbsdoctors.site">neetmbbsdoctors.site</a>.</p>`
      })
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    syncAdminEmailsFromEnv(env);
    const url = new URL(request.url);
    const pathname = url.pathname;
    const hostname = url.hostname.toLowerCase();

    // Single-hop canonical redirect:
    // 1. www -> non-www, HTTP -> HTTPS on production domain
    // 2. Strip trailing slashes on non-root document paths (e.g. /mock-tests/ -> /mock-tests)
    // 3. Redirect legacy duplicate route aliases to single canonical URLs
    const isProductionHost = hostname === 'neetmbbsdoctors.site' || hostname === 'www.neetmbbsdoctors.site';
    const isDocGet = (request.method === 'GET' || request.method === 'HEAD') && !pathname.startsWith('/api/') && !pathname.startsWith('/storage/') && !pathname.startsWith('/assets/');
    const ALIAS_REDIRECTS: Record<string, string> = {
      '/pdf-materials': '/study-materials',
      '/pdfs': '/study-materials',
      '/softcopy-pdf': '/study-materials',
      '/notes': '/study-materials',
      '/books': '/products',
      '/course': '/courses',
      '/about-us': '/about',
      '/contact-us': '/contact'
    };
    let canonicalPath = pathname;
    if (isDocGet && pathname.length > 1 && pathname.endsWith('/') && !/\.[a-zA-Z0-9]{1,8}$/.test(pathname)) {
      canonicalPath = pathname.replace(/\/+$/, '') || '/';
    }
    if (isDocGet && ALIAS_REDIRECTS[canonicalPath]) {
      canonicalPath = ALIAS_REDIRECTS[canonicalPath];
    }
    const needsProdOriginRedirect =
      (hostname === 'www.neetmbbsdoctors.site') ||
      (hostname === 'neetmbbsdoctors.site' && url.protocol === 'http:');
    if (isProductionHost && (needsProdOriginRedirect || canonicalPath !== pathname)) {
      const target = new URL(`https://neetmbbsdoctors.site${canonicalPath}${url.search}`);
      return Response.redirect(target.toString(), 301);
    }
    if (!isProductionHost && isDocGet && canonicalPath !== pathname) {
      const target = new URL(`${url.protocol}//${url.host}${canonicalPath}${url.search}`);
      return Response.redirect(target.toString(), 301);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Dynamic SEO: robots.txt
    if (pathname === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(buildRobotsTxt(), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300'
        }
      });
    }

    // Dynamic SEO: sitemap.xml generated live from published D1 records
    if (pathname === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        if (env.DB) await ensureD1Tables(env.DB);
        const xml = env.DB
          ? await buildDynamicSitemapXml(env.DB)
          : `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${CANONICAL_ORIGIN}/</loc></url></urlset>`;
        return new Response(xml, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300'
          }
        });
      } catch (e: any) {
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${CANONICAL_ORIGIN}/</loc></url></urlset>`,
          {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=60'
            }
          }
        );
      }
    }

    // Fast-path static assets so run_worker_first adds minimal latency on JS/CSS/images
    const isStaticAssetPath =
      pathname.startsWith('/assets/') ||
      pathname === '/config.js' ||
      pathname === '/favicon.svg' ||
      pathname === '/favicon.ico' ||
      pathname === '/favicon-16x16.png' ||
      pathname === '/favicon-32x32.png' ||
      pathname === '/favicon-48x48.png' ||
      pathname === '/favicon-192x192.png' ||
      pathname === '/favicon-512x512.png' ||
      pathname === '/apple-touch-icon.png' ||
      pathname === '/site.webmanifest' ||
      pathname === '/logo.svg' ||
      /\.(?:js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|pdf|json|webmanifest)$/i.test(pathname);
    if (!pathname.startsWith('/api/') && !pathname.startsWith('/storage/') && isStaticAssetPath && env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      // Never serve SPA index.html (200 text/html) for missing favicon/image/manifest files
      if (/\.(?:png|jpe?g|webp|gif|svg|ico|webmanifest)$/i.test(pathname) && ct.includes('text/html')) {
        return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      return assetRes;
    }

    // Health Check
    if (pathname === '/api/health') {
      const rzp = await resolveWorkerRazorpayConfig(env, env.DB);
      return jsonResponse({
        status: 'ok',
        platform: 'cloudflare_workers',
        hasD1: Boolean(env.DB),
        hasR2Bucket: Boolean(env.R2_BUCKET),
        database_name: 'neetmbbsdoctorsstore',
        database_id: 'daf5a141-af4a-4db6-b10d-ac3bbab28b72',
        r2_bucket: 'ncertify',
        razorpayConfigured: Boolean(rzp.keyId && rzp.keySecret && rzp.mode !== 'unconfigured'),
        razorpayMode: rzp.mode,
        razorpaySource: rzp.source,
        razorpayWebhookConfigured: Boolean(rzp.webhookSecret),
        brevoConfigured: Boolean(env.BREVO_API_KEY),
        pipedreamConfigured: Boolean(rzp.pipedreamWebhookUrl),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        telegramChatCount: getTelegramChatIds(env).length,
        adminEmailsConfigured: parseAdminEmails(env.ADMIN_EMAIL).size,
        timestamp: new Date().toISOString()
      });
    }

    if (pathname === '/api/config') {
      const rzp = await resolveWorkerRazorpayConfig(env, env.DB);
      return jsonResponse({
        razorpayKeyId: rzp.keyId,
        razorpayConfigured: Boolean(rzp.keyId && rzp.keySecret && rzp.mode !== 'unconfigured'),
        razorpayMode: rzp.mode,
        r2PublicDevUrl: R2_FALLBACK_BASE,
        platform: 'cloudflare_workers',
        hasD1: Boolean(env.DB),
        hasR2Bucket: Boolean(env.R2_BUCKET),
        telegramAdminChatIds: getTelegramChatIds(env),
        isTelegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN)
      });
    }

    // 1. R2 File Streaming Proxy (/api/r2/file/* and /storage/*)
    if (pathname.startsWith('/api/r2/file/') || pathname.startsWith('/storage/')) {
      const key = pathname.startsWith('/api/r2/file/')
        ? pathname.replace('/api/r2/file/', '').replace(/^\/+/, '')
        : pathname.replace('/storage/', '').replace(/^\/+/, '');
      if (!key) return new Response('Key required', { status: 400 });

      // Prefer native R2_BUCKET binding when available
      if (env.R2_BUCKET) {
        try {
          const obj = await env.R2_BUCKET.get(key);
          if (obj && obj.body) {
            const respHeaders = new Headers();
            if (typeof obj.writeHttpMetadata === 'function') {
              obj.writeHttpMetadata(respHeaders);
            } else if (obj.httpMetadata?.contentType) {
              respHeaders.set('Content-Type', obj.httpMetadata.contentType);
            }
            if (obj.httpEtag) respHeaders.set('ETag', obj.httpEtag);
            respHeaders.set('Access-Control-Allow-Origin', '*');
            respHeaders.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
            return new Response(obj.body, { status: 200, headers: respHeaders });
          }
        } catch (err) {
          console.warn('R2 binding stream error, trying public fallback:', err);
        }
      }

      try {
        const upstream = await fetch(`${R2_FALLBACK_BASE}/${key}`, {
          headers: { 'User-Agent': 'Cloudflare-Worker-R2-Proxy' }
        });
        if (upstream.ok) {
          const respHeaders = new Headers(upstream.headers);
          respHeaders.set('Access-Control-Allow-Origin', '*');
          respHeaders.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
          return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
        }
      } catch (err) {
        console.error('R2 stream error:', err);
      }
      return new Response('Asset not found', { status: 404 });
    }

    // All remaining /api/* routes require JSON responses (never HTML fallbacks or uncaught 1101!)
    if (pathname.startsWith('/api/')) {
      if (!env.DB) {
        return jsonResponse({
          success: false,
          error: 'Cloudflare D1 binding "DB" is unavailable in Worker environment.'
        }, 503);
      }

      try {
      const db = env.DB;
      await ensureD1Tables(db);

      // -------------------------------------------------------------
      // TELEGRAM NOTIFICATION ROUTES (Native Cloudflare Worker)
      // -------------------------------------------------------------
      if (pathname === '/api/telegram/notify-order' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          if (!body?.order) return jsonResponse({ success: false, error: 'Order object is required' }, 400);
          const callerEmail = String(request.headers.get('x-user-email') || '').toLowerCase().trim();
          const allowOverride = Boolean(callerEmail && ADMIN_EMAILS.has(callerEmail));
          const result = await sendWorkerTelegramOrderNotification(
            env,
            db,
            body.order,
            allowOverride ? body.botToken : undefined
          );
          return jsonResponse(result, result.success ? 200 : 503);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message || 'Telegram notification failed' }, 500);
        }
      }

      if (pathname === '/api/telegram/notify-event' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          const result = await sendWorkerTelegramAdminAlert(env, db, body || {});
          return jsonResponse(result, result.success ? 200 : 503);
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message || 'Telegram alert failed' }, 500);
        }
      }

      if (pathname === '/api/telegram/test' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const auth = isAdminAuthorized(request, body);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
        const token = await resolveTelegramBotToken(env, db, body?.token);
        if (!token) {
          return jsonResponse({
            success: false,
            message: 'No Telegram Bot Token configured. Run: npx wrangler secret put TELEGRAM_BOT_TOKEN'
          }, 400);
        }
        const testOrder = {
          id: `TEST-${Math.floor(1000 + Math.random() * 9000)}`,
          userName: 'Test Aspirant (Cloudflare Worker)',
          customer: { contact: '+91 9876543210' },
          shippingAddress: {
            fullName: 'Test Aspirant',
            phoneNumber: '9876543210',
            addressLine1: 'Cloudflare Worker Health Test',
            district: 'Srinagar',
            state: 'Jammu and Kashmir',
            pincode: '190001'
          },
          items: [{ title: 'NEET UG Biology Complete Handbook', quantity: 1, price: 399 }],
          totalAmount: 399,
          paymentStatus: 'Test Verified',
          paymentId: 'pay_test_worker'
        };
        const result = await sendWorkerTelegramOrderNotification(env, db, testOrder, token);
        return jsonResponse({
          success: result.success,
          message: result.success
            ? 'Test message dispatched to Telegram admin chat IDs'
            : (result.message || 'Failed to deliver Telegram message to any chat ID'),
          details: result
        }, result.success ? 200 : 502);
      }

      if (pathname === '/api/telegram/config' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const auth = isAdminAuthorized(request, body);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
        if (typeof body?.botToken !== 'string') {
          return jsonResponse({ success: false, error: 'Invalid botToken' }, 400);
        }
        const trimmed = body.botToken.trim();
        await setStoreConfigJson(db, 'telegram_config', {
          botToken: trimmed,
          updatedAt: new Date().toISOString()
        });
        return jsonResponse({
          success: true,
          message: trimmed ? 'Telegram Bot Token saved' : 'Telegram Bot Token override cleared',
          isConfigured: Boolean(trimmed || env.TELEGRAM_BOT_TOKEN)
        });
      }

      if (pathname === '/api/telegram/send-batch-invoices' && request.method === 'POST') {
        const proxyReq = request.clone();
        const body: any = await request.json().catch(() => ({}));
        const auth = isAdminAuthorized(request, body);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
        const proxiedBatch = await proxyToParserBackend(proxyReq, url, env);
        if (proxiedBatch) return proxiedBatch;
        const token = await resolveTelegramBotToken(env, db, body?.token);
        if (!token) {
          return jsonResponse({ success: false, error: 'TELEGRAM_BOT_TOKEN secret is not configured' }, 400);
        }
        const chatIds = getTelegramChatIds(env);
        const targetOrders = Array.isArray(body?.orders) ? body.orders : [];
        const totalRevenue = targetOrders.reduce((sum: number, o: any) => sum + Number(o?.totalAmount || o?.price || 0), 0);
        const msg = body?.caption || `📦 <b>BATCH INVOICES SUMMARY (${targetOrders.length} ORDERS)</b>\n💰 <b>Total Revenue:</b> Rs. ${totalRevenue}`;
        const results = [];
        for (const chatId of chatIds) {
          results.push(await sendTelegramMessageWithFallback(token, chatId, msg, msg.replace(/<[^>]+>/g, '')));
        }
        return jsonResponse({
          success: results.some((r) => r.ok),
          results,
          message: 'Summary dispatched via Worker (attach PARSER_BACKEND_URL for combined PDF attachments).'
        });
      }

      // -------------------------------------------------------------
      // PAYMENT ROUTES (Official Razorpay Orders API + HMAC SHA-256 + Webhook + Diagnostics)
      // -------------------------------------------------------------
      if (pathname === '/api/payment/create-order' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          const rawAmount = Number(body?.amount);
          if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 500000) {
            return jsonResponse({
              success: false,
              endpoint: '/api/payment/create-order',
              errorCode: 'INVALID_AMOUNT',
              errorDescription: 'Order amount must be between ₹1 and ₹5,00,000.',
              error: 'Invalid order amount'
            }, 400);
          }

          const rzpCfg = await resolveWorkerRazorpayConfig(env, db);
          const keyId = rzpCfg.keyId;
          const keySecret = rzpCfg.keySecret;
          const mode = rzpCfg.mode;

          if (!keyId || !keySecret || mode === 'unconfigured') {
            await logPaymentEvent(db, {
              eventType: 'order_create_failed',
              status: 'failed',
              amountPaise: Math.round(rawAmount * 100),
              userEmail: body?.customer?.email,
              errorCode: 'RAZORPAY_NOT_CONFIGURED',
              errorDescription: 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured in Cloudflare Worker secrets.'
            });
            return jsonResponse({
              success: false,
              endpoint: '/api/payment/create-order',
              httpStatus: 503,
              errorCode: 'RAZORPAY_NOT_CONFIGURED',
              errorDescription: 'Payment gateway credentials are not configured on the server yet.',
              error: 'Online payment is temporarily unavailable. Please configure Razorpay secrets on Cloudflare Worker.'
            }, 503);
          }

          const amountInPaise = Math.round(rawAmount * 100);
          const safeReceipt = String(body?.receipt || `rcpt_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
          const safeNotes: Record<string, string> = {};
          if (body?.notes && typeof body.notes === 'object') {
            for (const [k, v] of Object.entries(body.notes).slice(0, 10)) {
              safeNotes[String(k).slice(0, 32)] = String(v ?? '').slice(0, 200);
            }
          }

          const auth = btoa(`${keyId}:${keySecret}`);
          const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
              'Authorization': `Basic ${auth}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              amount: amountInPaise,
              currency: 'INR',
              receipt: safeReceipt,
              notes: safeNotes
            })
          });

          const rzpData: any = await rzpResp.json().catch(() => ({}));
          if (!rzpResp.ok || !rzpData?.id || !String(rzpData.id).startsWith('order_')) {
            const rawCode = rzpData?.error?.code || `HTTP_${rzpResp.status}`;
            const rawDesc = rzpData?.error?.description || rzpData?.message || 'Razorpay Orders API rejected order creation.';
            const isAuthError = rzpResp.status === 401 || /authentication failed/i.test(String(rawDesc));
            const errCode = isAuthError ? 'RAZORPAY_AUTH_FAILED' : rawCode;
            const errDesc = isAuthError
              ? `Razorpay rejected the configured ${mode.toUpperCase()} API credentials (${maskRazorpayKeyId(keyId)}). Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET match.`
              : rawDesc;
            await logPaymentEvent(db, {
              eventType: 'order_create_failed',
              status: 'failed',
              amountPaise: amountInPaise,
              userEmail: body?.customer?.email,
              errorCode: errCode,
              errorDescription: errDesc,
              meta: { httpStatus: rzpResp.status, mode, receipt: safeReceipt }
            });
            return jsonResponse({
              success: false,
              endpoint: '/api/payment/create-order',
              httpStatus: rzpResp.status,
              errorCode: errCode,
              errorDescription: errDesc,
              mode,
              error: `Razorpay order creation failed: ${errDesc}`
            }, isAuthError ? 401 : 502);
          }

          await logPaymentEvent(db, {
            razorpayOrderId: rzpData.id,
            eventType: 'order_created',
            status: 'created',
            amountPaise: Number(rzpData.amount || amountInPaise),
            currency: rzpData.currency || 'INR',
            userEmail: body?.customer?.email,
            meta: { mode, receipt: safeReceipt }
          });

          // Preserve optional Pipedream order tracking (non-blocking)
          if (rzpCfg.pipedreamWebhookUrl && isSafePublicHttpsUrl(rzpCfg.pipedreamWebhookUrl)) {
            fetch(rzpCfg.pipedreamWebhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                event: 'order.created',
                order_id: rzpData.id,
                amount: Number(rzpData.amount || amountInPaise),
                currency: rzpData.currency || 'INR',
                receipt: safeReceipt,
                mode,
                timestamp: new Date().toISOString()
              })
            }).catch(() => {});
          }

          return jsonResponse({
            success: true,
            order_id: rzpData.id,
            amount: Number(rzpData.amount || amountInPaise),
            currency: rzpData.currency || 'INR',
            key_id: keyId,
            mode,
            receipt: safeReceipt
          });
        } catch (err: any) {
          return jsonResponse({
            success: false,
            endpoint: '/api/payment/create-order',
            errorCode: 'CREATE_ORDER_EXCEPTION',
            errorDescription: err?.message || 'Unexpected error creating Razorpay order',
            error: 'Unable to initialize payment gateway right now.'
          }, 500);
        }
      }

      if (pathname === '/api/payment/verify' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          const { razorpay_order_id, razorpay_payment_id, razorpay_signature, mockTestUnlock, order_data } = body || {};
          if (!razorpay_order_id || !razorpay_payment_id) {
            return jsonResponse({
              success: false,
              endpoint: '/api/payment/verify',
              errorCode: 'MISSING_PARAMETERS',
              message: 'Missing required payment verification parameters.'
            }, 400);
          }

          const rzpCfgVerify = await resolveWorkerRazorpayConfig(env, db);
          const keyId = rzpCfgVerify.keyId;
          const keySecret = rzpCfgVerify.keySecret;
          const allowSandbox = env.ALLOW_SANDBOX_PAYMENTS === 'true';

          // Idempotency check: if already verified in payment_events, return success without double-fulfilment
          try {
            const dup: any = await db
              .prepare(`SELECT id, razorpay_order_id FROM payment_events WHERE razorpay_payment_id = ?1 AND event_type = 'payment_verified' LIMIT 1`)
              .bind(String(razorpay_payment_id))
              .first();
            if (dup?.id) {
              return jsonResponse({
                success: true,
                verified: true,
                alreadyVerified: true,
                message: 'Payment already verified.',
                paymentId: razorpay_payment_id,
                orderId: razorpay_order_id
              });
            }
          } catch {}

          let isValid = false;
          if (razorpay_signature === 'sandbox_verified_signature' && allowSandbox) {
            isValid = Boolean(String(razorpay_payment_id).startsWith('pay_'));
          } else {
            if (!keySecret) {
              return jsonResponse({
                success: false,
                endpoint: '/api/payment/verify',
                errorCode: 'RAZORPAY_NOT_CONFIGURED',
                message: 'Payment verification secret is not configured on the server.'
              }, 503);
            }
            if (!razorpay_signature) {
              return jsonResponse({
                success: false,
                endpoint: '/api/payment/verify',
                errorCode: 'MISSING_SIGNATURE',
                message: 'Missing Razorpay payment signature.'
              }, 400);
            }
            const expected = await hmacSha256Hex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
            isValid = timingSafeEqualHex(expected, String(razorpay_signature));
          }

          if (!isValid) {
            await logPaymentEvent(db, {
              razorpayOrderId: razorpay_order_id,
              razorpayPaymentId: razorpay_payment_id,
              eventType: 'payment_verify_failed',
              status: 'failed',
              userEmail: order_data?.userEmail,
              errorCode: 'INVALID_SIGNATURE',
              errorDescription: 'HMAC SHA-256 signature verification failed.'
            });
            return jsonResponse({
              success: false,
              endpoint: '/api/payment/verify',
              errorCode: 'INVALID_SIGNATURE',
              message: 'Payment verification failed. Signature mismatch.'
            }, 400);
          }

          // Cross-check payment status with Razorpay API when real credentials exist (best-effort)
          let verifiedAmountPaise = Math.round(Number(order_data?.amount || 0) * 100);
          if (keyId && keySecret && !String(razorpay_signature).includes('sandbox_verified')) {
            try {
              const auth = btoa(`${keyId}:${keySecret}`);
              const pResp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(String(razorpay_payment_id))}`, {
                headers: { 'Authorization': `Basic ${auth}` }
              });
              if (pResp.ok) {
                const pData: any = await pResp.json();
                if (pData?.status === 'failed') {
                  return jsonResponse({
                    success: false,
                    endpoint: '/api/payment/verify',
                    errorCode: pData?.error_code || 'PAYMENT_FAILED',
                    message: pData?.error_description || 'Payment failed at gateway.'
                  }, 400);
                }
                if (pData?.amount) verifiedAmountPaise = Number(pData.amount);
              }
            } catch {}
          }

          // Persist verified Mock Test / Pass purchase server-side
          if (mockTestUnlock?.testId && (mockTestUnlock?.userEmail || mockTestUnlock?.userId)) {
            const now = new Date().toISOString();
            const buyerEmail = String(mockTestUnlock.userEmail || '').toLowerCase().trim();
            const existingPurch: any = await db
              .prepare(`SELECT id FROM mock_purchases WHERE user_email = ?1 AND test_id = ?2 LIMIT 1`)
              .bind(buyerEmail, mockTestUnlock.testId)
              .first()
              .catch(() => null);
            if (!existingPurch?.id) {
              const purchase = {
                id: `purch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                userId: mockTestUnlock.userId || buyerEmail,
                userEmail: buyerEmail,
                testId: mockTestUnlock.testId,
                packageType: mockTestUnlock.packageType || undefined,
                amount: Number(mockTestUnlock.amount || order_data?.amount || 0),
                paymentId: razorpay_payment_id,
                orderId: razorpay_order_id,
                verifiedServerSide: true,
                purchasedAt: now
              };
              await db
                .prepare(
                  `INSERT OR REPLACE INTO mock_purchases (id, user_id, user_email, test_id, data, purchased_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
                )
                .bind(purchase.id, purchase.userId, purchase.userEmail, purchase.testId, JSON.stringify(purchase), now)
                .run();
            }
          }

          // Persist verified Order record in Cloudflare D1 (idempotent)
          let savedOrderId = order_data?.id || `NMD-${Date.now()}`;
          if (order_data && (order_data.userEmail || order_data.items)) {
            const saveRes = await upsertVerifiedOrderInD1(db, {
              ...order_data,
              id: order_data.id || savedOrderId,
              totalAmount: Number(order_data.amount || order_data.totalAmount || (verifiedAmountPaise / 100)),
              paymentId: razorpay_payment_id,
              razorpayOrderId: razorpay_order_id,
              paymentStatus: 'paid',
              status: order_data.status || 'new'
            });
            savedOrderId = saveRes.orderId;

            if (saveRes.inserted) {
              // Non-blocking notifications (only on first verification to prevent duplicates)
              const orderForNotify = {
                ...order_data,
                id: savedOrderId,
                totalAmount: Number(order_data.amount || order_data.totalAmount || (verifiedAmountPaise / 100)),
                paymentId: razorpay_payment_id,
                razorpayOrderId: razorpay_order_id,
                paymentStatus: 'paid'
              };
              sendWorkerTelegramOrderNotification(env, db, orderForNotify).catch(() => {});
              sendBrevoOrderEmail(env, orderForNotify).catch(() => {});
            }
          }

          await logPaymentEvent(db, {
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
            eventType: 'payment_verified',
            status: 'paid',
            amountPaise: verifiedAmountPaise,
            userEmail: order_data?.userEmail,
            meta: { mode: getRazorpayMode(keyId), orderId: savedOrderId }
          });

          if (rzpCfgVerify.pipedreamWebhookUrl && isSafePublicHttpsUrl(rzpCfgVerify.pipedreamWebhookUrl)) {
            fetch(rzpCfgVerify.pipedreamWebhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                event: 'payment.verified',
                razorpay_order_id,
                razorpay_payment_id,
                order_id: savedOrderId,
                amount_paise: verifiedAmountPaise,
                timestamp: new Date().toISOString()
              })
            }).catch(() => {});
          }

          return jsonResponse({
            success: true,
            verified: true,
            message: 'Payment verified successfully',
            paymentId: razorpay_payment_id,
            orderId: razorpay_order_id,
            storeOrderId: savedOrderId,
            mode: getRazorpayMode(keyId)
          });
        } catch (err: any) {
          return jsonResponse({
            success: false,
            endpoint: '/api/payment/verify',
            errorCode: 'VERIFY_EXCEPTION',
            error: err?.message || 'Verification server error'
          }, 500);
        }
      }

      if (pathname === '/api/payment/webhook' && request.method === 'POST') {
        try {
          const rawBody = await request.text();
          const signature = request.headers.get('x-razorpay-signature') || '';
          const webhookSecret = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim();
          if (!webhookSecret) {
            return jsonResponse({ success: false, error: 'RAZORPAY_WEBHOOK_SECRET not configured' }, 503);
          }
          const expected = await hmacSha256Hex(webhookSecret, rawBody);
          if (!signature || !timingSafeEqualHex(expected, signature)) {
            return jsonResponse({ success: false, error: 'Invalid webhook signature' }, 401);
          }
          const payload: any = JSON.parse(rawBody || '{}');
          const evtName = String(payload?.event || '');
          const paymentEntity = payload?.payload?.payment?.entity || {};
          const orderEntity = payload?.payload?.order?.entity || {};
          const rzpOrderId = paymentEntity.order_id || orderEntity.id || '';
          const rzpPaymentId = paymentEntity.id || '';
          const amountPaise = Number(paymentEntity.amount || orderEntity.amount || 0);

          if (evtName === 'payment.captured' || evtName === 'order.paid') {
            await logPaymentEvent(db, {
              razorpayOrderId: rzpOrderId,
              razorpayPaymentId: rzpPaymentId,
              eventType: `webhook_${evtName}`,
              status: 'paid',
              amountPaise,
              userEmail: paymentEntity.email
            });
            // Mark matching existing order as paid if found (never downgrade or invent empty orders)
            if (rzpOrderId) {
              try {
                const cols = await getTableCols(db, 'orders');
                const match: any = cols.has('razorpayOrderId')
                  ? await db.prepare(`SELECT id FROM orders WHERE razorpayOrderId = ?1 LIMIT 1`).bind(String(rzpOrderId)).first()
                  : await db.prepare(`SELECT id, data FROM orders WHERE data LIKE ?1 LIMIT 1`).bind(`%${rzpOrderId}%`).first();
                if (match?.id) {
                  let parsed: any = {};
                  try { parsed = match.data ? JSON.parse(match.data) : {}; } catch {}
                  parsed.paymentStatus = 'paid';
                  if (rzpPaymentId) parsed.paymentId = rzpPaymentId;
                  parsed.webhookVerifiedAt = new Date().toISOString();
                  if (cols.has('data')) {
                    await db.prepare(`UPDATE orders SET data = ?1, updated_at = ?2 WHERE id = ?3`).bind(JSON.stringify(parsed), parsed.webhookVerifiedAt, match.id).run().catch(() => {});
                  }
                  if (cols.has('paymentStatus')) {
                    await db.prepare(`UPDATE orders SET paymentStatus = 'paid', paymentId = ?1 WHERE id = ?2`).bind(rzpPaymentId || parsed.paymentId || '', match.id).run().catch(() => {});
                  }
                }
              } catch {}
            }
          } else if (evtName === 'payment.failed') {
            await logPaymentEvent(db, {
              razorpayOrderId: rzpOrderId,
              razorpayPaymentId: rzpPaymentId,
              eventType: 'webhook_payment_failed',
              status: 'failed',
              amountPaise,
              userEmail: paymentEntity.email,
              errorCode: paymentEntity.error_code || '',
              errorDescription: paymentEntity.error_description || ''
            });
          } else {
            await logPaymentEvent(db, {
              razorpayOrderId: rzpOrderId,
              razorpayPaymentId: rzpPaymentId,
              eventType: `webhook_${evtName || 'other'}`,
              status: 'info',
              amountPaise
            });
          }
          return jsonResponse({ success: true, received: true, event: evtName });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message || 'Webhook processing error' }, 500);
        }
      }

      if (pathname === '/api/payment/failure' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          await logPaymentEvent(db, {
            razorpayOrderId: body?.razorpay_order_id || body?.orderId,
            razorpayPaymentId: body?.razorpay_payment_id || body?.paymentId,
            eventType: String(body?.eventType || 'client_payment_failed').slice(0, 60),
            status: 'failed',
            amountPaise: Number(body?.amountPaise || 0),
            userEmail: body?.userEmail,
            errorCode: body?.errorCode || body?.code,
            errorDescription: body?.errorDescription || body?.description || body?.reason,
            meta: { step: body?.step, endpoint: body?.endpoint, httpStatus: body?.httpStatus }
          });
          return jsonResponse({ success: true, logged: true });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message }, 500);
        }
      }

      if (pathname === '/api/admin/payment-settings') {
        if (request.method === 'GET') {
          const auth = isStrictAdminRequest(request, env);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Admin access required.' }, 403);
          const cfg = await resolveWorkerRazorpayConfig(env, db);
          let verifiedOk: boolean | null = null;
          let verifyError: string | null = null;
          if (url.searchParams.get('verify') === '1' && cfg.keyId && cfg.keySecret && cfg.mode !== 'unconfigured') {
            try {
              const basicAuth = btoa(`${cfg.keyId}:${cfg.keySecret}`);
              const checkResp = await fetch('https://api.razorpay.com/v1/orders?count=1', {
                headers: { Authorization: `Basic ${basicAuth}` }
              });
              if (checkResp.ok) {
                verifiedOk = true;
              } else {
                verifiedOk = false;
                const errData: any = await checkResp.json().catch(() => ({}));
                verifyError = errData?.error?.description || `HTTP ${checkResp.status}`;
              }
            } catch (e: any) {
              verifiedOk = false;
              verifyError = e?.message || 'Network error checking Razorpay';
            }
          }
          return jsonResponse({
            success: true,
            keyId: cfg.keyId,
            mode: cfg.mode,
            source: cfg.source,
            hasKeySecret: Boolean(cfg.keySecret),
            keySecretMasked: maskSecretValue(cfg.keySecret),
            pipedreamWebhookUrl: cfg.pipedreamWebhookUrl,
            webhookConfigured: Boolean(cfg.webhookSecret),
            lastVerifiedAt: cfg.lastVerifiedAt,
            verifiedOk,
            verifyError
          });
        }
        if (request.method === 'POST') {
          const body: any = await request.json().catch(() => ({}));
          const auth = isStrictAdminRequest(request, env, body);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Admin access required.' }, 403);

          const existing = (await getStoreConfigJson(db, 'razorpay_private_config').catch(() => null)) || {};
          const newKeyId = cleanSecretValue(body?.keyId);
          const newKeySecret = cleanSecretValue(body?.keySecret);
          const newPipedreamUrl = cleanSecretValue(body?.pipedreamWebhookUrl);

          if (newPipedreamUrl && !isSafePublicHttpsUrl(newPipedreamUrl)) {
            return jsonResponse({ success: false, error: 'Pipedream Webhook URL must be a valid public https:// URL.' }, 400);
          }
          if (newKeyId && !newKeyId.startsWith('rzp_test_') && !newKeyId.startsWith('rzp_live_')) {
            return jsonResponse({ success: false, error: 'Razorpay Key ID must start with rzp_test_ or rzp_live_.' }, 400);
          }

          const effectiveKeyId = newKeyId || existing.keyId || '';
          const effectiveKeySecret = newKeySecret || existing.keySecret || '';
          let lastVerifiedAt = existing.lastVerifiedAt || '';

          if (newKeyId || newKeySecret) {
            if (!effectiveKeyId || !effectiveKeySecret) {
              return jsonResponse({
                success: false,
                error: 'Please enter both Razorpay Key ID and Razorpay Key Secret to activate payments.'
              }, 400);
            }
            const basicAuth = btoa(`${effectiveKeyId}:${effectiveKeySecret}`);
            const verifyResp = await fetch('https://api.razorpay.com/v1/orders?count=1', {
              headers: { Authorization: `Basic ${basicAuth}` }
            });
            if (!verifyResp.ok) {
              const errData: any = await verifyResp.json().catch(() => ({}));
              const desc = errData?.error?.description || `HTTP ${verifyResp.status}`;
              return jsonResponse({
                success: false,
                errorCode: verifyResp.status === 401 ? 'RAZORPAY_AUTH_FAILED' : 'RAZORPAY_VERIFY_FAILED',
                errorDescription: `Razorpay rejected these keys (${desc}). Double-check that Key ID and Key Secret match and are active.`
              }, verifyResp.status === 401 ? 401 : 400);
            }
            lastVerifiedAt = new Date().toISOString();
          }

          const updated = {
            ...existing,
            ...(effectiveKeyId ? { keyId: effectiveKeyId } : {}),
            ...(effectiveKeySecret ? { keySecret: effectiveKeySecret } : {}),
            pipedreamWebhookUrl: newPipedreamUrl,
            ...(lastVerifiedAt ? { lastVerifiedAt } : {}),
            updatedBy: auth.email,
            updatedAt: new Date().toISOString()
          };
          await db
            .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES ('razorpay_private_config', ?1, ?2)`)
            .bind(JSON.stringify(updated), updated.updatedAt)
            .run();

          const cfg = await resolveWorkerRazorpayConfig(env, db);
          return jsonResponse({
            success: true,
            message: (newKeyId || newKeySecret)
              ? `Verified & saved! Razorpay ${cfg.mode.toUpperCase()} mode is now active on checkout.`
              : 'Pipedream webhook URL saved on server.',
            keyId: cfg.keyId,
            mode: cfg.mode,
            source: cfg.source,
            hasKeySecret: Boolean(cfg.keySecret),
            keySecretMasked: maskSecretValue(cfg.keySecret),
            pipedreamWebhookUrl: cfg.pipedreamWebhookUrl,
            webhookConfigured: Boolean(cfg.webhookSecret),
            lastVerifiedAt: cfg.lastVerifiedAt
          });
        }
        if (request.method === 'DELETE') {
          const auth = isStrictAdminRequest(request, env);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Admin access required.' }, 403);
          await db.prepare(`DELETE FROM store_config WHERE key = 'razorpay_private_config'`).run();
          return jsonResponse({ success: true, message: 'Cleared Admin Panel override.' });
        }
      }

      if (pathname === '/api/admin/payment-settings/test-pipedream' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const auth = isStrictAdminRequest(request, env, body);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Admin access required.' }, 403);
        const url = cleanSecretValue(body?.pipedreamWebhookUrl);
        if (!url || !isSafePublicHttpsUrl(url)) {
          return jsonResponse({ success: false, error: 'Please enter a valid public https:// Pipedream URL.' }, 400);
        }
        try {
          const pingResp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'admin.test_ping',
              source: 'neetmbbsdoctors_admin',
              timestamp: new Date().toISOString()
            })
          });
          return jsonResponse({ success: pingResp.ok, status: pingResp.status, error: pingResp.ok ? undefined : `Endpoint returned HTTP ${pingResp.status}` });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message || 'Could not reach Pipedream endpoint.' }, 502);
        }
      }

      if (pathname === '/api/admin/payment-settings/test-order' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const auth = isStrictAdminRequest(request, env, body);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Admin access required.' }, 403);
        const cfg = await resolveWorkerRazorpayConfig(env, db);
        if (!cfg.keyId || !cfg.keySecret || cfg.mode === 'unconfigured') {
          return jsonResponse({
            success: false,
            errorCode: 'RAZORPAY_NOT_CONFIGURED',
            error: 'Razorpay Key ID and Key Secret are not configured yet.'
          }, 503);
        }
        try {
          const authHeader = `Basic ${btoa(`${cfg.keyId}:${cfg.keySecret}`)}`;
          const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              amount: 100,
              currency: 'INR',
              receipt: `health_${Date.now()}`.slice(0, 40),
              notes: { purpose: 'admin_health_check_unpaid' }
            })
          });
          const data: any = await rzpResp.json().catch(() => ({}));
          if (!rzpResp.ok || !data?.id) {
            return jsonResponse({
              success: false,
              httpStatus: rzpResp.status,
              errorCode: rzpResp.status === 401 ? 'RAZORPAY_AUTH_FAILED' : (data?.error?.code || `HTTP_${rzpResp.status}`),
              error: data?.error?.description || `Razorpay rejected test order (HTTP ${rzpResp.status}).`,
              mode: cfg.mode,
              source: cfg.source
            }, rzpResp.status === 401 ? 401 : 502);
          }
          await logPaymentEvent(db, {
            razorpayOrderId: data.id,
            eventType: 'admin_health_test_order',
            status: 'verified_ok',
            amountPaise: 100,
            userEmail: auth.email,
            meta: { mode: cfg.mode, source: cfg.source }
          });
          return jsonResponse({
            success: true,
            orderId: data.id,
            amountPaise: Number(data.amount || 100),
            currency: data.currency || 'INR',
            mode: cfg.mode,
            source: cfg.source,
            checkedAt: new Date().toISOString()
          });
        } catch (err: any) {
          return jsonResponse({ success: false, error: err?.message || 'Could not reach Razorpay API.' }, 502);
        }
      }

      if (pathname === '/api/admin/payment-diagnostics' && request.method === 'GET') {
        const auth = isStrictAdminRequest(request, env);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const cfg = await resolveWorkerRazorpayConfig(env, db);
        let events: any[] = [];
        try {
          const res = await db.prepare(`SELECT id, razorpay_order_id, razorpay_payment_id, event_type, status, amount_paise, currency, error_code, error_description, created_at FROM payment_events ORDER BY created_at DESC LIMIT 25`).all();
          events = res.results || [];
        } catch {}
        return jsonResponse({
          success: true,
          razorpayConfigured: Boolean(cfg.keyId && cfg.keySecret && cfg.mode !== 'unconfigured'),
          mode: cfg.mode,
          source: cfg.source,
          keyIdMasked: maskRazorpayKeyId(cfg.keyId),
          webhookConfigured: Boolean(cfg.webhookSecret),
          brevoConfigured: Boolean(env.BREVO_API_KEY),
          telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
          pipedreamConfigured: Boolean(cfg.pipedreamWebhookUrl),
          recentEvents: events
        });
      }

      // -------------------------------------------------------------
      // PARSER 2.0 / 3.0 AUTHORITATIVE D1 APIs
      // -------------------------------------------------------------
      if (pathname === '/api/parser2/jobs' && request.method === 'GET') {
        await hydrateParser2JobsIfEmpty(db);
        const { results } = await db.prepare(`SELECT * FROM parser2_jobs ORDER BY created_at DESC LIMIT 200`).all();
        const jobs = (results || []).map(mapJobRow).filter(Boolean);
        return jsonResponse({
          success: true,
          jobs,
          totalCount: jobs.length,
          filterCounts: {
            all: jobs.length,
            queued: jobs.filter((j: any) => j.status === 'queued' || j.status === 'uploaded').length,
            active: jobs.filter((j: any) => ['extracting', 'processing', 'ocr_in_progress', 'question_detection', 'question_extraction', 'structuring', 'figure_extraction', 'validation', 'validating', 'saving', 'verifying', 'paused'].includes(j.status)).length,
            completed: jobs.filter((j: any) => ['completed', 'review_required', 'published'].includes(j.status)).length,
            published: jobs.filter((j: any) => j.status === 'published').length,
            failed: jobs.filter((j: any) => j.status === 'failed').length
          }
        });
      }

      if (pathname === '/api/parser2/settings') {
        const row: any = await db.prepare(`SELECT value FROM store_config WHERE key = 'parser2_settings'`).first();
        let settings = row?.value ? JSON.parse(row.value) : await fetchR2Json('parser2/db/settings.json');
        if (!settings) {
          settings = {
            mistralOcrEnabled: true,
            geminiVerificationEnabled: true,
            geminiModel: 'gemini-4-hydrogen',
            ocrBatchSize: 4,
            retryCount: 3,
            pageLimit: 100,
            maxFileSizeMb: 50,
            figureDpi: 180,
            requireManualReviewForUncertain: true
          };
        }
        if (request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const patch: any = await request.json();
          const merged = { ...settings, ...patch };
          await db
            .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES ('parser2_settings', ?1, ?2)`)
            .bind(JSON.stringify(merged), new Date().toISOString())
            .run();
          return jsonResponse({ success: true, settings: merged });
        }
        return jsonResponse({
          success: true,
          settings,
          status: {
            mistralConfigured: Boolean(env.MISTRAL_API_KEY),
            geminiConfigured: Boolean(env.GEMINI_API_KEY),
            parserBackendConfigured: Boolean((env.PARSER_BACKEND_URL || '').trim())
          }
        });
      }

      const p2JobMatch = pathname.match(/^\/api\/parser2\/jobs\/([^/]+)(?:\/(.*))?$/);
      if (p2JobMatch) {
        const jobId = decodeURIComponent(p2JobMatch[1]);
        const subRoute = p2JobMatch[2] || '';

        await hydrateParser2JobsIfEmpty(db);

        // GET /api/parser2/jobs/:jobId/pages/:pageNumber/image -> R2 stream
        const pageImgMatch = subRoute.match(/^pages\/(\d+)\/image$/);
        if (pageImgMatch && request.method === 'GET') {
          const pNum = parseInt(pageImgMatch[1], 10);
          const blobs = await ensureJobBlobs(db, jobId);
          const pageMeta = (blobs.pages || []).find((p: any) => Number(p.pageNumber) === pNum);
          const key = pageMeta?.pageImageKey || `parser2/jobs/${jobId}/pages/page_${pNum}.png`;
          const upstream = await fetch(`${R2_FALLBACK_BASE}/${key.replace(/^\/+/, '')}`);
          if (upstream.ok) {
            const h = new Headers(upstream.headers);
            h.set('Access-Control-Allow-Origin', '*');
            h.set('Cache-Control', 'public, max-age=86400');
            return new Response(upstream.body, { status: 200, headers: h });
          }
          return jsonResponse({ success: false, error: 'Page image not found in R2' }, 404);
        }

        const jobRow: any = await db.prepare(`SELECT * FROM parser2_jobs WHERE id = ?`).bind(jobId).first();
        if (!jobRow && request.method !== 'DELETE') {
          const proxiedMissing = await proxyToParserBackend(request, url, env);
          if (proxiedMissing) return proxiedMissing;
          return jsonResponse({ success: false, error: 'Job not found' }, 404);
        }
        const job = mapJobRow(jobRow);

        if (!subRoute && request.method === 'GET') {
          const blobs = await ensureJobBlobs(db, jobId);
          return jsonResponse({
            success: true,
            job,
            pages: blobs.pages,
            logs: (blobs.logs || []).slice(-150),
            validationReport: blobs.validationReport,
            answerKeyCount: Object.keys(blobs.answerKeys || {}).length
          });
        }

        if (!subRoute && (request.method === 'PATCH' || request.method === 'PUT')) {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const body: any = await request.json().catch(() => ({}));
          const isHidden = Boolean(body.isHidden);
          const visibility = body.visibility === 'hidden' || isHidden ? 'hidden' : 'public';
          const now = new Date().toISOString();
          let existingData: any = {};
          if (jobRow?.data && typeof jobRow.data === 'string') {
            try { existingData = JSON.parse(jobRow.data); } catch {}
          }
          const updatedData = {
            ...existingData,
            isHidden,
            visibility,
            updatedAt: now
          };
          await db
            .prepare(`UPDATE parser2_jobs SET data = ?1, updated_at = ?2 WHERE id = ?3`)
            .bind(JSON.stringify(updatedData), now, jobId)
            .run();
          const refreshedRow: any = await db.prepare(`SELECT * FROM parser2_jobs WHERE id = ?`).bind(jobId).first();
          return jsonResponse({ success: true, job: mapJobRow(refreshedRow) });
        }

        if (!subRoute && request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          await db.prepare(`DELETE FROM parser2_jobs WHERE id = ?`).bind(jobId).run();
          await db.prepare(`DELETE FROM parser2_job_blobs WHERE job_id = ?`).bind(jobId).run();
          return jsonResponse({ success: true, deletedId: jobId });
        }

        if (subRoute === 'questions' && request.method === 'GET') {
          const blobs = await ensureJobBlobs(db, jobId);
          const active = (blobs.questions || []).filter((q: any) => !q.isDeleted);
          return jsonResponse({ success: true, questions: active });
        }

        const qUpdateMatch = subRoute.match(/^questions\/([^/]+)$/);
        if (qUpdateMatch && request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const questionId = decodeURIComponent(qUpdateMatch[1]);
          const patch: any = await request.json();
          const blobs = await ensureJobBlobs(db, jobId);
          const nextQs = (blobs.questions || []).map((q: any) =>
            q.id === questionId ? { ...q, ...patch, isManuallyEdited: true, updatedAt: new Date().toISOString() } : q
          );
          const updatedQ = nextQs.find((q: any) => q.id === questionId);
          await db
            .prepare(`UPDATE parser2_job_blobs SET questions_json = ?, updated_at = ? WHERE job_id = ?`)
            .bind(JSON.stringify(nextQs), new Date().toISOString(), jobId)
            .run();
          return jsonResponse({ success: true, question: updatedQ });
        }

        if (subRoute === 'figures' && request.method === 'GET') {
          const blobs = await ensureJobBlobs(db, jobId);
          return jsonResponse({ success: true, figures: blobs.figures || [] });
        }

        const figDeleteMatch = subRoute.match(/^questions\/([^/]+)\/figures\/([^/]+)$/);
        if (figDeleteMatch && request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const questionId = decodeURIComponent(figDeleteMatch[1]);
          const figureId = decodeURIComponent(figDeleteMatch[2]);
          const blobs = await ensureJobBlobs(db, jobId);
          const nextQs = (blobs.questions || []).map((q: any) => {
            if (q.id !== questionId) return q;
            const remaining = (q.figures || []).filter((f: any) => f.id !== figureId);
            const removed = (q.figures || []).find((f: any) => f.id === figureId);
            const nextPrimary =
              removed && q.figureUrl === removed.figureUrl
                ? remaining[0]?.figureUrl
                : remaining.length > 0
                ? q.figureUrl || remaining[0].figureUrl
                : undefined;
            return {
              ...q,
              figureUrl: nextPrimary,
              figures: remaining,
              figureAssetIds: remaining.map((f: any) => f.id),
              updatedAt: new Date().toISOString()
            };
          });
          const nextFigs = (blobs.figures || []).filter((f: any) => f.id !== figureId);
          await db
            .prepare(`UPDATE parser2_job_blobs SET questions_json = ?, figures_json = ?, updated_at = ? WHERE job_id = ?`)
            .bind(JSON.stringify(nextQs), JSON.stringify(nextFigs), new Date().toISOString(), jobId)
            .run();
          return jsonResponse({ success: true, question: nextQs.find((q: any) => q.id === questionId) });
        }

        const figPrimaryMatch = subRoute.match(/^questions\/([^/]+)\/figures\/([^/]+)\/primary$/);
        if (figPrimaryMatch && request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const questionId = decodeURIComponent(figPrimaryMatch[1]);
          const figureId = decodeURIComponent(figPrimaryMatch[2]);
          const blobs = await ensureJobBlobs(db, jobId);
          const nextQs = (blobs.questions || []).map((q: any) => {
            if (q.id !== questionId) return q;
            const target = (q.figures || []).find((f: any) => f.id === figureId);
            if (!target) return q;
            const reordered = [target, ...(q.figures || []).filter((f: any) => f.id !== figureId)];
            return {
              ...q,
              figureUrl: target.figureUrl,
              figures: reordered,
              figureAssetIds: reordered.map((f: any) => f.id),
              updatedAt: new Date().toISOString()
            };
          });
          await db
            .prepare(`UPDATE parser2_job_blobs SET questions_json = ?, updated_at = ? WHERE job_id = ?`)
            .bind(JSON.stringify(nextQs), new Date().toISOString(), jobId)
            .run();
          return jsonResponse({ success: true, question: nextQs.find((q: any) => q.id === questionId) });
        }

        if (subRoute === 'answer-key') {
          const blobs = await ensureJobBlobs(db, jobId);
          if (request.method === 'GET') {
            return jsonResponse({
              success: true,
              answerKeys: blobs.answerKeys || {},
              count: Object.keys(blobs.answerKeys || {}).length
            });
          }
          if (request.method === 'PUT') {
            const auth = isAdminAuthorized(request);
            if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
            const body: any = await request.json().catch(() => ({}));
            const now = new Date().toISOString();
            const nextKeys: Record<number, any> = body.replaceAll ? {} : { ...(blobs.answerKeys || {}) };
            for (const entry of body.entries || []) {
              const ans = String(entry.verifiedAnswer || '').trim().toUpperCase();
              if (entry.questionNumber > 0 && ['A', 'B', 'C', 'D'].includes(ans)) {
                nextKeys[entry.questionNumber] = {
                  questionNumber: Number(entry.questionNumber),
                  rawAnswer: ans,
                  verifiedAnswer: ans,
                  setCode: entry.setCode || body.setCode,
                  sourcePage: entry.sourcePage,
                  confidence: entry.confidence ?? 100,
                  sourceType: 'manual',
                  matchedAt: now
                };
              }
            }
            const nextQs = (blobs.questions || []).map((q: any) => {
              const k = nextKeys[q.questionNumber];
              if (!k) return q;
              return { ...q, correctAnswer: k.verifiedAnswer, importedAnswer: k.verifiedAnswer, answerStatus: 'matched', updatedAt: now };
            });
            await db
              .prepare(`UPDATE parser2_job_blobs SET answer_keys_json = ?, questions_json = ?, updated_at = ? WHERE job_id = ?`)
              .bind(JSON.stringify(nextKeys), JSON.stringify(nextQs), now, jobId)
              .run();
            await db
              .prepare(`UPDATE parser2_jobs SET has_answer_key = ?, updated_at = ? WHERE id = ?`)
              .bind(Object.keys(nextKeys).length > 0 ? 1 : 0, now, jobId)
              .run();
            return jsonResponse({ success: true, answerKeys: nextKeys, questions: nextQs });
          }
          if (request.method === 'DELETE') {
            const auth = isAdminAuthorized(request);
            if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
            const now = new Date().toISOString();
            const nextQs = (blobs.questions || []).map((q: any) => ({
              ...q,
              correctAnswer: undefined,
              importedAnswer: undefined,
              answerStatus: 'answer_missing',
              updatedAt: now
            }));
            await db
              .prepare(`UPDATE parser2_job_blobs SET answer_keys_json = ?, questions_json = ?, updated_at = ? WHERE job_id = ?`)
              .bind('{}', JSON.stringify(nextQs), now, jobId)
              .run();
            await db
              .prepare(`UPDATE parser2_jobs SET has_answer_key = 0, updated_at = ? WHERE id = ?`)
              .bind(now, jobId)
              .run();
            return jsonResponse({ success: true, answerKeys: {}, questions: nextQs });
          }
        }

        if (subRoute === 'validation' && request.method === 'GET') {
          const blobs = await ensureJobBlobs(db, jobId);
          return jsonResponse({ success: true, report: blobs.validationReport });
        }

        if (subRoute === 'logs' && request.method === 'GET') {
          const blobs = await ensureJobBlobs(db, jobId);
          return jsonResponse({ success: true, logs: (blobs.logs || []).slice(-150) });
        }

        if ((subRoute === 'publish' || subRoute === 'repair-publication') && request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const body: any = await request.json().catch(() => ({}));
          const blobs = await ensureJobBlobs(db, jobId);
          const activeQs = (blobs.questions || []).filter((q: any) => !q.isDeleted);
          if (activeQs.length === 0) {
            return jsonResponse({ success: false, error: 'Cannot publish test with 0 saved questions.' }, 400);
          }

          const targetTestId = String(body?.existingTestId || job.publishedTestId || `cbt-p2-${Date.now()}`);
          const now = new Date().toISOString();
          const effSubj = body?.subject || job.subject || 'Combined';
          const effChap = body?.chapter ?? job.chapter ?? '';
          const catIds = Array.isArray(body?.categoryIds) && body.categoryIds.length > 0
            ? body.categoryIds
            : [activeQs.length >= 180 ? 'full_syllabus' : effChap ? 'chapter_wise' : 'full_subject'];

          const mockQuestions = activeQs.map((q: any) => ({
            id: `q-${targetTestId}-${q.questionNumber}`,
            testId: targetTestId,
            questionNumber: q.questionNumber,
            subject: q.subject && q.subject !== 'Combined' ? q.subject : effSubj !== 'Combined' ? effSubj : 'Physics',
            chapter: q.chapter || effChap || 'NEET Section',
            questionText: q.questionText,
            options: q.options,
            correctAnswer: q.correctAnswer || 'A',
            explanation: q.explanation || '',
            figureUrl: q.figureUrl,
            figures: q.figures ? q.figures.map((f: any) => f.figureUrl) : q.figureUrl ? [q.figureUrl] : [],
            optionFigures: q.optionFigures,
            matchTable: q.matchTable,
            structuredTable: q.matchTable?.rows?.length ? undefined : q.structuredTable,
            sourcePageNumber: q.sourcePageNumber,
            sourcePageEnd: q.sourcePageEnd,
            sourcePages: q.sourcePages,
            sourcePageRange: q.sourcePageRange,
            pdfPageNumber: q.sourcePageNumber,
            pdfPageRange: q.sourcePageRange,
            hasFigure: Boolean(q.figureUrl)
          }));

          const testMeta = {
            id: targetTestId,
            testNumber: body?.testNumber || `Test P2-${Math.floor(100 + Math.random() * 899)}`,
            code: body?.code || `#P2-${Math.floor(10 + Math.random() * 89)}`,
            title: String(body?.title || job.testName || 'NEET Mock Test').trim(),
            shortDescription: body?.subtitle || `Verified NEET Mock Test (${mockQuestions.length} Questions)`,
            description: body?.description || `Verified NEET Mock Test (${mockQuestions.length} Questions)`,
            type: catIds[0] === 'full_syllabus' ? 'full_syllabus' : catIds[0] === 'chapter_wise' ? 'chapter_test' : 'subject_test',
            testTypeCategory: catIds[0],
            categoryIds: body?.isStandalone ? [] : catIds,
            isStandalone: Boolean(body?.isStandalone),
            visibility: body?.visibility || 'public',
            status: body?.visibility === 'draft' ? 'draft' : 'published',
            sourceJobId: job.id,
            subject: effSubj,
            subjects: effSubj === 'Combined' ? ['Physics', 'Chemistry', 'Biology'] : [effSubj],
            chapter: effChap,
            difficulty: body?.difficulty || 'Moderate',
            totalQuestions: mockQuestions.length,
            questionsCount: mockQuestions.length,
            durationMinutes: Number(body?.durationMinutes || (mockQuestions.length >= 180 ? 180 : 60)),
            maxMarks: mockQuestions.length * Number(body?.correctMarks || 4),
            totalMarks: mockQuestions.length * Number(body?.correctMarks || 4),
            correctMarks: Number(body?.correctMarks || 4),
            negativeMarks: Number(body?.negativeMarks ?? 1),
            isFree: body?.isFree !== undefined ? Boolean(body.isFree) : true,
            isPaid: body?.isFree === false,
            price: body?.isFree === false ? Number(body?.price || 0) : 0,
            createdAt: now,
            updatedAt: now
          };

          await db
            .prepare(
              `INSERT INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)
               ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`
            )
            .bind(testMeta.id, testMeta.title, JSON.stringify(testMeta), now)
            .run();

          await db
            .prepare(
              `INSERT INTO mock_questions (test_id, questions, count, updated_at) VALUES (?1, ?2, ?3, ?4)
               ON CONFLICT(test_id) DO UPDATE SET questions=?2, count=?3, updated_at=?4`
            )
            .bind(testMeta.id, JSON.stringify(mockQuestions), mockQuestions.length, now)
            .run();

          const nextJob = {
            ...job,
            status: 'published',
            publishedTestId: testMeta.id,
            totalQuestions: Math.max(job.totalQuestions || 0, activeQs.length),
            questionsDetected: Math.max(job.questionsDetected || 0, activeQs.length),
            questionsSaved: mockQuestions.length,
            savedVerified: true,
            currentStage: `Published to Student CBT (${testMeta.id})`,
            updatedAt: now
          };
          await upsertJobInD1(db, nextJob);
          await Promise.allSettled([
            putRtdbJson(`mock_tests/${encodeURIComponent(testMeta.id)}`, testMeta),
            putRtdbJson(`mock_questions/${encodeURIComponent(testMeta.id)}`, mockQuestions)
          ]);

          return jsonResponse({
            success: true,
            testId: testMeta.id,
            test: testMeta,
            job: nextJob,
            publicationVerification: {
              testId: testMeta.id,
              testTitle: testMeta.title,
              savedQuestionsCount: mockQuestions.length,
              verifiedQuestionsCount: activeQs.filter((q: any) => q.verificationStatus === 'verified').length,
              categoryIds: testMeta.categoryIds,
              visibility: testMeta.visibility,
              status: testMeta.status,
              dbSynced: true,
              d1Synced: true,
              verifiedAt: now
            },
            message: `Published "${testMeta.title}" with ${mockQuestions.length} verified questions.`
          });
        }
      }

      // -------------------------------------------------------------
      // MOCK TESTS, QUESTIONS, PURCHASES & CATEGORIES (/api/db/*, /api/d1/*, /api/test-categories*)
      // -------------------------------------------------------------
      if (pathname === '/api/d1/tests' || pathname === '/api/db/mock-tests') {
        if (request.method === 'GET') {
          const tests = await getAllTestsFromD1(db);
          return jsonResponse({ success: true, tests, count: tests.length });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const body: any = await request.json();
          const list = Array.isArray(body)
            ? body
            : Array.isArray(body?.tests)
              ? body.tests
              : body?.test && typeof body.test === 'object'
                ? [body.test]
                : body && typeof body === 'object' && body.id
                  ? [body]
                  : [];
          const isSingleObject = !Array.isArray(body) && !Array.isArray(body?.tests) && body && typeof body === 'object' && body.id;
          const deletedIds = await getDeletedTestIdsFromD1(db);
          let deletedIdsChanged = false;
          let savedCount = 0;
          const now = new Date().toISOString();
          for (const t of list) {
            if (!t?.id) continue;
            const tid = String(t.id).trim();
            // Skip tombstoned tests during bulk array syncs so stale browser tabs can never resurrect deleted tests
            if (!isSingleObject && deletedIds.has(tid)) continue;
            if (isSingleObject && deletedIds.has(tid)) {
              deletedIds.delete(tid);
              deletedIdsChanged = true;
            }
            const { questions: _, ...clean } = t;
            await db
              .prepare(
                `INSERT INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`
              )
              .bind(tid, clean.title || 'Untitled', JSON.stringify({ ...clean, id: tid, updatedAt: clean.updatedAt || now }), now)
              .run();
            savedCount++;
          }
          if (deletedIdsChanged) {
            await saveDeletedTestIdsToD1(db, deletedIds);
          }
          await purgeWorkerProductCache(url).catch(() => {});
          return jsonResponse({ success: true, savedCount, count: savedCount });
        }
        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const id = (url.searchParams.get('id') || '').trim();
          if (!id) return jsonResponse({ success: false, error: 'id required' }, 400);
          const deletedIds = await getDeletedTestIdsFromD1(db);
          deletedIds.add(id);
          await saveDeletedTestIdsToD1(db, deletedIds);
          await db.prepare(`DELETE FROM mock_tests WHERE id = ?`).bind(id).run();
          await db.prepare(`DELETE FROM mock_questions WHERE test_id = ?`).bind(id).run();
          // Safety: if this was the selected free trial test, auto-disable popup
          const ft = await getStoreConfigJson(db, 'free_trial_config');
          if (ft && ft.selectedTestId === id) {
            const disabled = {
              ...ft,
              enabled: false,
              autoDisabled: true,
              warning: `Previously selected free trial test ("${id}") was deleted. Popup automatically disabled.`,
              updatedAt: new Date().toISOString()
            };
            await setStoreConfigJson(db, 'free_trial_config', disabled).catch(() => {});
          }
          await purgeWorkerProductCache(url).catch(() => {});
          const checkRow = await db.prepare(`SELECT id FROM mock_tests WHERE id = ?`).bind(id).first();
          const remaining = await getAllTestsFromD1(db);
          return jsonResponse({ success: !checkRow, verifiedDeleted: !checkRow, deletedId: id, remainingCount: remaining.length });
        }
      }

      const mockTestByIdMatch = pathname.match(/^\/api\/(?:db\/mock-tests|d1\/tests)\/([^/]+)$/);
      if (mockTestByIdMatch && !pathname.endsWith('/categories')) {
        const testId = decodeURIComponent(mockTestByIdMatch[1]);
        if (request.method === 'GET') {
          const tests = await getAllTestsFromD1(db);
          const test = tests.find((t: any) => t.id === testId);
          if (!test) return jsonResponse({ success: false, error: 'Mock test not found' }, 404);
          return jsonResponse({ success: true, test });
        }
        if (request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const patch: any = await request.json().catch(() => ({}));
          const tests = await getAllTestsFromD1(db);
          const existing = tests.find((t: any) => t.id === testId);
          if (!existing) return jsonResponse({ success: false, error: 'Mock test not found' }, 404);
          const { questions: _, ...cleanPatch } = patch || {};
          const updated = { ...existing, ...cleanPatch, id: testId, updatedAt: new Date().toISOString() };
          await db
            .prepare(
              `INSERT INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)
               ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`
            )
            .bind(testId, updated.title || 'Untitled', JSON.stringify(updated), updated.updatedAt)
            .run();
          const deletedIds = await getDeletedTestIdsFromD1(db);
          if (deletedIds.has(testId)) {
            deletedIds.delete(testId);
            await saveDeletedTestIdsToD1(db, deletedIds);
          }
          await purgeWorkerProductCache(url).catch(() => {});
          // Re-check free trial safety if test was unpublished
          if (updated.status === 'draft' || updated.visibility === 'draft' || updated.visibility === 'unlisted') {
            await getFreeTrialStateFromD1(db);
          }
          return jsonResponse({ success: true, test: updated });
        }
        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const deletedIds = await getDeletedTestIdsFromD1(db);
          deletedIds.add(testId);
          await saveDeletedTestIdsToD1(db, deletedIds);
          await db.prepare(`DELETE FROM mock_tests WHERE id = ?`).bind(testId).run();
          await db.prepare(`DELETE FROM mock_questions WHERE test_id = ?`).bind(testId).run();
          const ft = await getStoreConfigJson(db, 'free_trial_config');
          if (ft && ft.selectedTestId === testId) {
            const disabled = {
              ...ft,
              enabled: false,
              autoDisabled: true,
              warning: `Previously selected free trial test ("${testId}") was deleted. Popup automatically disabled.`,
              updatedAt: new Date().toISOString()
            };
            await setStoreConfigJson(db, 'free_trial_config', disabled).catch(() => {});
          }
          await purgeWorkerProductCache(url).catch(() => {});
          const checkRow = await db.prepare(`SELECT id FROM mock_tests WHERE id = ?`).bind(testId).first();
          return jsonResponse({ success: !checkRow, deletedId: testId, verifiedDeleted: !checkRow });
        }
      }

      const singleQuestionEditMatch = pathname.match(/^\/api\/(?:db\/mock-questions|d1\/questions)\/([^/]+)\/(\d+)$/);
      if (singleQuestionEditMatch && request.method === 'PUT') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const testId = decodeURIComponent(singleQuestionEditMatch[1]);
        const qNum = Number(singleQuestionEditMatch[2]);
        const patch: any = await request.json().catch(() => null);
        if (!patch || typeof patch !== 'object') {
          return jsonResponse({ success: false, error: 'Invalid question payload' }, 400);
        }
        const questions = await getQuestionsForTestFromD1(db, testId);
        const idx = questions.findIndex((q: any) => Number(q?.questionNumber) === qNum);
        if (idx < 0) return jsonResponse({ success: false, error: `Question ${qNum} not found in test ${testId}` }, 404);
        const updatedQ = { ...questions[idx], ...patch, questionNumber: qNum };
        questions[idx] = updatedQ;
        const now = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO mock_questions (test_id, questions, count, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(test_id) DO UPDATE SET questions=?2, count=?3, updated_at=?4`
          )
          .bind(testId, JSON.stringify(questions), questions.length, now)
          .run();
        await putRtdbJson(`mock_questions/${encodeURIComponent(testId)}`, questions);
        return jsonResponse({ success: true, testId, questionNumber: qNum, question: updatedQ, count: questions.length });
      }

      const testCatAssignMatch = pathname.match(/^\/api\/db\/mock-tests\/([^/]+)\/categories$/);
      if (testCatAssignMatch && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const testId = decodeURIComponent(testCatAssignMatch[1]);
        const tests = await getAllTestsFromD1(db);
        const existing = tests.find((t: any) => t.id === testId);
        if (!existing) return jsonResponse({ success: false, error: 'Mock test not found' }, 404);
        const body: any = await request.json().catch(() => ({}));
        const cleanIds = Array.isArray(body.categoryIds) ? body.categoryIds.filter(Boolean) : existing.categoryIds || [];
        const isStandalone = typeof body.isStandalone === 'boolean' ? body.isStandalone : cleanIds.length === 0;
        const updated = {
          ...existing,
          ...(body.title ? { title: String(body.title).trim() } : {}),
          ...(body.subject !== undefined ? { subject: body.subject } : {}),
          ...(body.chapter !== undefined ? { chapter: body.chapter } : {}),
          ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
          categoryIds: isStandalone ? [] : Array.from(new Set(cleanIds)),
          isStandalone,
          testTypeCategory: isStandalone ? existing.testTypeCategory || 'full_syllabus' : cleanIds[0] || existing.testTypeCategory,
          updatedAt: new Date().toISOString()
        };
        await db
          .prepare(`INSERT OR REPLACE INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4)`)
          .bind(updated.id, updated.title || '', JSON.stringify(updated), updated.updatedAt)
          .run();
        await putRtdbJson(`mock_tests/${encodeURIComponent(testId)}`, updated);
        return jsonResponse({ success: true, test: updated });
      }

      if (pathname === '/api/d1/questions' || pathname === '/api/db/mock-questions') {
        if (request.method === 'GET') {
          const testId = url.searchParams.get('testId');
          if (!testId) {
            const { results } = await db.prepare(`SELECT test_id, questions FROM mock_questions`).all();
            const allQuestions: Record<string, any[]> = {};
            for (const r of results || []) {
              if (r.test_id && r.questions) {
                try { allQuestions[r.test_id] = JSON.parse(r.questions); } catch {}
              }
            }
            return jsonResponse({ success: true, allQuestions });
          }
          const questions = await getQuestionsForTestFromD1(db, testId);
          return jsonResponse({ success: true, testId, questions, count: questions.length });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const body: any = await request.json();
          const { testId, questions } = body || {};
          if (!testId || !Array.isArray(questions)) {
            return jsonResponse({ success: false, error: 'testId and questions array required' }, 400);
          }
          const now = new Date().toISOString();
          await db
            .prepare(
              `INSERT INTO mock_questions (test_id, questions, count, updated_at) VALUES (?1, ?2, ?3, ?4)
               ON CONFLICT(test_id) DO UPDATE SET questions=?2, count=?3, updated_at=?4`
            )
            .bind(testId, JSON.stringify(questions), questions.length, now)
            .run();
          return jsonResponse({ success: true, testId, count: questions.length });
        }
      }

      if (pathname === '/api/db/mock-purchases') {
        if (request.method === 'GET') {
          const { results } = await db.prepare(`SELECT data FROM mock_purchases ORDER BY purchased_at DESC`).all();
          const purchases = (results || []).map((r: any) => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
          return jsonResponse({ success: true, purchases });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required (student unlocks use verified /api/payment/verify)' }, 403);
          const p: any = await request.json();
          const id = p.id || `purch-${Date.now()}`;
          const now = new Date().toISOString();
          await db
            .prepare(`INSERT OR REPLACE INTO mock_purchases (id, user_id, user_email, test_id, data, purchased_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`)
            .bind(id, p.userId || '', String(p.userEmail || '').toLowerCase(), p.testId || '', JSON.stringify(p), p.purchasedAt || now)
            .run();
          return jsonResponse({ success: true });
        }
      }

      if (
        pathname === '/api/test-categories' ||
        pathname.startsWith('/api/test-categories/') ||
        pathname === '/api/db/test-categories'
      ) {
        const categories = await getCategoriesFromD1(db);
        const tests = await getAllTestsFromD1(db);

        if ((pathname === '/api/test-categories' || pathname === '/api/db/test-categories') && request.method === 'GET') {
          const enriched = categories.map((c: any) => ({
            ...c,
            testCount: tests.filter((t: any) => {
              if (t.visibility === 'draft' || t.status === 'draft' || t.visibility === 'unlisted') return false;
              const ids = Array.isArray(t.categoryIds) && t.categoryIds.length > 0 ? t.categoryIds : [t.testTypeCategory || 'full_syllabus'];
              return ids.includes(c.id);
            }).length
          }));
          return jsonResponse({ success: true, categories: enriched });
        }

        if (pathname === '/api/test-categories' && request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const body: any = await request.json();
          const name = String(body?.name || '').trim();
          if (!name) return jsonResponse({ success: false, error: 'Category name is required' }, 400);
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `cat_${Date.now()}`;
          const id = `cat-${slug}-${Date.now().toString(36)}`;
          const now = new Date().toISOString();
          const newCat = {
            id,
            slug: id,
            name,
            description: String(body?.description || '').trim(),
            bannerImageUrl: String(body?.bannerImageUrl || '').trim(),
            themePreset: body?.themePreset || 'indigo',
            displayOrder: Number(body?.displayOrder || categories.length + 1),
            isVisible: body?.isVisible !== false,
            isDefault: false,
            badgeText: String(body?.badgeText || 'Custom Series'),
            accentTags: Array.isArray(body?.accentTags) ? body.accentTags : ['NCERT Mapped'],
            ctaText: String(body?.ctaText || 'Open Category'),
            createdAt: now,
            updatedAt: now
          };
          await db
            .prepare(
              `INSERT INTO test_categories (id, slug, name, description, bannerImageUrl, themePreset, displayOrder, isVisible, isDefault, badgeText, accentTags, ctaText, createdAt, updatedAt)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?10, ?11, ?12, ?13)`
            )
            .bind(
              newCat.id, newCat.slug, newCat.name, newCat.description, newCat.bannerImageUrl,
              newCat.themePreset, newCat.displayOrder, newCat.isVisible ? 1 : 0,
              newCat.badgeText, JSON.stringify(newCat.accentTags), newCat.ctaText, now, now
            )
            .run();
          const next = normalizeCategories([...categories, newCat]);
          await putRtdbJson('test_categories', next);
          return jsonResponse({ success: true, category: newCat, categories: next }, 201);
        }

        const catId = decodeURIComponent(pathname.replace('/api/test-categories/', ''));
        if (request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const idx = categories.findIndex((c: any) => c.id === catId || c.slug === catId);
          if (idx < 0) return jsonResponse({ success: false, error: 'Category not found' }, 404);
          const patch: any = await request.json();
          const updated = { ...categories[idx], ...patch, isDefault: categories[idx].isDefault, updatedAt: new Date().toISOString() };
          await db
            .prepare(
              `INSERT OR REPLACE INTO test_categories (id, slug, name, description, bannerImageUrl, themePreset, displayOrder, isVisible, isDefault, badgeText, accentTags, ctaText, createdAt, updatedAt)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
            )
            .bind(
              updated.id, updated.slug || updated.id, updated.name, updated.description || '',
              updated.bannerImageUrl || '', updated.themePreset || 'indigo', Number(updated.displayOrder || 1),
              updated.isVisible !== false ? 1 : 0, updated.isDefault ? 1 : 0, updated.badgeText || '',
              JSON.stringify(updated.accentTags || []), updated.ctaText || 'Explore Tests',
              updated.createdAt || new Date().toISOString(), updated.updatedAt
            )
            .run();
          categories[idx] = updated;
          await putRtdbJson('test_categories', categories);
          return jsonResponse({ success: true, category: updated, categories });
        }

        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const target = categories.find((c: any) => c.id === catId || c.slug === catId);
          if (!target) return jsonResponse({ success: false, error: 'Category not found' }, 404);
          if (target.isDefault) return jsonResponse({ success: false, error: 'Cannot delete default category' }, 403);
          await db.prepare(`DELETE FROM test_categories WHERE id = ?`).bind(target.id).run();
          const next = categories.filter((c: any) => c.id !== target.id);
          await putRtdbJson('test_categories', next);
          return jsonResponse({ success: true, deletedCategoryId: target.id, categories: next });
        }
      }

      // -------------------------------------------------------------
      // LEADERBOARD ROUTES
      // -------------------------------------------------------------
      if (pathname === '/api/leaderboard/submit' && request.method === 'POST') {
        const att: any = await request.json();
        const id = att.id || `att-${Date.now()}`;
        await db
          .prepare(`INSERT OR REPLACE INTO mock_test_attempts (id, test_id, user_email, score, data, submitted_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`)
          .bind(id, att.testId || '', String(att.userEmail || '').toLowerCase(), Number(att.score || 0), JSON.stringify(att), att.submittedAt || new Date().toISOString())
          .run();
        return jsonResponse({ success: true, id });
      }

      if (pathname === '/api/leaderboard' && request.method === 'GET') {
        const testId = url.searchParams.get('testId');
        const { results } = testId && testId !== 'all'
          ? await db.prepare(`SELECT data FROM mock_test_attempts WHERE test_id = ? ORDER BY score DESC LIMIT 100`).bind(testId).all()
          : await db.prepare(`SELECT data FROM mock_test_attempts ORDER BY score DESC LIMIT 200`).all();
        const entries = (results || []).map((r: any) => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
        return jsonResponse({ success: true, leaderboard: entries });
      }

      // -------------------------------------------------------------
      // LEGACY D1 SYNC + STATUS
      // -------------------------------------------------------------
      if (pathname === '/api/d1/sync' && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required for D1 sync' }, 403);
        const body: any = await request.json();
        const now = new Date().toISOString();
        let syncedItems = 0;
        if (Array.isArray(body.tests)) {
          for (const t of body.tests) {
            if (!t?.id) continue;
            const { questions: _, ...cleanTest } = t;
            await db
              .prepare(`INSERT INTO mock_tests (id, title, data, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET title=?2, data=?3, updated_at=?4`)
              .bind(cleanTest.id, cleanTest.title || '', JSON.stringify(cleanTest), now)
              .run();
            syncedItems++;
          }
        }
        if (body.testQuestions && typeof body.testQuestions === 'object') {
          for (const [testId, qs] of Object.entries(body.testQuestions)) {
            if (Array.isArray(qs)) {
              await db
                .prepare(`INSERT INTO mock_questions (test_id, questions, count, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(test_id) DO UPDATE SET questions=?2, count=?3, updated_at=?4`)
                .bind(testId, JSON.stringify(qs), qs.length, now)
                .run();
              syncedItems++;
            }
          }
        }
        return jsonResponse({ success: true, syncedItems, timestamp: now });
      }

      if (pathname === '/api/db/d1-status' && request.method === 'GET') {
        const [jobsCnt, testsCnt, prods]: any[] = await Promise.all([
          db.prepare(`SELECT COUNT(*) AS cnt FROM parser2_jobs`).first(),
          db.prepare(`SELECT COUNT(*) AS cnt FROM mock_tests`).first(),
          getAllProductsFromD1(db, false)
        ]);
        const publicProducts = prods.filter(isProductPubliclyVisible).length;
        return jsonResponse({
          success: true,
          databaseName: 'neetmbbsdoctorsstore',
          databaseId: 'daf5a141-af4a-4db6-b10d-ac3bbab28b72',
          isD1Configured: true,
          d1Connected: true,
          hasR2Bucket: Boolean(env.R2_BUCKET),
          r2Bucket: 'ncertify',
          totalParserJobs: Number(jobsCnt?.cnt || 0),
          totalMockTests: Number(testsCnt?.cnt || 0),
          totalProducts: prods.length,
          publicProducts
        });
      }

      // -------------------------------------------------------------
      // AUTHORITATIVE D1 PRODUCT ENDPOINTS (GET / POST / PUT / DELETE)
      // Single source of truth: production Cloudflare D1 + safe R2 cleanup
      // -------------------------------------------------------------
      const productByIdMatch = pathname.match(/^\/api\/(?:d1|db)\/products\/([^/]+)$/);
      if (productByIdMatch) {
        const productId = decodeURIComponent(productByIdMatch[1]).trim();
        if (!productId) {
          return jsonResponse({ success: false, error: 'Product ID is required' }, 400);
        }

        if (request.method === 'GET') {
          const allProducts = await getAllProductsFromD1(db, true);
          const found = allProducts.find((p: any) => p.id === productId);
          if (!found) {
            return jsonResponse({ success: false, error: 'Product not found' }, 404);
          }
          return jsonResponse({ success: true, product: found, source: 'cloudflare_d1' });
        }

        if (request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const patch: any = await request.json().catch(() => null);
          if (!patch || typeof patch !== 'object') {
            return jsonResponse({ success: false, error: 'Invalid product update payload' }, 400);
          }

          const allBefore = await getAllProductsFromD1(db, false);
          const existing = allBefore.find((p: any) => p.id === productId);
          if (!existing) {
            return jsonResponse({ success: false, error: `Product "${productId}" not found in production D1` }, 404);
          }

          const now = new Date().toISOString();
          const updatedProduct = {
            ...existing,
            ...patch,
            id: productId,
            updatedAt: now
          };

          await upsertProductInD1(db, updatedProduct, now);
          await setStoreConfigJson(db, 'products_d1_initialized', true);

          // Verify write persisted in D1
          const verifyRow: any = await db.prepare(`SELECT * FROM products WHERE id = ?1`).bind(productId).first();
          if (!verifyRow) {
            return jsonResponse({ success: false, error: 'Database verification failed after product update' }, 500);
          }

          const allAfter = await getAllProductsFromD1(db, false);
          const oldKeys = collectProductR2Keys(existing);
          const newKeysSet = new Set(collectProductR2Keys(updatedProduct));
          const replacedKeys = oldKeys.filter(k => !newKeysSet.has(k));
          const r2Cleanup = await deleteUnreferencedR2Keys(env, db, replacedKeys, allAfter);

          await Promise.allSettled([
            putRtdbJson(`products/${encodeURIComponent(productId)}`, updatedProduct),
            purgeWorkerProductCache(url)
          ]);

          const publicCount = allAfter.filter(isProductPubliclyVisible).length;
          return jsonResponse({
            success: true,
            verified: true,
            product: parseD1ProductRow(verifyRow) || updatedProduct,
            products: allAfter,
            count: allAfter.length,
            totalCount: allAfter.length,
            publicCount,
            ...r2Cleanup
          });
        }

        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);

          const existingRow: any = await db.prepare(`SELECT * FROM products WHERE id = ?1`).bind(productId).first();
          const existingProduct = existingRow ? parseD1ProductRow(existingRow) : null;
          const candidateR2Keys = existingProduct ? collectProductR2Keys(existingProduct) : [];

          // Permanently delete record from production D1
          await db.prepare(`DELETE FROM products WHERE id = ?1`).bind(productId).run();

          // Verify deletion succeeded in D1
          const stillExists: any = await db.prepare(`SELECT id FROM products WHERE id = ?1`).bind(productId).first();
          if (stillExists) {
            return jsonResponse({
              success: false,
              verifiedDeleted: false,
              error: `Failed to delete product "${productId}": record still exists in D1 database.`
            }, 500);
          }

          // Record persistent tombstone & mark D1 initialized so RTDB can never resurrect it
          const deletedIds = await getDeletedProductIdsFromD1(db);
          deletedIds.add(productId);
          await Promise.all([
            saveDeletedProductIdsToD1(db, deletedIds),
            setStoreConfigJson(db, 'products_d1_initialized', true)
          ]);

          const remainingProducts = await getAllProductsFromD1(db, false);
          const r2Cleanup = await deleteUnreferencedR2Keys(env, db, candidateR2Keys, remainingProducts);

          // Also remove matching entries from legacy Firebase RTDB (both keyed and array-indexed)
          await Promise.allSettled([
            deleteProductFromFirebaseRtdb(productId),
            purgeWorkerProductCache(url)
          ]);

          const publicCount = remainingProducts.filter(isProductPubliclyVisible).length;
          return jsonResponse({
            success: true,
            deletedId: productId,
            existedInD1: Boolean(existingRow),
            verifiedDeleted: true,
            products: remainingProducts,
            count: remainingProducts.length,
            totalCount: remainingProducts.length,
            publicCount,
            ...r2Cleanup,
            timestamp: new Date().toISOString()
          });
        }
      }

      if (pathname === '/api/d1/products' || pathname === '/api/db/products') {
        if (request.method === 'GET') {
          const scope = String(url.searchParams.get('scope') || '').toLowerCase();
          const allProducts = await getAllProductsFromD1(db, true);
          const publicProducts = allProducts.filter(isProductPubliclyVisible);
          const products = scope === 'public' ? publicProducts : allProducts;
          return jsonResponse({
            success: true,
            products,
            count: products.length,
            totalCount: allProducts.length,
            publicCount: publicProducts.length,
            source: 'cloudflare_d1',
            databaseId: 'daf5a141-af4a-4db6-b10d-ac3bbab28b72',
            timestamp: new Date().toISOString()
          });
        }

        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const body: any = await request.json().catch(() => null);
          if (!body || typeof body !== 'object') {
            return jsonResponse({ success: false, error: 'Invalid product payload' }, 400);
          }

          const prods = Array.isArray(body)
            ? body
            : Array.isArray(body.products)
            ? body.products
            : body.product
            ? [body.product]
            : [body];

          const now = new Date().toISOString();
          const deletedIds = await getDeletedProductIdsFromD1(db);
          const savedIds: string[] = [];
          let lastSavedProduct: any = null;

          for (const rawP of prods) {
            if (!rawP || typeof rawP !== 'object' || !rawP.title) continue;
            const p = {
              ...rawP,
              id: String(rawP.id || `${rawP.type || 'item'}-${Date.now()}`).trim(),
              createdAt: rawP.createdAt || now,
              updatedAt: now
            };
            await upsertProductInD1(db, p, now);
            deletedIds.delete(p.id);
            savedIds.push(p.id);
            lastSavedProduct = p;
          }

          if (savedIds.length === 0) {
            return jsonResponse({ success: false, error: 'No valid product provided (title required)' }, 400);
          }

          await Promise.all([
            saveDeletedProductIdsToD1(db, deletedIds),
            setStoreConfigJson(db, 'products_d1_initialized', true)
          ]);

          // Verify saved records actually exist in D1
          const allAfter = await getAllProductsFromD1(db, false);
          const allAfterIds = new Set(allAfter.map((p: any) => p.id));
          const missingIds = savedIds.filter(id => !allAfterIds.has(id));
          if (missingIds.length > 0) {
            return jsonResponse({
              success: false,
              verified: false,
              error: `Database verification failed for product ID(s): ${missingIds.join(', ')}`
            }, 500);
          }

          const rtdbWrites = savedIds
            .map(id => allAfter.find((p: any) => p.id === id))
            .filter(Boolean)
            .map((p: any) => putRtdbJson(`products/${encodeURIComponent(p.id)}`, p));
          await Promise.allSettled([...rtdbWrites, purgeWorkerProductCache(url)]);

          const publicCount = allAfter.filter(isProductPubliclyVisible).length;
          return jsonResponse({
            success: true,
            verified: true,
            saved: savedIds.length,
            product: lastSavedProduct ? (allAfter.find((p: any) => p.id === lastSavedProduct.id) || lastSavedProduct) : undefined,
            products: allAfter,
            count: allAfter.length,
            totalCount: allAfter.length,
            publicCount,
            timestamp: now
          });
        }

        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const id = String(url.searchParams.get('id') || '').trim();
          if (!id) return jsonResponse({ success: false, error: 'Product id query param required' }, 400);

          const existingRow: any = await db.prepare(`SELECT * FROM products WHERE id = ?1`).bind(id).first();
          const candidateR2Keys = existingRow ? collectProductR2Keys(parseD1ProductRow(existingRow)) : [];

          await db.prepare(`DELETE FROM products WHERE id = ?1`).bind(id).run();
          const stillExists: any = await db.prepare(`SELECT id FROM products WHERE id = ?1`).bind(id).first();
          if (stillExists) {
            return jsonResponse({ success: false, verifiedDeleted: false, error: `Failed to delete product "${id}" from D1.` }, 500);
          }

          const deletedIds = await getDeletedProductIdsFromD1(db);
          deletedIds.add(id);
          await Promise.all([
            saveDeletedProductIdsToD1(db, deletedIds),
            setStoreConfigJson(db, 'products_d1_initialized', true)
          ]);

          const remainingProducts = await getAllProductsFromD1(db, false);
          const r2Cleanup = await deleteUnreferencedR2Keys(env, db, candidateR2Keys, remainingProducts);

          await Promise.allSettled([
            deleteProductFromFirebaseRtdb(id),
            purgeWorkerProductCache(url)
          ]);

          return jsonResponse({
            success: true,
            deletedId: id,
            verifiedDeleted: true,
            products: remainingProducts,
            count: remainingProducts.length,
            totalCount: remainingProducts.length,
            publicCount: remainingProducts.filter(isProductPubliclyVisible).length,
            ...r2Cleanup
          });
        }
      }

      if (pathname === '/api/db/orders') {
        if (request.method === 'GET') {
          const { results } = await db.prepare(`SELECT * FROM orders`).all();
          const orders = (results || []).map(parseD1GenericRow).filter(Boolean);
          orders.sort((a: any, b: any) => {
            const tA = a.orderDate ? new Date(a.orderDate).getTime() : 0;
            const tB = b.orderDate ? new Date(b.orderDate).getTime() : 0;
            return tB - tA;
          });
          return jsonResponse({ success: true, orders, count: orders.length });
        }
        if (request.method === 'POST') {
          const o: any = await request.json();
          if (o?.id) {
            const cols = await getTableCols(db, 'orders');
            const now = new Date().toISOString();
            if (cols.has('userEmail') && cols.has('items')) {
              await db
                .prepare(
                  `INSERT INTO orders (id, userId, userEmail, userName, items, totalAmount, paymentId, razorpayOrderId, paymentStatus, shippingAddress, status, orderDate, invoiceNumber, notes)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
                   ON CONFLICT(id) DO UPDATE SET
                     status=?11, paymentStatus=?9, paymentId=?7, notes=?14, items=?5, totalAmount=?6`
                )
                .bind(
                  o.id, o.userId || '', o.userEmail || o.customerEmail || '', o.userName || o.customerName || '',
                  JSON.stringify(o.items || []), Number(o.totalAmount || 0), o.paymentId || '', o.razorpayOrderId || '',
                  o.paymentStatus || '', JSON.stringify(o.shippingAddress || {}), o.status || 'new',
                  o.orderDate || now, o.invoiceNumber || '', o.notes || ''
                )
                .run();
              if (cols.has('data')) {
                await db.prepare(`UPDATE orders SET data = ?1, updated_at = ?2 WHERE id = ?3`).bind(JSON.stringify(o), now, o.id).run().catch(() => {});
              }
            } else {
              await db
                .prepare(`INSERT OR REPLACE INTO orders (id, data, updated_at) VALUES (?1, ?2, ?3)`)
                .bind(o.id, JSON.stringify(o), now)
                .run();
            }
          }
          return jsonResponse({ success: true });
        }
      }

      const orderStatusMatch = pathname.match(/^\/api\/db\/orders\/([^/]+)\/status$/);
      if (orderStatusMatch && request.method === 'PUT') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(orderStatusMatch[1]);
        const body: any = await request.json().catch(() => ({}));
        const status = String(body.status || '').trim();
        if (!status) return jsonResponse({ success: false, error: 'status required' }, 400);
        const row: any = await db.prepare(`SELECT * FROM orders WHERE id = ?`).bind(id).first();
        if (!row) return jsonResponse({ success: false, error: 'Order not found' }, 404);
        const existing = parseD1GenericRow(row) || { id };
        const updated = { ...existing, status, ...(body.notes !== undefined ? { notes: body.notes } : {}), updatedAt: new Date().toISOString() };
        const cols = await getTableCols(db, 'orders');
        if (cols.has('status')) {
          await db.prepare(`UPDATE orders SET status = ?1 WHERE id = ?2`).bind(status, id).run();
        }
        if (cols.has('data')) {
          await db.prepare(`UPDATE orders SET data = ?1, updated_at = ?2 WHERE id = ?3`).bind(JSON.stringify(updated), updated.updatedAt, id).run();
        }
        await putRtdbJson(`orders/${encodeURIComponent(id)}`, updated);
        return jsonResponse({ success: true, order: updated });
      }

      if (pathname === '/api/db/orders/batch-delete' && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const body: any = await request.json().catch(() => ({}));
        const ids = Array.isArray(body?.ids) ? body.ids.filter(Boolean) : [];
        for (const id of ids) {
          await db.prepare(`DELETE FROM orders WHERE id = ?`).bind(String(id)).run();
          await deleteRtdbJson(`orders/${encodeURIComponent(String(id))}`);
        }
        return jsonResponse({ success: true, deletedCount: ids.length });
      }

      const orderDeleteMatch = pathname.match(/^\/api\/db\/orders\/([^/]+)$/);
      if (orderDeleteMatch && request.method === 'DELETE') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(orderDeleteMatch[1]);
        await db.prepare(`DELETE FROM orders WHERE id = ?`).bind(id).run();
        await deleteRtdbJson(`orders/${encodeURIComponent(id)}`);
        return jsonResponse({ success: true, deletedId: id });
      }

      if (pathname === '/api/db/banners') {
        if (request.method === 'GET') {
          const { results } = await db.prepare(`SELECT * FROM banners`).all();
          const banners = (results || []).map(parseD1GenericRow).filter(Boolean);
          return jsonResponse({ success: true, banners, count: banners.length });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const b: any = await request.json().catch(() => null);
          if (!b?.id) return jsonResponse({ success: false, error: 'Banner id required' }, 400);
          const now = new Date().toISOString();
          await db.prepare(`INSERT OR REPLACE INTO banners (id, data, updated_at) VALUES (?1, ?2, ?3)`).bind(b.id, JSON.stringify(b), now).run();
          await putRtdbJson(`banners/${encodeURIComponent(b.id)}`, b);
          return jsonResponse({ success: true, banner: b });
        }
      }

      const bannerDeleteMatch = pathname.match(/^\/api\/db\/banners\/([^/]+)$/);
      if (bannerDeleteMatch && request.method === 'DELETE') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(bannerDeleteMatch[1]);
        await db.prepare(`DELETE FROM banners WHERE id = ?`).bind(id).run();
        await deleteRtdbJson(`banners/${encodeURIComponent(id)}`);
        return jsonResponse({ success: true, deletedId: id });
      }

      if (pathname === '/api/coupons') {
        if (request.method === 'GET') {
          const { results } = await db.prepare(`SELECT * FROM coupons`).all();
          const coupons = (results || []).map(parseD1GenericRow).filter(Boolean);
          return jsonResponse({ success: true, coupons, count: coupons.length });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const c: any = await request.json().catch(() => null);
          const code = String(c?.code || '').trim().toUpperCase();
          if (!code) return jsonResponse({ success: false, error: 'Coupon code required' }, 400);
          const now = new Date().toISOString();
          const payload = { ...c, id: c.id || code, code, active: c.active !== false, updatedAt: now };
          await db.prepare(`INSERT OR REPLACE INTO coupons (code, data, updated_at) VALUES (?1, ?2, ?3)`).bind(code, JSON.stringify(payload), now).run();
          await putRtdbJson(`coupons/${encodeURIComponent(code)}`, payload);
          return jsonResponse({ success: true, coupon: payload });
        }
      }

      const couponIdMatch = pathname.match(/^\/api\/coupons\/([^/]+)$/);
      if (couponIdMatch && request.method === 'DELETE') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(couponIdMatch[1]);
        await db.prepare(`DELETE FROM coupons WHERE code = ?1 OR code = ?2`).bind(id, id.toUpperCase()).run();
        await deleteRtdbJson(`coupons/${encodeURIComponent(id.toUpperCase())}`);
        return jsonResponse({ success: true, deletedId: id });
      }

      if (pathname === '/api/coupons/validate' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const code = String(body?.code || '').trim().toUpperCase();
        const orderAmount = Number(body?.orderAmount ?? body?.amount ?? 0);
        const { results } = await db.prepare(`SELECT * FROM coupons`).all();
        const coupons = (results || []).map(parseD1GenericRow).filter(Boolean);
        const found = coupons.find((c: any) => String(c?.code || '').toUpperCase() === code);
        if (!found || found.active === false) {
          return jsonResponse({ success: false, valid: false, error: 'Invalid or inactive coupon code.' }, 404);
        }
        if (found.expiryDate && new Date(found.expiryDate).getTime() < Date.now()) {
          return jsonResponse({ success: false, valid: false, error: 'This coupon has expired.' }, 400);
        }
        if (found.minAmount && orderAmount < Number(found.minAmount)) {
          return jsonResponse({ success: false, valid: false, error: `Minimum order ₹${found.minAmount} required.` }, 400);
        }
        let discountAmount = found.discountType === 'percentage'
          ? Math.round((orderAmount * Number(found.discountValue || 0)) / 100)
          : Number(found.discountValue || 0);
        if (found.maxDiscount && discountAmount > Number(found.maxDiscount)) {
          discountAmount = Number(found.maxDiscount);
        }
        discountAmount = Math.max(0, Math.min(discountAmount, orderAmount));
        return jsonResponse({ success: true, valid: true, coupon: found, discountAmount, finalAmount: orderAmount - discountAmount });
      }

      if (pathname === '/api/reviews') {
        if (request.method === 'GET') {
          const { results } = await db.prepare(`SELECT * FROM reviews`).all();
          const reviews = (results || []).map(parseD1GenericRow).filter(Boolean);
          return jsonResponse({ success: true, reviews, count: reviews.length });
        }
        if (request.method === 'POST') {
          const r: any = await request.json().catch(() => null);
          if (!r || !r.comment) return jsonResponse({ success: false, error: 'Review comment required' }, 400);
          const id = r.id || `rev-${Date.now()}`;
          const now = new Date().toISOString();
          const payload = { ...r, id, createdAt: r.createdAt || now, updatedAt: now };
          await db.prepare(`INSERT OR REPLACE INTO reviews (id, product_id, data, updated_at) VALUES (?1, ?2, ?3, ?4)`).bind(id, r.productId || 'general', JSON.stringify(payload), now).run();
          await putRtdbJson(`reviews/${encodeURIComponent(id)}`, payload);
          return jsonResponse({ success: true, review: payload });
        }
      }

      const reviewIdMatch = pathname.match(/^\/api\/reviews\/([^/]+)$/);
      if (reviewIdMatch) {
        const id = decodeURIComponent(reviewIdMatch[1]);
        if (request.method === 'PUT') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const patch: any = await request.json().catch(() => ({}));
          const row: any = await db.prepare(`SELECT * FROM reviews WHERE id = ?`).bind(id).first();
          const existing = row ? (parseD1GenericRow(row) || { id }) : { id };
          const updated = { ...existing, ...patch, id, updatedAt: new Date().toISOString() };
          await db.prepare(`INSERT OR REPLACE INTO reviews (id, product_id, data, updated_at) VALUES (?1, ?2, ?3, ?4)`).bind(id, updated.productId || 'general', JSON.stringify(updated), updated.updatedAt).run();
          return jsonResponse({ success: true, review: updated });
        }
        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          await db.prepare(`DELETE FROM reviews WHERE id = ?`).bind(id).run();
          await deleteRtdbJson(`reviews/${encodeURIComponent(id)}`);
          return jsonResponse({ success: true, deletedId: id });
        }
      }

      // -------------------------------------------------------------
      // SUPPORT MESSAGES (/api/db/support)
      // -------------------------------------------------------------
      if (pathname === '/api/db/support') {
        if (request.method === 'GET') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const { results } = await db.prepare(`SELECT * FROM support_messages ORDER BY created_at DESC`).all();
          const messages = (results || []).map(parseD1GenericRow).filter(Boolean);
          return jsonResponse({ success: true, messages, count: messages.length });
        }
        if (request.method === 'POST') {
          const m: any = await request.json().catch(() => null);
          if (!m || !m.message) return jsonResponse({ success: false, error: 'Message content required' }, 400);
          const id = m.id || `sup-${Date.now()}`;
          const now = new Date().toISOString();
          const payload = { ...m, id, status: m.status || 'unread', createdAt: m.createdAt || now };
          await db.prepare(`INSERT OR REPLACE INTO support_messages (id, status, data, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)`).bind(id, payload.status, JSON.stringify(payload), payload.createdAt, now).run();
          await putRtdbJson(`support_messages/${encodeURIComponent(id)}`, payload);
          return jsonResponse({ success: true, message: payload });
        }
      }

      const supportStatusMatch = pathname.match(/^\/api\/db\/support\/([^/]+)\/status$/);
      if (supportStatusMatch && request.method === 'PUT') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(supportStatusMatch[1]);
        const body: any = await request.json().catch(() => ({}));
        const row: any = await db.prepare(`SELECT * FROM support_messages WHERE id = ?`).bind(id).first();
        if (!row) return jsonResponse({ success: false, error: 'Support message not found' }, 404);
        const updated = { ...(parseD1GenericRow(row) || { id }), status: body.status || 'read', updatedAt: new Date().toISOString() };
        await db.prepare(`UPDATE support_messages SET status=?1, data=?2, updated_at=?3 WHERE id=?4`).bind(updated.status, JSON.stringify(updated), updated.updatedAt, id).run();
        return jsonResponse({ success: true, message: updated });
      }

      const supportDelMatch = pathname.match(/^\/api\/db\/support\/([^/]+)$/);
      if (supportDelMatch && request.method === 'DELETE') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const id = decodeURIComponent(supportDelMatch[1]);
        await db.prepare(`DELETE FROM support_messages WHERE id = ?`).bind(id).run();
        await deleteRtdbJson(`support_messages/${encodeURIComponent(id)}`);
        return jsonResponse({ success: true, deletedId: id });
      }

      // -------------------------------------------------------------
      // USERS (/api/db/users, /api/user/sync-profile)
      // -------------------------------------------------------------
      if (pathname === '/api/db/users' && request.method === 'GET') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const { results } = await db.prepare(`SELECT * FROM users`).all();
        const users = (results || []).map(parseD1GenericRow).filter(Boolean).map((u: any) => {
          const { passwordHash: _ph, password: _p, ...safe } = u;
          return safe;
        });
        return jsonResponse({ success: true, users, count: users.length });
      }

      if (pathname === '/api/user/sync-profile' && request.method === 'POST') {
        const u: any = await request.json().catch(() => null);
        if (!u?.email) return jsonResponse({ success: false, error: 'email required' }, 400);
        const email = String(u.email).toLowerCase().trim();
        const id = String(u.uid || u.id || email);
        const now = new Date().toISOString();
        const safeProfile = {
          uid: id,
          email,
          displayName: String(u.displayName || u.name || email.split('@')[0]),
          photoURL: u.photoURL || u.avatarUrl || '',
          phoneNumber: u.phoneNumber || '',
          role: ADMIN_EMAILS.has(email) ? 'admin' : 'user',
          createdAt: u.createdAt || now,
          updatedAt: now
        };
        await db.prepare(`INSERT OR REPLACE INTO users (id, email, data, updated_at) VALUES (?1, ?2, ?3, ?4)`).bind(id, email, JSON.stringify(safeProfile), now).run();
        return jsonResponse({ success: true, user: safeProfile });
      }

      // -------------------------------------------------------------
      // NATIVE CLOUDFLARE R2 UPLOAD & SAFE DELETE
      // -------------------------------------------------------------
      if ((pathname === '/api/upload' || pathname === '/api/r2/upload' || pathname === '/api/r2/upload-base64') && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required for file uploads' }, 403);
        if (!env.R2_BUCKET) {
          return jsonResponse({ success: false, error: 'Cloudflare R2_BUCKET binding ("ncertify") is not configured on this Worker.' }, 503);
        }

        const allowedMimes = new Set([
          'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
          'application/pdf'
        ]);
        const ct = (request.headers.get('content-type') || '').toLowerCase();
        let fileBytes: Uint8Array | null = null;
        let filename = `upload-${Date.now()}`;
        let contentType = 'image/jpeg';
        let folder = 'uploads';

        if (ct.includes('multipart/form-data')) {
          const form = await request.formData();
          const f = form.get('file') as any;
          folder = sanitizeUploadSegment(String(form.get('folder') || 'uploads'), 'uploads');
          if (!f || typeof f.arrayBuffer !== 'function') {
            return jsonResponse({ success: false, error: 'Missing file in upload request.' }, 400);
          }
          filename = sanitizeUploadSegment(f.name || filename, filename);
          contentType = String(f.type || 'application/octet-stream').toLowerCase();
          fileBytes = new Uint8Array(await f.arrayBuffer());
        } else {
          const body: any = await request.json().catch(() => null);
          if (!body) return jsonResponse({ success: false, error: 'Invalid upload request body.' }, 400);
          folder = sanitizeUploadSegment(String(body.folder || 'uploads'), 'uploads');
          filename = sanitizeUploadSegment(String(body.filename || filename), filename);
          contentType = String(body.contentType || 'image/jpeg').toLowerCase();
          const rawB64 = String(body.base64Data || body.image || body.file || '');
          const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/, '');
          if (!cleanB64) return jsonResponse({ success: false, error: 'File data or base64Data is required.' }, 400);
          const bin = atob(cleanB64);
          fileBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) fileBytes[i] = bin.charCodeAt(i);
        }

        if (!fileBytes || fileBytes.length === 0) {
          return jsonResponse({ success: false, error: 'Uploaded file is empty.' }, 400);
        }
        if (!allowedMimes.has(contentType)) {
          return jsonResponse({ success: false, error: `Unsupported file type "${contentType}". Allowed: JPG, PNG, WebP, GIF, PDF.` }, 400);
        }
        const maxBytes = contentType === 'application/pdf' ? 40 * 1024 * 1024 : 8 * 1024 * 1024;
        if (fileBytes.length > maxBytes) {
          return jsonResponse({ success: false, error: `File too large (${(fileBytes.length / 1024 / 1024).toFixed(1)} MB). Max allowed is ${contentType === 'application/pdf' ? '40 MB' : '8 MB'}.` }, 400);
        }

        const safeKey = `${folder}/${Date.now()}-${filename}`;
        await env.R2_BUCKET.put(safeKey, fileBytes, {
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable'
          }
        });

        const proxyUrl = `/api/r2/file/${safeKey}`;
        return jsonResponse({
          success: true,
          key: safeKey,
          url: proxyUrl,
          publicUrl: proxyUrl,
          size: fileBytes.length,
          contentType,
          storage: 'cloudflare_r2',
          message: 'Uploaded to Cloudflare R2 successfully'
        });
      }

      if (pathname === '/api/r2/delete' && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
        const body: any = await request.json().catch(() => ({}));
        const key = extractR2KeyFromUrl(body?.url || body?.key || '');
        if (!key) return jsonResponse({ success: false, error: 'Valid R2 file URL or key required' }, 400);

        const allProds = await getAllProductsFromD1(db, false);
        const ftCfg = await getStoreConfigJson(db, 'free_trial_config').catch(() => null);
        const ftKey = ftCfg?.bannerImageUrl ? extractR2KeyFromUrl(ftCfg.bannerImageUrl) : null;
        if (ftKey && ftKey === key) {
          return jsonResponse({ success: true, deleted: false, skippedShared: true, deletedR2Keys: [], skippedSharedR2Keys: [key] });
        }
        const cleanup = await deleteUnreferencedR2Keys(env, db, [key], allProds);
        return jsonResponse({
          success: !cleanup.r2CleanupError,
          deleted: cleanup.deletedR2Keys.length > 0,
          skippedShared: cleanup.skippedSharedR2Keys.length > 0,
          ...cleanup
        });
      }

      // -------------------------------------------------------------
      // SEO & GOOGLE SEARCH CONSOLE CONFIG
      // -------------------------------------------------------------
      if (pathname === '/api/seo-config') {
        if (request.method === 'GET') {
          const stored = await getStoreConfigJson(db, 'seo_config');
          return jsonResponse({
            success: true,
            config: { ...DEFAULT_SEO_WORKER_CONFIG, ...(stored && typeof stored === 'object' ? stored : {}) }
          });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const body: any = await request.json().catch(() => null);
          if (!body || typeof body !== 'object') return jsonResponse({ success: false, error: 'Invalid SEO config payload' }, 400);
          const saved = {
            gscVerificationCode: extractSafeGscToken(body.gscVerificationCode || ''),
            defaultTitle: String(body.defaultTitle || DEFAULT_SEO_WORKER_CONFIG.defaultTitle).trim().slice(0, 100),
            defaultDescription: String(body.defaultDescription || DEFAULT_SEO_WORKER_CONFIG.defaultDescription).trim().slice(0, 220),
            defaultOgImage: String(body.defaultOgImage || DEFAULT_SEO_WORKER_CONFIG.defaultOgImage).trim().slice(0, 400),
            pages: sanitizeSeoPagesMap(body.pages),
            updatedAt: new Date().toISOString(),
            updatedBy: auth.email || 'admin'
          };
          await setStoreConfigJson(db, 'seo_config', saved);
          await putRtdbJson('config/seo_config', saved).catch(() => {});
          await purgeWorkerProductCache(url).catch(() => {});
          return jsonResponse({ success: true, config: saved });
        }
      }

      // -------------------------------------------------------------
      // REAL D1 & R2 READ/WRITE/DELETE HEALTH PROBE (Admin Only)
      // -------------------------------------------------------------
      if (pathname === '/api/db/health-probe' && request.method === 'POST') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);

        const started = Date.now();
        let d1Ok = false;
        let d1Error: string | null = null;
        let d1LatencyMs = 0;
        const probeKey = `__health_probe_${Date.now()}`;
        try {
          const t0 = Date.now();
          await setStoreConfigJson(db, probeKey, { ok: true, at: new Date().toISOString() });
          const readBack = await getStoreConfigJson(db, probeKey);
          await db.prepare(`DELETE FROM store_config WHERE key = ?1`).bind(probeKey).run();
          d1Ok = Boolean(readBack?.ok);
          d1LatencyMs = Date.now() - t0;
        } catch (err: any) {
          d1Error = err?.message || String(err);
        }

        let r2Ok = false;
        let r2Error: string | null = null;
        let r2LatencyMs = 0;
        if (!env.R2_BUCKET) {
          r2Error = 'R2_BUCKET binding is missing';
        } else {
          const r2Key = `_health_checks/${probeKey}.txt`;
          try {
            const t1 = Date.now();
            await env.R2_BUCKET.put(r2Key, 'ok', { httpMetadata: { contentType: 'text/plain' } });
            const obj = await env.R2_BUCKET.get(r2Key);
            const txt = obj ? await obj.text() : '';
            await env.R2_BUCKET.delete(r2Key);
            r2Ok = txt === 'ok';
            r2LatencyMs = Date.now() - t1;
          } catch (err: any) {
            r2Error = err?.message || String(err);
          }
        }

        return jsonResponse({
          success: d1Ok && r2Ok,
          d1: { ok: d1Ok, latencyMs: d1LatencyMs, error: d1Error },
          r2: { ok: r2Ok, latencyMs: r2LatencyMs, error: r2Error },
          totalMs: Date.now() - started,
          timestamp: new Date().toISOString()
        });
      }

      // -------------------------------------------------------------
      // FREE TRIAL TEST PROMOTIONAL POPUP + BACKEND AUTHORIZATION
      // -------------------------------------------------------------
      if (pathname === '/api/free-trial') {
        if (request.method === 'GET') {
          const state = await getFreeTrialStateFromD1(db);
          return jsonResponse({ success: true, ...state });
        }
        if (request.method === 'DELETE') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const cleared = {
            ...DEFAULT_FREE_TRIAL_WORKER_CONFIG,
            enabled: false,
            selectedTestId: null,
            bannerImageUrl: '',
            bannerObjectPosition: '50% 50%',
            autoDisabled: false,
            warning: null,
            status: 'DISABLED',
            updatedAt: new Date().toISOString(),
            updatedBy: auth.email || 'admin'
          };
          await setStoreConfigJson(db, 'free_trial_config', cleared);
          await putRtdbJson('config/free_trial_config', cleared).catch(() => {});
          return jsonResponse({ success: true, config: cleared, test: null, available: false, status: 'DISABLED', warning: null });
        }
        if (request.method === 'POST') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized: admin access required' }, 403);
          const body: any = await request.json().catch(() => null);
          if (!body || typeof body !== 'object') {
            return jsonResponse({ success: false, error: 'Invalid free trial configuration' }, 400);
          }

          const rawBanner = String(body.bannerImageUrl || '').trim();
          if (rawBanner.startsWith('blob:') || rawBanner.startsWith('data:')) {
            return jsonResponse({
              success: false,
              error: 'Temporary browser blob or base64 image URLs cannot be saved. Upload the image to Cloudflare R2 first.'
            }, 400);
          }

          const selectedTestId = body.selectedTestId ? String(body.selectedTestId).trim() : null;
          let enabled = Boolean(body.enabled);
          let warning: string | null = null;
          let autoDisabled = false;

          if (enabled && !selectedTestId) {
            enabled = false;
            autoDisabled = true;
            warning = 'Select a published mock test before enabling the Free Trial popup.';
          } else if (selectedTestId) {
            const tests = await getAllTestsFromD1(db);
            const t = tests.find((x: any) => x.id === selectedTestId);
            if (!t) {
              enabled = false;
              autoDisabled = true;
              warning = `Selected test ("${selectedTestId}") does not exist in production D1. Popup kept disabled.`;
            } else if (t.status === 'draft' || t.visibility === 'draft' || t.visibility === 'unlisted') {
              enabled = false;
              autoDisabled = true;
              warning = `Selected test ("${t.title}") is unpublished/unlisted. Publish it first before enabling the Free Trial popup.`;
            } else {
              const qs = await getQuestionsForTestFromD1(db, t.id);
              if (qs.length === 0) {
                enabled = false;
                autoDisabled = true;
                warning = `Selected test ("${t.title}") has 0 questions. Add questions before enabling the Free Trial popup.`;
              }
            }
          }

          const allowedFreq = new Set([
            'always',
            'every_visit',
            'once_per_session',
            'once_per_day',
            'twice_per_24h',
            'once_ever',
            'custom'
          ]);
          const allowedPolicy = new Set(['unlimited', 'once_per_user', 'once_per_day']);
          const now = new Date().toISOString();
          const parsedMaxShows = Math.max(1, Math.min(50, Math.floor(Number(body.maxShowsPer24h) || 3)));
          const savedConfig = {
            ...DEFAULT_FREE_TRIAL_WORKER_CONFIG,
            enabled,
            selectedTestId,
            promoTitle: String(body.promoTitle || DEFAULT_FREE_TRIAL_WORKER_CONFIG.promoTitle).slice(0, 120),
            promoDescription: String(body.promoDescription || DEFAULT_FREE_TRIAL_WORKER_CONFIG.promoDescription).slice(0, 400),
            badgeLabel: String(body.badgeLabel || DEFAULT_FREE_TRIAL_WORKER_CONFIG.badgeLabel).slice(0, 40),
            ctaText: String(body.ctaText || DEFAULT_FREE_TRIAL_WORKER_CONFIG.ctaText).slice(0, 50),
            bannerImageUrl: rawBanner.slice(0, 500),
            bannerObjectPosition: String(body.bannerObjectPosition || '50% 50%').replace(/[^0-9%.\s]/g, '').trim() || '50% 50%',
            durationOverrideMinutes: body.durationOverrideMinutes ? Math.max(5, Math.min(360, Number(body.durationOverrideMinutes))) : null,
            frequency: allowedFreq.has(body.frequency) ? body.frequency : 'once_per_session',
            maxShowsPer24h: parsedMaxShows,
            attemptPolicy: allowedPolicy.has(body.attemptPolicy) ? body.attemptPolicy : 'unlimited',
            autoDisabled,
            warning,
            updatedAt: now,
            updatedBy: auth.email || 'admin'
          };
          await setStoreConfigJson(db, 'free_trial_config', savedConfig);
          await putRtdbJson('config/free_trial_config', savedConfig).catch(() => {});
          const refreshed = await getFreeTrialStateFromD1(db);
          return jsonResponse({ success: true, ...refreshed });
        }
      }

      if (pathname === '/api/free-trial/authorize' && request.method === 'POST') {
        const body: any = await request.json().catch(() => ({}));
        const requestedTestId = String(body?.testId || '').trim();
        const userId = String(body?.userId || 'guest-trial-user').trim();
        const userEmail = String(body?.userEmail || '').toLowerCase().trim();
        const userName = String(body?.userName || 'NEET Aspirant').trim();

        const state = await getFreeTrialStateFromD1(db);
        if (!state.config.enabled || !state.config.selectedTestId || !state.available || !state.test) {
          return jsonResponse({
            success: false,
            authorized: false,
            error: state.warning || 'Free trial test is currently unavailable.'
          }, 403);
        }

        // Strict backend authorization: URL testId tampering CANNOT unlock any other paid test!
        if (requestedTestId !== state.config.selectedTestId) {
          return jsonResponse({
            success: false,
            authorized: false,
            error: 'Unauthorized: This test is not the active free trial test.'
          }, 403);
        }

        // Enforce admin-configured attempt policy
        const policy = state.config.attemptPolicy || 'unlimited';
        if (policy !== 'unlimited') {
          const { results } = await db
            .prepare(`SELECT status, submitted_at, started_at, user_id, user_email FROM free_trial_attempts WHERE test_id = ?1`)
            .bind(requestedTestId)
            .all();
          const matching = (results || []).filter((r: any) => {
            const matchEmail = userEmail && String(r.user_email || '').toLowerCase() === userEmail;
            const matchUid = userId && userId !== 'guest-trial-user' && r.user_id === userId;
            return matchEmail || matchUid;
          });
          const submitted = matching.filter((r: any) => r.status === 'submitted' || r.status === 'timed_out');
          if (policy === 'once_per_user' && submitted.length > 0) {
            return jsonResponse({
              success: false,
              authorized: false,
              alreadyAttempted: true,
              error: 'You have already completed this free trial test. Explore our full mock test series to practice more!'
            }, 403);
          }
          if (policy === 'once_per_day') {
            const today = new Date().toISOString().slice(0, 10);
            const doneToday = submitted.some((r: any) => String(r.submitted_at || r.started_at || '').slice(0, 10) === today);
            if (doneToday) {
              return jsonResponse({
                success: false,
                authorized: false,
                alreadyAttempted: true,
                error: 'Daily limit reached for this free trial test. Please come back tomorrow!'
              }, 403);
            }
          }
        }

        const trialAttemptId = `trial-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const now = new Date().toISOString();
        const attemptRecord = {
          id: trialAttemptId,
          testId: state.test.id,
          testTitle: state.test.title,
          userId,
          userEmail,
          userName,
          startedAt: now,
          status: 'in_progress'
        };
        await db
          .prepare(
            `INSERT INTO free_trial_attempts (id, test_id, user_id, user_email, status, score, data, started_at, submitted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7, NULL)`
          )
          .bind(trialAttemptId, state.test.id, userId, userEmail, 'in_progress', JSON.stringify(attemptRecord), now)
          .run();

        const durationOverride = state.config.durationOverrideMinutes ? Number(state.config.durationOverrideMinutes) : null;
        return jsonResponse({
          success: true,
          authorized: true,
          trialAttemptId,
          durationOverrideMinutes: durationOverride,
          test: {
            ...state.test,
            durationMinutes: durationOverride || state.test.durationMinutes || 180
          }
        });
      }

      if (pathname === '/api/free-trial/attempts') {
        if (request.method === 'GET') {
          const auth = isAdminAuthorized(request);
          if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
          const testId = url.searchParams.get('testId');
          const { results } = testId
            ? await db.prepare(`SELECT data FROM free_trial_attempts WHERE test_id = ?1 ORDER BY started_at DESC LIMIT 200`).bind(testId).all()
            : await db.prepare(`SELECT data FROM free_trial_attempts ORDER BY started_at DESC LIMIT 200`).all();
          const attempts = (results || []).map((r: any) => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
          return jsonResponse({ success: true, attempts, count: attempts.length });
        }
        if (request.method === 'POST') {
          const att: any = await request.json().catch(() => null);
          if (!att?.id || !att?.testId) {
            return jsonResponse({ success: false, error: 'id and testId required' }, 400);
          }
          // Ensure recorded testId matches active free trial (or already started session ID)
          const existingRow: any = await db.prepare(`SELECT id, test_id, data FROM free_trial_attempts WHERE id = ?1`).bind(att.id).first();
          if (!existingRow) {
            const state = await getFreeTrialStateFromD1(db);
            if (att.testId !== state.config.selectedTestId) {
              return jsonResponse({ success: false, error: 'Unauthorized trial attempt record' }, 403);
            }
          }
          const now = new Date().toISOString();
          const merged = {
            ...(existingRow?.data ? (() => { try { return JSON.parse(existingRow.data); } catch { return {}; } })() : {}),
            ...att,
            submittedAt: att.submittedAt || (att.status !== 'in_progress' ? now : undefined)
          };
          await db
            .prepare(
              `INSERT OR REPLACE INTO free_trial_attempts (id, test_id, user_id, user_email, status, score, data, started_at, submitted_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
            )
            .bind(
              merged.id,
              merged.testId,
              merged.userId || 'guest-trial-user',
              String(merged.userEmail || '').toLowerCase(),
              merged.status || 'submitted',
              merged.score !== undefined ? Number(merged.score) : null,
              JSON.stringify(merged),
              merged.startedAt || now,
              merged.submittedAt || null
            )
            .run();
          return jsonResponse({ success: true, attempt: merged });
        }
      }

      // -------------------------------------------------------------
      // COMPLETE DATABASE & STORAGE AUDIT (ADMIN ONLY)
      // -------------------------------------------------------------
      if (pathname === '/api/db/audit' && request.method === 'GET') {
        const auth = isAdminAuthorized(request);
        if (!auth.ok) return jsonResponse({ success: false, error: 'Unauthorized' }, 403);
        const safeCount = async (table: string): Promise<number> => {
          try {
            const row: any = await db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).first();
            return Number(row?.cnt || 0);
          } catch {
            return -1;
          }
        };
        const [
          productsTotal, mockTestsTotal, mockQuestionsRows, categoriesTotal,
          ordersTotal, usersTotal, bannersTotal, couponsTotal, reviewsTotal,
          supportTotal, mockPurchasesTotal, paidAttemptsTotal, trialAttemptsTotal, parserJobsTotal, paymentEventsTotal
        ] = await Promise.all([
          safeCount('products'),
          safeCount('mock_tests'),
          safeCount('mock_questions'),
          safeCount('test_categories'),
          safeCount('orders'),
          safeCount('users'),
          safeCount('banners'),
          safeCount('coupons'),
          safeCount('reviews'),
          safeCount('support_messages'),
          safeCount('mock_purchases'),
          safeCount('mock_test_attempts'),
          safeCount('free_trial_attempts'),
          safeCount('parser2_jobs'),
          safeCount('payment_events')
        ]);
        const productsList = await getAllProductsFromD1(db, false);
        const testsList = await getAllTestsFromD1(db);
        const freeTrial = await getFreeTrialStateFromD1(db);
        return jsonResponse({
          success: true,
          platform: 'cloudflare_workers',
          databaseName: 'neetmbbsdoctorsstore',
          databaseId: 'daf5a141-af4a-4db6-b10d-ac3bbab28b72',
          hasR2Bucket: Boolean(env.R2_BUCKET),
          r2Bucket: 'ncertify',
          modules: {
            products: { total: productsTotal, public: productsList.filter(isProductPubliclyVisible).length },
            books: { total: productsList.filter((p: any) => p.type === 'book').length },
            pdfs: { total: productsList.filter((p: any) => p.type === 'pdf').length },
            mockTests: {
              total: mockTestsTotal,
              published: testsList.filter((t: any) => t.status === 'published' && t.visibility !== 'draft' && t.visibility !== 'unlisted').length
            },
            mockQuestionsTables: { rows: mockQuestionsRows },
            testCategories: { total: categoriesTotal },
            orders: { total: ordersTotal },
            users: { total: usersTotal },
            banners: { total: bannersTotal },
            coupons: { total: couponsTotal },
            reviews: { total: reviewsTotal },
            supportMessages: { total: supportTotal },
            mockPurchases: { total: mockPurchasesTotal },
            paymentEvents: { total: paymentEventsTotal },
            paidAttempts: { total: paidAttemptsTotal },
            freeTrialAttempts: { total: trialAttemptsTotal },
            parser2Jobs: { total: parserJobsTotal }
          },
          freeTrial: {
            enabled: freeTrial.config.enabled,
            available: freeTrial.available,
            selectedTestId: freeTrial.config.selectedTestId,
            warning: freeTrial.warning
          },
          timestamp: new Date().toISOString()
        });
      }

      // -------------------------------------------------------------
      // STORE CONFIG (Visibility Toggles, Simple PDF Layout, Contacts)
      // -------------------------------------------------------------
      if (pathname === '/api/db/store-config' || pathname === '/api/db/config') {
        if (request.method === 'GET') {
          const row: any = await db
            .prepare(`SELECT value FROM store_config WHERE key = ?1`)
            .bind('store_settings')
            .first();
          let config: any = null;
          if (row?.value) {
            try { config = JSON.parse(row.value); } catch {}
          }
          if (!config) {
            const rtdbCfg = await fetchJsonSafe(`${FIREBASE_RTDB_BASE}/config/store_settings.json`);
            if (rtdbCfg && typeof rtdbCfg === 'object') config = rtdbCfg;
          }
          return jsonResponse({ success: true, config });
        }
        if (request.method === 'POST') {
          const body: any = await request.json();
          if (!body || typeof body !== 'object') {
            return jsonResponse({ success: false, error: 'Invalid store config payload' }, 400);
          }
          const existingRow: any = await db
            .prepare(`SELECT value FROM store_config WHERE key = ?1`)
            .bind('store_settings')
            .first();
          let existing: any = {};
          if (existingRow?.value) {
            try { existing = JSON.parse(existingRow.value) || {}; } catch {}
          }
          const merged = { ...existing, ...body };
          const now = new Date().toISOString();
          await db
            .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES (?1, ?2, ?3)`)
            .bind('store_settings', JSON.stringify(merged), now)
            .run();
          await putRtdbJson('config/store_settings', merged);
          return jsonResponse({ success: true, config: merged });
        }
      }

      // -------------------------------------------------------------
      // ADMIN ERROR REPORTS (Auto-Reported CBT & Runtime Issues)
      // -------------------------------------------------------------
      if (pathname === '/api/admin/error-reports') {
        if (request.method === 'GET') {
          const row: any = await db
            .prepare(`SELECT value FROM store_config WHERE key = ?1`)
            .bind('site_error_reports')
            .first();
          let reports: any[] = [];
          if (row?.value) {
            try {
              const parsed = JSON.parse(row.value);
              if (Array.isArray(parsed)) reports = parsed;
            } catch {}
          }
          if (reports.length === 0) {
            const rtdbReports = await fetchJsonSafe(`${FIREBASE_RTDB_BASE}/config/error_reports.json`);
            if (Array.isArray(rtdbReports)) reports = rtdbReports.filter(Boolean);
          }
          return jsonResponse({ success: true, reports });
        }
        if (request.method === 'POST') {
          const body: any = await request.json();
          if (!body || typeof body !== 'object') {
            return jsonResponse({ success: false, error: 'Invalid error report payload' }, 400);
          }
          const row: any = await db
            .prepare(`SELECT value FROM store_config WHERE key = ?1`)
            .bind('site_error_reports')
            .first();
          let existing: any[] = [];
          if (row?.value) {
            try {
              const parsed = JSON.parse(row.value);
              if (Array.isArray(parsed)) existing = parsed;
            } catch {}
          }
          const report = {
            id: String(body.id || `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 80),
            category: String(body.category || body.type || 'runtime_crash').slice(0, 40),
            title: String(body.title || 'Site Error').slice(0, 160),
            message: String(body.message || 'Unexpected error').slice(0, 600),
            details: body.details ? String(body.details).slice(0, 1500) : undefined,
            testId: body.testId ? String(body.testId).slice(0, 100) : undefined,
            testTitle: body.testTitle ? String(body.testTitle).slice(0, 160) : undefined,
            screen: body.screen ? String(body.screen).slice(0, 200) : undefined,
            url: body.url ? String(body.url).slice(0, 300) : undefined,
            userEmail: body.userEmail ? String(body.userEmail).slice(0, 120) : undefined,
            timestamp: String(body.timestamp || new Date().toISOString()).slice(0, 50),
            resolved: Boolean(body.resolved)
          };
          const next = [report, ...existing.filter((r: any) => r?.id !== report.id)].slice(0, 50);
          const now = new Date().toISOString();
          await db
            .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES (?1, ?2, ?3)`)
            .bind('site_error_reports', JSON.stringify(next), now)
            .run();
          await putRtdbJson('config/error_reports', next);
          return jsonResponse({ success: true, report, total: next.length });
        }
        if (request.method === 'DELETE') {
          const now = new Date().toISOString();
          await db
            .prepare(`INSERT OR REPLACE INTO store_config (key, value, updated_at) VALUES (?1, ?2, ?3)`)
            .bind('site_error_reports', '[]', now)
            .run();
          await putRtdbJson('config/error_reports', []);
          return jsonResponse({ success: true, reports: [] });
        }
      }

      // Forward Node.js-only Parser 2.0/3.0 routes (multipart PDF upload, recrop, re-extract,
      // manual import, figure upload, pause/resume/retry) to the configured Node.js parser backend
      if (pathname.startsWith('/api/parser2/')) {
        const proxied = await proxyToParserBackend(request, url, env);
        if (proxied) return proxied;

        return jsonResponse({
          success: false,
          error: `Endpoint ${request.method} ${pathname} requires the Node.js background parser service. Set PARSER_BACKEND_URL in Cloudflare Worker Variables (pointing to your Cloud Run / Render / Railway Node server) and redeploy, or upload PDFs from your Node/Cloud Run admin URL (shared Cloudflare D1 & R2 sync automatically).`
        }, 404);
      }

      // Unimplemented route on Worker returns explicit JSON error rather than HTML
      return jsonResponse({
        success: false,
        error: `Endpoint ${request.method} ${pathname} requires the Node.js background parser service or is not yet enabled on Cloudflare Workers.`
      }, 404);
      } catch (apiErr: any) {
        console.error('Worker API error:', request.method, pathname, apiErr);
        return jsonResponse({
          success: false,
          error: `Worker API error on ${request.method} ${pathname}: ${apiErr?.message || String(apiErr)}`
        }, 500);
      }
    }

    // Fallback: Serve SPA index.html with route-level SSR SEO & optional GSC verification meta tag
    if (env.ASSETS) {
      const assetReq = new Request(new URL('/index.html', url.origin), { method: 'GET' });
      const res = await env.ASSETS.fetch(assetReq);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('text/html')) {
        return env.ASSETS.fetch(request);
      }

      let seoDefaults = { ...DEFAULT_SEO_WORKER_CONFIG };
      try {
        if (env.DB) {
          await ensureD1Tables(env.DB);
          const storedSeo = await getStoreConfigJson(env.DB, 'seo_config');
          if (storedSeo && typeof storedSeo === 'object') {
            seoDefaults = { ...seoDefaults, ...storedSeo };
          }
        }
      } catch {}

      const seo = await getSsrRouteSeo(url, seoDefaults, env.DB);
      let html = await res.text();
      html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(seo.title)}</title>`);
      html = html.replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${escapeHtmlAttr(seo.description)}" />`
      );
      html = html.replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="robots" content="${escapeHtmlAttr(seo.robots)}" />`
      );
      html = html.replace(
        /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${escapeHtmlAttr(seo.canonical)}" />`
      );
      html = html.replace(
        /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:type" content="${escapeHtmlAttr(seo.ogType || 'website')}" />`
      );
      html = html.replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`
      );
      html = html.replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`
      );
      html = html.replace(
        /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:url" content="${escapeHtmlAttr(seo.canonical)}" />`
      );
      html = html.replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
      );
      html = html.replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`
      );
      html = html.replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`
      );
      html = html.replace(
        /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
      );

      // Never inject plain-text SEO HTML into #root (it flashes visibly before React mounts).
      // Instead, keep the branded #app-boot-loader inside #root and update only <noscript id="seo-noscript">
      // with route-specific semantic content for non-JS clients.
      const isNoIndexRoute = seo.robots.startsWith('noindex');
      const noscriptInner = isNoIndexRoute
        ? `<div style="max-width:720px;margin:24px auto;padding:24px;background:#ffffff;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;border-radius:12px;border:1px solid #e2e8f0;">
        <h1>${escapeHtmlAttr(seo.noscriptHeading || seo.title)}</h1>
        <p>${escapeHtmlAttr(seo.description)} Please enable JavaScript to continue.</p>
      </div>`
        : `<div style="max-width:720px;margin:24px auto;padding:24px;background:#ffffff;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;border-radius:12px;border:1px solid #e2e8f0;">
        <h1>${escapeHtmlAttr(seo.noscriptHeading || seo.title)}</h1>
        <p>${escapeHtmlAttr(seo.description)}</p>
        <nav aria-label="Main navigation">
          <ul>
            <li><a href="/">Home</a> – Online NEET preparation portal.</li>
            <li><a href="/mock-tests">Mock Tests</a> – Chapter-wise, subject-wise and full syllabus NEET CBT mock tests.</li>
            <li><a href="/courses">Courses</a> – Structured NEET Class 11 and Class 12 online courses.</li>
            <li><a href="/study-materials">Study Materials &amp; PDFs</a> – NCERT PDF notes, short notes and revision materials.</li>
            <li><a href="/products">Physical Books</a> – Printed NEET books and question banks.</li>
            <li><a href="/login">Login</a> – Student login and registration.</li>
            <li><a href="/about">About Us</a> – Learn about NEET MBBS Doctors.</li>
            <li><a href="/contact">Contact Us</a> – Direct helpline and student support.</li>
            <li><a href="/notifications">Notifications</a> – Announcements and new test releases.</li>
            <li><a href="/updates">Latest Updates</a> – Recently added tests, notes and books.</li>
          </ul>
        </nav>
      </div>`;
      const noscriptBlock = `<noscript id="seo-noscript">\n      ${noscriptInner}\n    </noscript>`;
      if (/<noscript\s+id="seo-noscript">[\s\S]*?<\/noscript>/i.test(html)) {
        html = html.replace(/<noscript\s+id="seo-noscript">[\s\S]*?<\/noscript>/i, noscriptBlock);
      }

      const safeGsc = extractSafeGscToken(seoDefaults.gscVerificationCode || '');
      if (safeGsc && !html.includes('name="google-site-verification"')) {
        html = html.replace(
          '</head>',
          `    <meta name="google-site-verification" content="${escapeHtmlAttr(safeGsc)}" />\n  </head>`
        );
      }

      if (!seo.robots.startsWith('noindex')) {
        const graph: any[] = [
          {
            '@type': 'WebSite',
            '@id': `${CANONICAL_ORIGIN}/#website`,
            url: `${CANONICAL_ORIGIN}/`,
            name: 'NEET MBBS Doctors',
            alternateName: 'neetmbbsdoctors',
            inLanguage: 'en-IN',
            description: seoDefaults.defaultDescription
          },
          {
            '@type': 'Organization',
            '@id': `${CANONICAL_ORIGIN}/#organization`,
            name: 'NEET MBBS Doctors',
            alternateName: 'neetmbbsdoctors',
            url: `${CANONICAL_ORIGIN}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${CANONICAL_ORIGIN}/favicon-512x512.png`,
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
        if (seo.breadcrumb) {
          graph.push({
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_ORIGIN}/` },
              { '@type': 'ListItem', position: 2, name: seo.breadcrumb, item: seo.canonical }
            ]
          });
        }
        if (Array.isArray(seo.extraGraph) && seo.extraGraph.length > 0) {
          graph.push(...seo.extraGraph);
        }
        const ld = { '@context': 'https://schema.org', '@graph': graph };
        html = html.replace(
          /<script\s+type="application\/ld\+json"\s+id="dynamic-seo-jsonld">[\s\S]*?<\/script>/i,
          `<script type="application/ld+json" id="dynamic-seo-jsonld">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`
        );
      }

      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        }
      });
    }

    return new Response('Static assets binding not found', { status: 500 });
  }
};
