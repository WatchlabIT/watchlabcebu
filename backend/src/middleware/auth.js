const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const dbOps = require('../db');
const { isOriginAllowed, timingSafeStringEqual } = require('../utils/security');

const AUTH_COOKIE_NAME = 'watchlab_token';
const PORTAL_COOKIE_NAME = 'watchlab_portal';
const JWT_EXPIRY_SECONDS = 12 * 60 * 60; // 12 hours
const PORTAL_EXPIRY_SECONDS = 10 * 60; // 10 minutes to complete login after visiting secret link

function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FATAL: JWT_SECRET environment variable must be set and at least 32 characters in production.'
    );
  }
  console.warn(
    '[WatchLab Security] JWT_SECRET is missing or shorter than 32 chars. ' +
    'Using an ephemeral random secret for this non-production process.'
  );
  return crypto.randomBytes(48).toString('hex');
}

const JWT_SECRET = resolveJwtSecret();

function shouldUseSecureCookie(req) {
  if (process.env.COOKIE_SECURE === 'false') return false;
  if (process.env.NODE_ENV === 'production') return true;
  if (req?.secure) return true;
  const proto = req?.get('x-forwarded-proto');
  return typeof proto === 'string' && proto.split(',')[0].trim() === 'https';
}

function getAuthCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: shouldUseSecureCookie(req),
    path: '/',
    maxAge: JWT_EXPIRY_SECONDS * 1000
  };
}

function getClearCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: shouldUseSecureCookie(req),
    path: '/'
  };
}

function getPortalCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: shouldUseSecureCookie(req),
    path: '/',
    maxAge: PORTAL_EXPIRY_SECONDS * 1000
  };
}

function getConfiguredPortalKey() {
  const raw = (process.env.ADMIN_PORTAL_KEY || '').trim();
  return raw.length >= 16 ? raw : '';
}

function isPortalGateConfigured() {
  return Boolean(getConfiguredPortalKey());
}

function hasValidPortalCookie(req) {
  const token = req.cookies?.[PORTAL_COOKIE_NAME];
  if (typeof token !== 'string' || !token.trim()) return false;
  try {
    const decoded = jwt.verify(token.trim(), JWT_SECRET, { algorithms: ['HS256'] });
    return Boolean(decoded && decoded.purpose === 'portal' && decoded.jti);
  } catch {
    return false;
  }
}

function extractToken(req) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' };
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }

  return { token: null, source: null };
}

function requireAdminAuth(req, res, next) {
  const { token, source } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized. Admin authentication required.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (!decoded || !decoded.id || !decoded.jti || decoded.purpose === 'portal') {
      return res.status(401).json({ error: 'Invalid admin session token.' });
    }
    if (dbOps.isTokenRevoked(decoded.jti)) {
      return res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
    }
    const admin = dbOps.getAdminById(decoded.id);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid or expired admin session.' });
    }
    if (
      typeof admin.tokens_valid_after === 'number' &&
      typeof decoded.iat === 'number' &&
      decoded.iat < admin.tokens_valid_after
    ) {
      return res.status(401).json({ error: 'Password was changed. Please sign in again.' });
    }

    req.admin = { id: admin.id, email: admin.email, jti: decoded.jti, exp: decoded.exp };
    req.authSource = source;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session token.' });
  }
}

// Defense-in-depth CSRF protection for cookie-authenticated state-changing requests
function csrfOriginCheck(req, res, next) {
  const origin = req.get('origin');
  if (origin && !isOriginAllowed(origin, req)) {
    return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }

  const referer = req.get('referer');
  if (!origin && referer && !isOriginAllowed(referer, req)) {
    return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }

  if (req.authSource === 'cookie') {
    const requestedWith = req.get('x-requested-with');
    if (requestedWith !== 'WatchLab' && !origin) {
      return res.status(403).json({ error: 'Missing required CSRF protection header.' });
    }
  }

  next();
}

// Optional origin lock-down: when ORIGIN_SECRET is configured, require Cloudflare Transform Rule header
function requireOriginSecret(req, res, next) {
  const expectedSecret = (process.env.ORIGIN_SECRET || '').trim();
  if (!expectedSecret) return next();

  if (req.path === '/api/health' || req.path === '/health' || req.path === '/') {
    return next();
  }

  const provided = req.get('x-origin-secret') || '';
  if (!timingSafeStringEqual(provided, expectedSecret)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  next();
}

module.exports = {
  AUTH_COOKIE_NAME,
  PORTAL_COOKIE_NAME,
  JWT_EXPIRY_SECONDS,
  PORTAL_EXPIRY_SECONDS,
  JWT_SECRET,
  extractToken,
  getAuthCookieOptions,
  getClearCookieOptions,
  getPortalCookieOptions,
  getConfiguredPortalKey,
  isPortalGateConfigured,
  hasValidPortalCookie,
  requireAdminAuth,
  csrfOriginCheck,
  requireOriginSecret
};
