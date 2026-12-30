const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

const { requireOriginSecret, isPortalGateConfigured } = require('./middleware/auth');
const { getClientIp, getAllowedOrigins, normalizeOrigin } = require('./utils/security');
const authRoutes = require('./routes/auth');
const watchRoutes = require('./routes/watches');
const transactionRoutes = require('./routes/transactions');
const aiRoutes = require('./routes/ai');
const mediaRoutes = require('./routes/media');
const shareRoutes = require('./routes/share');
const settingsRoutes = require('./routes/settings');

const app = express();
const PORT = process.env.PORT || 5005;

// Remove Express fingerprint header
app.disable('x-powered-by');

// Trust reverse proxy hop(s) so req.ip reflects real visitor IP behind Cloudflare/Railway
const trustProxyEnv = process.env.TRUST_PROXY;
if (trustProxyEnv === 'true') {
  app.set('trust proxy', true);
} else if (trustProxyEnv === 'false') {
  app.set('trust proxy', false);
} else if (trustProxyEnv && /^\d+$/.test(trustProxyEnv)) {
  app.set('trust proxy', Number(trustProxyEnv));
} else {
  app.set('trust proxy', 1);
}

// Security headers via Helmet
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginResourcePolicy: { policy: 'same-site' }
}));

app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});

// Optional Cloudflare Origin Secret lock-down (set ORIGIN_SECRET + Cloudflare Transform Rule)
app.use(requireOriginSecret);

// Strict CORS allowlist (never combine origin: '*' with credentials: true)
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = normalizeOrigin(origin);
    if (normalized && getAllowedOrigins().has(normalized)) {
      return callback(null, true);
    }
    const err = new Error('Origin not allowed by CORS policy.');
    err.status = 403;
    return callback(err);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  credentials: true,
  maxAge: 600
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(cookieParser());

// Global rate limiters keyed by real client IP (CF-Connecting-IP when explicitly trusted)
const makeLimiter = ({ windowMs, max, message, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator: (req) => getClientIp(req),
    validate: { xForwardedForHeader: false },
    message: { error: message }
  });

const globalApiLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many requests. Please slow down and try again shortly.'
});

const authLoginLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please wait 15 minutes before trying again.'
});

const portalGateLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: 'Too many failed attempts. Please wait 15 minutes before trying again.'
});

const passwordChangeLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  message: 'Too many failed password attempts. Please wait 15 minutes before trying again.'
});

const aiChatLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 15,
  message: 'AI Concierge rate limit reached. Please wait a minute before sending more messages.'
});

const adminWriteLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many admin write requests. Please slow down.'
});

const mediaLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 600,
  message: 'Too many media requests. Please slow down.'
});

// Never cache mutable API responses (auth/admin/AI/catalog/settings) so admin updates
// like hero selections, stock, prices, and contact info reflect immediately.
// Binary image endpoints (/api/media/*) are versioned with ?v= and handle their own caching.
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/media/')) {
    return mediaLimiter(req, res, next);
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  return globalApiLimiter(req, res, next);
});

// Tight global body limit (2MB); authenticated batch-import sets its own 10MB parser
const jsonParser2mb = express.json({ limit: '2mb' });
app.use((req, res, next) => {
  if (req.path === '/api/watches/batch-import' && req.method === 'POST') {
    return next();
  }
  return jsonParser2mb(req, res, next);
});
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// Serve legacy static watch image uploads safely (sandboxed CSP + nosniff + no dotfiles)
const uploadsPath = process.env.UPLOADS_DIR || path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsPath)) {
  try { fs.mkdirSync(uploadsPath, { recursive: true }); } catch (e) {}
}
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(uploadsPath, { dotfiles: 'ignore', index: false, fallthrough: true })
);

// Health check endpoint
app.get(['/api/health', '/health', '/'], (req, res) => {
  return res.json({ status: 'ok', business: 'Watch Lab Cebu' });
});

// Specific stricter limiters before mounting routers
app.post('/api/auth/portal-gate', portalGateLimiter);
app.post('/api/auth/login', authLoginLimiter);
app.put('/api/auth/password', passwordChangeLimiter);
app.post('/api/ai/chat', aiChatLimiter);
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.path !== '/ai/chat' && req.path !== '/auth/login' && req.path !== '/auth/portal-gate' && req.path !== '/auth/password') {
    return adminWriteLimiter(req, res, next);
  }
  next();
});

// Single canonical /api mount prefix (no duplicate unprefixed routes)
app.use('/api/auth', authRoutes);
app.use('/api', mediaRoutes);
app.use('/api', shareRoutes);
app.use('/api', settingsRoutes);
app.use('/api', watchRoutes);
app.use('/api', transactionRoutes);
app.use('/api', aiRoutes);

// Catch-all 404 handler (no reflected request path/method)
app.use('*', (req, res) => {
  return res.status(404).json({ error: 'Not found.' });
});

// Global error handler (never leaks raw internal error messages on 500s)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the 5MB limit.'
      : 'Invalid file upload.';
    return res.status(status).json({ error: message });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large.' });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  const statusCode = Number(err.status || err.statusCode);
  if (statusCode >= 400 && statusCode < 500) {
    return res.status(statusCode).json({ error: err.message || 'Bad request.' });
  }

  console.error('WatchLab Express Runtime Error:', err.message);
  return res.status(500).json({ error: 'Internal Server Error.' });
});

if (require.main === module) {
  if (!isPortalGateConfigured()) {
    console.warn(
      '[WatchLab Security] ADMIN_PORTAL_KEY is missing or shorter than 16 chars. ' +
      'Admin login portal will stay closed (404) until ADMIN_PORTAL_KEY is configured.'
    );
  }
  app.listen(PORT, () => {
    console.log(`Watch Lab Cebu API Server running on port ${PORT}`);
  });
}

module.exports = app;
