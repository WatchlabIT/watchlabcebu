// Default to same-origin /api so requests flow through Vercel/Cloudflare proxy
// instead of exposing the origin backend URL directly in client bundles.
const ENV_URL = import.meta.env.VITE_API_URL;
const RAW_API_URL = (ENV_URL && ENV_URL.trim() !== '') ? ENV_URL.trim() : '';
const API_BASE = RAW_API_URL ? `${RAW_API_URL.replace(/\/+$/, '')}/api` : '/api';

// In-Memory API Cache & Inflight Request Deduplication for Fast Loads
const apiCache = {
  watches: null,
  watchesTime: 0,
  brands: null,
  brandsTime: 0,
  managedBrands: null,
  managedBrandsTime: 0,
  about: null,
  aboutTime: 0,
  transactions: null,
  transactionsTime: 0,
  site: null,
  siteTime: 0
};

const inflightRequests = {};
const CACHE_TTL = 15000; // 15 seconds cache TTL

export function clearApiCache() {
  apiCache.watches = null;
  apiCache.watchesTime = 0;
  apiCache.brands = null;
  apiCache.brandsTime = 0;
  apiCache.managedBrands = null;
  apiCache.managedBrandsTime = 0;
  apiCache.about = null;
  apiCache.aboutTime = 0;
  apiCache.transactions = null;
  apiCache.transactionsTime = 0;
  apiCache.site = null;
  apiCache.siteTime = 0;
}

export function getCachedDashboardData() {
  const now = Date.now();
  return {
    watches: (apiCache.watches && now - apiCache.watchesTime < CACHE_TTL && Array.isArray(apiCache.watches.watches))
      ? apiCache.watches.watches
      : null,
    transactions: (apiCache.transactions && now - apiCache.transactionsTime < CACHE_TTL && Array.isArray(apiCache.transactions.transactions))
      ? apiCache.transactions.transactions
      : null,
    brands: (apiCache.managedBrands && now - apiCache.managedBrandsTime < CACHE_TTL && Array.isArray(apiCache.managedBrands.brands))
      ? apiCache.managedBrands.brands
      : null,
    about: (apiCache.about && now - apiCache.aboutTime < CACHE_TTL && apiCache.about.about)
      ? apiCache.about.about
      : null
  };
}

export function prefetchDashboardData() {
  Promise.all([
    fetchWatches().catch(() => null),
    fetchTransactions().catch(() => null),
    fetchManagedBrands().catch(() => null),
    fetchAboutSettings().catch(() => null)
  ]);
}

function getBaseHeaders(extra = {}) {
  return {
    'X-Requested-With': 'WatchLab',
    ...extra
  };
}

function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    ...options,
    headers: getBaseHeaders(options.headers || {})
  });
}

async function parseJsonResponse(res, fallbackErrorMsg = 'Request failed.') {
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || fallbackErrorMsg);
    return data;
  }
  if (!res.ok) {
    if (res.status === 413) {
      throw new Error('Uploaded image or payload size is too large (413 Payload Too Large). Please upload a smaller image.');
    }
    if (res.status === 405 || res.status === 404) {
      throw new Error(`API Connection Error (${res.status}). Please verify your /api proxy configuration.`);
    }
    throw new Error(`API Connection Error (${res.status}). Please verify API deployment.`);
  }
  return {};
}

/**
 * Deduplicates concurrent parallel fetch requests to avoid redundant backend calls
 */
async function dedupedFetch(key, fetchFn) {
  if (inflightRequests[key]) {
    return await inflightRequests[key];
  }
  const promise = (async () => {
    try {
      return await fetchFn();
    } finally {
      delete inflightRequests[key];
    }
  })();
  inflightRequests[key] = promise;
  return await promise;
}

export async function fetchWatches(params = {}) {
  const isDefaultQuery = !params || (
    (!params.brand || params.brand === 'All') &&
    (!params.condition || params.condition === 'All') &&
    !params.search
  );

  if (isDefaultQuery && apiCache.watches && (Date.now() - apiCache.watchesTime < CACHE_TTL)) {
    return apiCache.watches;
  }

  const query = new URLSearchParams();
  if (params.brand && params.brand !== 'All') query.append('brand', params.brand);
  if (params.condition && params.condition !== 'All') query.append('condition', params.condition);
  if (params.search) query.append('search', params.search);

  const cacheKey = `watches_${query.toString()}`;

  const data = await dedupedFetch(cacheKey, async () => {
    const res = await apiFetch(`${API_BASE}/watches?${query.toString()}`);
    return await parseJsonResponse(res, 'Failed to fetch watches catalog.');
  });

  if (isDefaultQuery && data && Array.isArray(data.watches)) {
    apiCache.watches = data;
    apiCache.watchesTime = Date.now();
  }

  return data;
}

