const net = require('net');
const crypto = require('crypto');

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXT_RE = /^\.(jpe?g|png|webp)$/i;
const SAFE_UPLOAD_PATH_RE = /^\/uploads\/[A-Za-z0-9._-]+$/;
const SAFE_MEDIA_PATH_RE = /^\/api\/media\/(watch\/[A-Za-z0-9_-]+\/\d+|transaction\/[A-Za-z0-9_-]+|about)(\?v=[0-9]+)?$/;
const SAFE_STATIC_ASSETS = new Set(['/owner-bea.jpg']);
const DATA_IMAGE_PREFIX_RE = /^data:image\/(jpeg|jpg|png|webp);base64,/i;
const INVALID_BASE64_CHAR_RE = /[^A-Za-z0-9+/=]/;

const MAX_DATA_URL_LENGTH = 8 * 1024 * 1024; // ~6MB raw image encoded as base64
const MAX_EXTERNAL_URL_LENGTH = 2048;

function isSafeImageUrl(raw) {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val) return false;

  if (SAFE_STATIC_ASSETS.has(val)) {
    return true;
  }

  if (val.startsWith('/api/media/')) {
    return val.length <= 255 && !val.includes('..') && SAFE_MEDIA_PATH_RE.test(val);
  }

  if (val.startsWith('/uploads/')) {
    return val.length <= 255 && !val.includes('..') && SAFE_UPLOAD_PATH_RE.test(val);
  }

  if (val.startsWith('data:')) {
    if (val.length > MAX_DATA_URL_LENGTH) return false;
    const prefixMatch = val.slice(0, 64).match(DATA_IMAGE_PREFIX_RE);
    if (!prefixMatch) return false;
    const base64Body = val.slice(prefixMatch[0].length);
    return base64Body.length > 0 && !INVALID_BASE64_CHAR_RE.test(base64Body);
  }

  if (val.length > MAX_EXTERNAL_URL_LENGTH) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseDataImageUrl(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('data:')) return null;
  const prefixMatch = raw.slice(0, 64).match(DATA_IMAGE_PREFIX_RE);
  if (!prefixMatch) return null;
  const rawSubtype = prefixMatch[1].toLowerCase();
  const mimeType = rawSubtype === 'jpg' ? 'image/jpeg' : `image/${rawSubtype}`;
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  const base64Body = raw.slice(prefixMatch[0].length);
  if (!base64Body) return null;
  try {
    return { mimeType, buffer: Buffer.from(base64Body, 'base64') };
  } catch {
    return null;
  }
}

function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function parseBoundedString(value, { maxLen = 200, minLen = 0, required = false } = {}) {
  if (value === undefined || value === null) {
    return required ? { ok: false, value: '' } : { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, value: '' };
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    return { ok: false, value: '' };
  }
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    return { ok: false, value: '' };
  }
  return { ok: true, value: trimmed };
}

function parseBoundedNumber(value, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false, required = false } = {}) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return required ? { ok: false, value: NaN } : { ok: true, value: undefined };
  }
  if (typeof value === 'boolean' || typeof value === 'object') {
    return { ok: false, value: NaN };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { ok: false, value: NaN };
  }
  if (integer && !Number.isInteger(num)) {
    return { ok: false, value: NaN };
  }
  return { ok: true, value: num };
}

function getClientIp(req) {
  if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
    const cfIp = req.get('cf-connecting-ip');
    if (cfIp && net.isIP(cfIp.trim()) !== 0) {
      return cfIp.trim();
    }
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function normalizeOrigin(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

function addOriginWithWwwSibling(originSet, raw) {
  const normalized = normalizeOrigin(raw);
  if (!normalized) return;
  originSet.add(normalized);
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' || parsed.port) return;
    const host = parsed.hostname.toLowerCase();
    if (host.startsWith('www.') && host.slice(4).includes('.')) {
      originSet.add(`https://${host.slice(4)}`);
    } else if (!host.startsWith('www.') && host.split('.').length === 2 && !host.endsWith('.localhost')) {
      originSet.add(`https://www.${host}`);
    }
  } catch {
    // Ignore malformed origin
  }
}

function getAllowedOrigins() {
  const allowed = new Set();
  for (const entry of (process.env.ALLOWED_ORIGINS || '').split(',')) {
    addOriginWithWwwSibling(allowed, entry);
  }

  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    ]) {
      allowed.add(devOrigin);
    }
  }

  return allowed;
}

function isOriginAllowed(originHeader, req) {
  if (!originHeader) return true;
  const normalized = normalizeOrigin(originHeader);
  if (!normalized) return false;

  const allowed = getAllowedOrigins();
  if (allowed.has(normalized)) return true;

  const forwardedHost = req?.get('x-forwarded-host') || req?.get('host');
  if (forwardedHost) {
    const primaryHost = forwardedHost.split(',')[0].trim();
    try {
      const originUrl = new URL(normalized);
      if (originUrl.host === primaryHost) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function verifyTurnstileToken(token, remoteIp) {
  const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) {
    return { ok: true, skipped: true };
  }
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) {
    return { ok: false, skipped: false };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    if (remoteIp && remoteIp !== 'unknown') {
      form.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) return { ok: false, skipped: false };
    const data = await res.json().catch(() => ({}));
    return { ok: data.success === true, skipped: false };
  } catch (err) {
    console.error('Turnstile verification error:', err.message);
    return { ok: false, skipped: false };
  }
}

module.exports = {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_IMAGE_EXT_RE,
  isSafeImageUrl,
  parseDataImageUrl,
  hasValidImageMagicBytes,
  parseBoundedString,
  parseBoundedNumber,
  getClientIp,
  getAllowedOrigins,
  isOriginAllowed,
  normalizeOrigin,
  timingSafeStringEqual,
  verifyTurnstileToken
};
