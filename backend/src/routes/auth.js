const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dbOps = require('../db');
const {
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
  hasValidPortalCookie,
  requireAdminAuth,
  csrfOriginCheck
} = require('../middleware/auth');
const {
  getClientIp,
  parseBoundedString,
  timingSafeStringEqual,
  verifyTurnstileToken
} = require('../utils/security');

const router = express.Router();

// Precomputed dummy bcrypt hash to equalize timing when email does not exist
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);

// POST /api/auth/portal-gate
// Verifies the secret admin portal key strictly server-side (never shipped in client JS)
// and issues a short-lived HttpOnly cookie so the URL bar can be cleared immediately to /portal.
router.post('/portal-gate', (req, res) => {
  const configuredKey = getConfiguredPortalKey();
  if (!configuredKey) {
    return res.status(404).json({ error: 'Not found.' });
  }

  const keyRes = parseBoundedString(req.body?.key, { maxLen: 256, required: true });
  if (!keyRes.ok || !timingSafeStringEqual(keyRes.value, configuredKey)) {
    return res.status(404).json({ error: 'Not found.' });
  }

  const portalToken = jwt.sign(
    { purpose: 'portal', jti: crypto.randomUUID() },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: PORTAL_EXPIRY_SECONDS }
  );

  res.cookie(PORTAL_COOKIE_NAME, portalToken, getPortalCookieOptions(req));
  return res.json({ unlocked: true });
});

// GET /api/auth/portal-status
router.get('/portal-status', (req, res) => {
  return res.json({ unlocked: hasValidPortalCookie(req) });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    // Require the short-lived HttpOnly portal cookie earned from the secret link
    if (!hasValidPortalCookie(req)) {
      return res.status(404).json({ error: 'Not found.' });
    }

    const emailRes = parseBoundedString(req.body?.email, { maxLen: 254, required: true });
    const passwordRes = parseBoundedString(req.body?.password, { maxLen: 200, required: true });

    if (!emailRes.ok || !passwordRes.ok) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    // Enforce Cloudflare Turnstile when TURNSTILE_SECRET_KEY is configured
    const turnstile = await verifyTurnstileToken(req.body?.turnstileToken, getClientIp(req));
    if (!turnstile.ok) {
      return res.status(403).json({ error: 'Security verification failed. Please complete the challenge and try again.' });
    }

    const admin = dbOps.getAdminByEmail(emailRes.value);
    const hashToCheck = admin?.password_hash || DUMMY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(passwordRes.value, hashToCheck);

    if (!admin || !isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const jti = crypto.randomUUID();
    const token = jwt.sign(
      { id: admin.id, email: admin.email, jti },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: JWT_EXPIRY_SECONDS }
    );

    res.clearCookie(PORTAL_COOKIE_NAME, getClearCookieOptions(req));
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(req));

    return res.json({
      message: 'Admin authentication successful.',
      admin: {
        id: admin.id,
        email: admin.email
      }
    });
  } catch (err) {
    console.error('Login error:', err.message);
    return res.status(500).json({ error: 'Authentication service error.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAdminAuth, (req, res) => {
  return res.json({
    admin: {
      id: req.admin.id,
      email: req.admin.email
    }
  });
});

// PUT /api/auth/password (Admin only - verifies current password, persists across restarts, rotates session)
router.put('/password', requireAdminAuth, csrfOriginCheck, async (req, res) => {
  try {
    const currentRes = parseBoundedString(req.body?.currentPassword, { maxLen: 200, required: true });
    const newRes = parseBoundedString(req.body?.newPassword, { maxLen: 200, required: true });
    const confirmRes = parseBoundedString(req.body?.confirmPassword, { maxLen: 200, required: true });

    if (!currentRes.ok) {
      return res.status(400).json({ error: 'Please enter your current password.' });
    }
    if (!newRes.ok || newRes.value.length < 12) {
      return res.status(400).json({ error: 'New password must be between 12 and 200 characters.' });
    }
    if (!confirmRes.ok || !timingSafeStringEqual(newRes.value, confirmRes.value)) {
      return res.status(400).json({ error: 'New password and confirmation do not match.' });
    }

    const admin = dbOps.getAdminById(req.admin.id);
    if (!admin) {
      return res.status(401).json({ error: 'Admin account not found.' });
    }

    const matchesCurrent = await bcrypt.compare(currentRes.value, admin.password_hash);
    if (!matchesCurrent) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const sameAsCurrent = await bcrypt.compare(newRes.value, admin.password_hash);
    if (sameAsCurrent) {
      return res.status(400).json({ error: 'New password must be different from your current password.' });
    }

    const newHash = await bcrypt.hash(newRes.value, 12);
    const updated = dbOps.updateAdminPassword(admin.id, newHash);
    if (!updated) {
      return res.status(500).json({ error: 'Failed to update password.' });
    }

    // Revoke previous JWT and issue a fresh cookie so this browser remains signed in
    if (req.admin.jti) {
      dbOps.revokeToken(req.admin.jti, req.admin.exp);
    }
    const newToken = jwt.sign(
      { id: admin.id, email: admin.email, jti: crypto.randomUUID() },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: JWT_EXPIRY_SECONDS }
    );
    res.cookie(AUTH_COOKIE_NAME, newToken, getAuthCookieOptions(req));

    return res.json({
      message: 'Password updated successfully.',
      passwordChangedAt: updated.password_changed_at
    });
  } catch (err) {
    console.error('Password change error:', err.message);
    return res.status(500).json({ error: 'Failed to change password.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  const { token } = extractToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
      if (decoded?.jti && decoded.purpose !== 'portal') {
        dbOps.revokeToken(decoded.jti, decoded.exp);
      }
    } catch {
      // Token invalid or expired; still clear cookie cleanly
    }
  }

  res.clearCookie(PORTAL_COOKIE_NAME, getClearCookieOptions(req));
  res.clearCookie(AUTH_COOKIE_NAME, getClearCookieOptions(req));
  return res.json({ message: 'Successfully logged out.' });
});

module.exports = router;