export async function fetchNewArrivals(limit = 4) {
  const cacheKey = `new_arrivals_${limit}`;
  return await dedupedFetch(cacheKey, async () => {
    const res = await apiFetch(`${API_BASE}/watches/new-arrivals?limit=${limit}`);
    return await parseJsonResponse(res, 'Failed to fetch new arrivals.');
  });
}

export async function fetchBrands() {
  if (apiCache.brands && (Date.now() - apiCache.brandsTime < CACHE_TTL)) {
    return apiCache.brands;
  }

  const data = await dedupedFetch('brands', async () => {
    const res = await apiFetch(`${API_BASE}/watches/brands`);
    return await parseJsonResponse(res, 'Failed to fetch watch brands.');
  });

  if (data && Array.isArray(data.brands)) {
    apiCache.brands = data;
    apiCache.brandsTime = Date.now();
  }

  return data;
}

export async function fetchWatchById(id) {
  const cacheKey = `watch_${id}`;
  return await dedupedFetch(cacheKey, async () => {
    const res = await apiFetch(`${API_BASE}/watches/${encodeURIComponent(id)}`);
    return await parseJsonResponse(res, 'Failed to fetch watch details.');
  });
}

export async function verifyPortalKey(key) {
  const res = await apiFetch(`${API_BASE}/auth/portal-gate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key })
  });
  return res.ok;
}

export async function checkPortalStatus() {
  try {
    const res = await apiFetch(`${API_BASE}/auth/portal-status`);
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return data.unlocked === true;
  } catch {
    return false;
  }
}

export async function loginAdmin(email, password, turnstileToken = '') {
  const res = await apiFetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, turnstileToken })
  });

  return await parseJsonResponse(res, 'Invalid email or password.');
}

export async function logoutAdmin() {
  try {
    await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  } catch {
    // Clear client session state even if network request fails
  }
}

export async function changeAdminPassword(currentPassword, newPassword, confirmPassword) {
  const res = await apiFetch(`${API_BASE}/auth/password`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
  });

  return await parseJsonResponse(res, 'Failed to change password.');
}

export async function checkAdminSession() {
  try {
    const res = await apiFetch(`${API_BASE}/auth/me`);
    if (!res.ok) return null;
    return await parseJsonResponse(res);
  } catch {
    return null;
  }
}

export async function fetchAdminStats() {
  const res = await apiFetch(`${API_BASE}/admin/stats`);
  return await parseJsonResponse(res, 'Failed to fetch admin stats.');
}

export async function createWatch(formData) {
  clearApiCache();
  const isMultipart = formData instanceof FormData;
  const res = await apiFetch(`${API_BASE}/watches`, {
    method: 'POST',
    headers: isMultipart ? {} : { 'Content-Type': 'application/json' },
    body: isMultipart ? formData : JSON.stringify(formData)
  });

  return await parseJsonResponse(res, 'Failed to create watch listing.');
}

export async function updateWatch(id, formData) {
  clearApiCache();
  const isMultipart = formData instanceof FormData;
  const res = await apiFetch(`${API_BASE}/watches/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: isMultipart ? {} : { 'Content-Type': 'application/json' },
    body: isMultipart ? formData : JSON.stringify(formData)
  });

  return await parseJsonResponse(res, 'Failed to update watch listing.');
}

export async function deleteWatch(id) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/watches/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });

  return await parseJsonResponse(res, 'Failed to delete watch listing.');
}

export async function batchImportWatches(items) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/watches/batch-import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items })
  });

  return await parseJsonResponse(res, 'Failed to import watches.');
}

// Transactions API Helpers
export async function fetchTransactions() {
  if (apiCache.transactions && (Date.now() - apiCache.transactionsTime < CACHE_TTL)) {
    return apiCache.transactions;
  }

  const data = await dedupedFetch('transactions', async () => {
    const res = await apiFetch(`${API_BASE}/transactions`);
    return await parseJsonResponse(res, 'Failed to fetch featured transactions.');
  });

  if (data && Array.isArray(data.transactions)) {
    apiCache.transactions = data;
    apiCache.transactionsTime = Date.now();
  }

  return data;
}

export async function createTransaction(formData) {
  clearApiCache();
  const isMultipart = formData instanceof FormData;
  const res = await apiFetch(`${API_BASE}/transactions`, {
    method: 'POST',
    headers: isMultipart ? {} : { 'Content-Type': 'application/json' },
    body: isMultipart ? formData : JSON.stringify(formData)
  });

  return await parseJsonResponse(res, 'Failed to create transaction.');
}

export async function updateTransaction(id, formData) {
  clearApiCache();
  const isMultipart = formData instanceof FormData;
  const res = await apiFetch(`${API_BASE}/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: isMultipart ? {} : { 'Content-Type': 'application/json' },
    body: isMultipart ? formData : JSON.stringify(formData)
  });

  return await parseJsonResponse(res, 'Failed to update transaction.');
}

export async function deleteTransaction(id) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });

  return await parseJsonResponse(res, 'Failed to delete transaction.');
}

// Storefront Settings API Helpers (Managed Brands & About Page)
export async function fetchManagedBrands() {
  if (apiCache.managedBrands && (Date.now() - apiCache.managedBrandsTime < CACHE_TTL)) {
    return apiCache.managedBrands;
  }

  const data = await dedupedFetch('managed_brands', async () => {
    const res = await apiFetch(`${API_BASE}/settings/brands`);
    return await parseJsonResponse(res, 'Failed to fetch watch brands.');
  });

  if (data && Array.isArray(data.brands)) {
    apiCache.managedBrands = data;
    apiCache.managedBrandsTime = Date.now();
  }

  return data;
}

export async function updateManagedBrands(payload) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/settings/brands`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  return await parseJsonResponse(res, 'Failed to update watch brands.');
}

export async function fetchAboutSettings() {
  if (apiCache.about && (Date.now() - apiCache.aboutTime < CACHE_TTL)) {
    return apiCache.about;
  }

  const data = await dedupedFetch('about_settings', async () => {
    const res = await apiFetch(`${API_BASE}/settings/about`);
    return await parseJsonResponse(res, 'Failed to fetch About page details.');
  });

  if (data && data.about) {
    apiCache.about = data;
    apiCache.aboutTime = Date.now();
  }

  return data;
}

export async function updateAboutSettings(formData) {
  clearApiCache();
  const isMultipart = formData instanceof FormData;
  const res = await apiFetch(`${API_BASE}/settings/about`, {
    method: 'PUT',
    headers: isMultipart ? {} : { 'Content-Type': 'application/json' },
    body: isMultipart ? formData : JSON.stringify(formData)
  });

  return await parseJsonResponse(res, 'Failed to update About page details.');
}

// Site Controls API Helpers (Maintenance, Announcement, Bulk Discount, Launch Effect)
export async function fetchSiteSettings({ force = false } = {}) {
  if (!force && apiCache.site && (Date.now() - apiCache.siteTime < CACHE_TTL)) {
    return apiCache.site;
  }

  const data = await dedupedFetch('site_settings', async () => {
    const res = await apiFetch(`${API_BASE}/settings/site`);
    return await parseJsonResponse(res, 'Failed to fetch site settings.');
  });

  if (data && typeof data === 'object') {
    apiCache.site = data;
    apiCache.siteTime = Date.now();
  }

  return data;
}

export async function updateMaintenanceSettings(payload) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/settings/maintenance`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await parseJsonResponse(res, 'Failed to update maintenance mode.');
}

export async function updateAnnouncementSettings(payload) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/settings/announcement`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await parseJsonResponse(res, 'Failed to update announcement banner.');
}

export async function updateBulkDiscountSettings(payload) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/settings/bulk-discount`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await parseJsonResponse(res, 'Failed to update bulk discount settings.');
}

export async function updateLaunchSettings(payload) {
  clearApiCache();
  const res = await apiFetch(`${API_BASE}/settings/launch`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await parseJsonResponse(res, 'Failed to update launch settings.');
}
