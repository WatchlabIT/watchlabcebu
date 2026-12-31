const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Determine writable DB path (supports custom DB_PATH environment variable on Railway)
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'watchlab.json');

const DEFAULT_BRANDS = ['Seiko', 'Tissot', 'Omega', 'Tag Heuer'];

const DEFAULT_ABOUT = {
  title: 'About Watch Lab Cebu',
  highlights: [
    'Cebu’s Trusted Watch Dealer',
    'DTI Registered',
    '300 + Watches Sold',
    'Guaranteed 100% Authentic',
    'Warranty Included'
  ],
  location_title: 'We are located at Gorordo Avenue, Cebu City.',
  delivery_options: [
    'Meetups available within Cebu City',
    'Delivery via Maxim / Angkas',
    'Worldwide Shipping via LBC and DHL Express'
  ],
  schedule_note: 'Send us a message in advance to schedule a meetup.',
  owner_badge: 'MEET THE OWNER',
  owner_name: 'Bea',
  owner_bio: "Hi! I'm Bea, Founder of Watch Lab Cebu. Message us so we can help you find the right watch for you. Hope we get to meet soon!",
  owner_image_url: '/owner-bea.jpg',
  phone: '0943 665 2681',
  whatsapp_number: '639436652681',
  contact_email: '',
  messenger_url: 'https://m.me/61571550718463',
  facebook_url: 'https://www.facebook.com/p/Watch-Lab-Cebu-61571550718463/',
  instagram_url: 'https://www.instagram.com/watchlab_cebu/',
  tiktok_url: 'https://www.tiktok.com/@watchlab_cebu',
  updated_at: null
};

const DEFAULT_BULK_DISCOUNT_SET = {
  id: 'set-default',
  name: 'Default Discount Set',
  enabled: false,
  label: 'SALE',
  discount_type: 'percent', // 'percent' | 'fixed'
  discount_value: 0,
  scope: 'all', // 'all' | 'brand' | 'condition' | 'selected'
  brand: '',
  condition: '',
  watch_ids: [],
  schedule_enabled: false,
  start_at: '',
  end_at: ''
};

function normalizeBulkSet(raw, fallbackId = 'set-default', fallbackName = 'Discount Set') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const idClean = String(src.id || fallbackId)
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 48) || fallbackId;
  const discountType = src.discount_type === 'fixed' ? 'fixed' : 'percent';
  const rawVal = Number(src.discount_value);
  const scope = ['all', 'brand', 'condition', 'selected'].includes(src.scope) ? src.scope : 'all';
  const label = typeof src.label === 'string' && src.label.trim()
    ? src.label.trim().toUpperCase().slice(0, 32)
    : 'SALE';
  const name = typeof src.name === 'string' && src.name.trim()
    ? src.name.trim().slice(0, 60)
    : fallbackName;
  return {
    id: idClean,
    name,
    enabled: src.enabled === true,
    label,
    discount_type: discountType,
    discount_value: Number.isFinite(rawVal) && rawVal >= 0 ? rawVal : 0,
    scope,
    brand: scope === 'brand' && typeof src.brand === 'string' ? src.brand.trim().slice(0, 60) : '',
    condition: scope === 'condition' && (src.condition === 'Brand New' || src.condition === 'Pre-Owned') ? src.condition : '',
    watch_ids: scope === 'selected' && Array.isArray(src.watch_ids)
      ? src.watch_ids.map((v) => String(v).trim()).filter(Boolean)
      : [],
    schedule_enabled: src.schedule_enabled === true,
    start_at: src.schedule_enabled === true && typeof src.start_at === 'string' ? src.start_at : '',
    end_at: src.schedule_enabled === true && typeof src.end_at === 'string' ? src.end_at : ''
  };
}

function normalizeBulkDiscount(savedBulk) {
  const raw = savedBulk && typeof savedBulk === 'object' ? savedBulk : {};
  let sets = [];
  if (Array.isArray(raw.sets)) {
    const seenIds = new Set();
    sets = raw.sets.slice(0, 20).map((item, idx) => {
      const normalized = normalizeBulkSet(item, `set-${idx + 1}`, `Discount Set ${idx + 1}`);
      let uniqueId = normalized.id;
      if (seenIds.has(uniqueId)) {
        uniqueId = `${uniqueId.slice(0, 40)}-${idx + 1}`;
      }
      seenIds.add(uniqueId);
      return { ...normalized, id: uniqueId };
    });
  } else {
    // Seamless migration from legacy single bulk_discount object
    const legacyName = typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, 60)
      : (typeof raw.label === 'string' && raw.label.trim() && raw.label.trim().toUpperCase() !== 'SALE'
        ? `${raw.label.trim()} Set`.slice(0, 60)
        : DEFAULT_BULK_DISCOUNT_SET.name);
    sets = [normalizeBulkSet({ ...DEFAULT_BULK_DISCOUNT_SET, ...raw }, 'set-default', legacyName)];
  }

  if (sets.length === 0) {
    sets = [{ ...DEFAULT_BULK_DISCOUNT_SET, watch_ids: [] }];
  }

  const primarySet = sets.find((s) => s.enabled) || sets[0];
  const requestedActiveId = typeof raw.active_set_id === 'string' ? raw.active_set_id.trim() : '';
  const activeSetId = sets.some((s) => s.id === requestedActiveId) ? requestedActiveId : primarySet.id;

  return {
    enabled: sets.some((s) => s.enabled),
    label: primarySet.label,
    discount_type: primarySet.discount_type,
    discount_value: primarySet.discount_value,
    scope: primarySet.scope,
    brand: primarySet.brand,
    condition: primarySet.condition,
    watch_ids: [...primarySet.watch_ids],
    schedule_enabled: primarySet.schedule_enabled,
    start_at: primarySet.start_at,
    end_at: primarySet.end_at,
    active_set_id: activeSetId,
    sets
  };
}

const DEFAULT_SITE_SETTINGS = {
  maintenance: {
    enabled: false,
    title: "We'll Be Right Back",
    message: 'We are currently updating our showroom and collection. Please check back shortly or message us directly for watch inquiries.',
    eta_text: ''
  },
  announcement: {
    enabled: false,
    message: '',
    link_url: '',
    link_label: '',
    style: 'maroon' // 'maroon' | 'gold' | 'dark'
  },
  bulk_discount: {
    ...DEFAULT_BULK_DISCOUNT_SET,
    active_set_id: DEFAULT_BULK_DISCOUNT_SET.id,
    sets: [{ ...DEFAULT_BULK_DISCOUNT_SET, watch_ids: [] }]
  },
  launch: {
    enabled: true,
    mode: 'strict_lock', // 'strict_lock' | 'countdown_with_preview' | 'reveal_only'
    launch_at: '2027-01-03T00:00:00+08:00',
    headline: 'Opening January 3, 2027',
    subtitle: 'Our curated showroom is almost here. Authentic timepieces, selected for everyday wear in Cebu.',
    show_opening_effect: true
  },
  updated_at: null
};

// In-memory cache
let memoryDb = null;

function buildInitialAdminFromEnv() {
  const email = (process.env.ADMIN_EMAIL || 'admin@watchlabcebu.com').trim();
  const envHash = (process.env.ADMIN_PASSWORD_HASH || '').trim();
  const envPassword = process.env.ADMIN_PASSWORD || '';

  if (envHash) {
    return [{
      id: 1,
      email,
      password_hash: envHash,
      created_at: new Date().toISOString()
    }];
  }

  if (typeof envPassword === 'string' && envPassword.length >= 12) {
    const salt = bcrypt.genSaltSync(12);
    return [{
      id: 1,
      email,
      password_hash: bcrypt.hashSync(envPassword, salt),
      created_at: new Date().toISOString()
    }];
  }

  console.warn(
    '[WatchLab Security] No existing database or ADMIN_PASSWORD/ADMIN_PASSWORD_HASH found. ' +
    'Starting with zero admin accounts (no insecure default password will be created).'
  );
  return [];
}

function getInitialState() {
  return {
    admins: buildInitialAdminFromEnv(),
    watches: [],
    transactions: [],
    revoked_tokens: [],
    settings: {
      google_sheets: {
        webhook_url: process.env.GOOGLE_SHEET_WEBHOOK_URL || '',
        auto_sync: Boolean(process.env.GOOGLE_SHEET_WEBHOOK_URL),
        last_synced: null
      }
    }
  };
}

function normalizeDbShape(data) {
  if (!data || typeof data !== 'object') return getInitialState();
  if (!Array.isArray(data.admins)) data.admins = [];
  if (!Array.isArray(data.watches)) data.watches = [];
  if (!Array.isArray(data.transactions)) data.transactions = [];
  if (!Array.isArray(data.revoked_tokens)) data.revoked_tokens = [];
  if (!data.settings || typeof data.settings !== 'object') {
    data.settings = {
      google_sheets: {
        webhook_url: process.env.GOOGLE_SHEET_WEBHOOK_URL || '',
        auto_sync: Boolean(process.env.GOOGLE_SHEET_WEBHOOK_URL),
        last_synced: null
      }
    };
  }
  return data;
}

const BCRYPT_HASH_RE = /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/;

function getValidEnvAdminHash() {
  const raw = (process.env.ADMIN_PASSWORD_HASH || '').trim().replace(/^["']|["']$/g, '');
  if (!raw) return '';
  if (!BCRYPT_HASH_RE.test(raw)) {
    console.warn('[WatchLab Security] ADMIN_PASSWORD_HASH is set but is not a valid bcrypt hash; ignoring.');
    return '';
  }
  return raw;
}

function getEnvHashFingerprint(envHash) {
  if (!envHash) return '';
  return crypto.createHash('sha256').update(envHash, 'utf8').digest('hex');
}

function applyEnvAdminHashOverride(db) {
  const envHash = getValidEnvAdminHash();
  if (!envHash) return db;

  const envFingerprint = getEnvHashFingerprint(envHash);
  const email = (process.env.ADMIN_EMAIL || 'admin@watchlabcebu.com').trim();
  if (db.admins.length === 0) {
    db.admins.push({
      id: 1,
      email,
      password_hash: envHash,
      last_env_hash: envFingerprint,
      created_at: new Date().toISOString()
    });
    saveDatabase(db);
    console.log('[WatchLab Security] Initialized admin account from ADMIN_PASSWORD_HASH.');
  } else if (db.admins[0].password_hash !== envHash) {
    // Preserve passwords changed inside the Admin Dashboard while the env var stays unchanged.
    // Rotating ADMIN_PASSWORD_HASH to a brand-new value in Railway still overrides as recovery.
    const changedInApp =
      Boolean(db.admins[0].password_changed_at) &&
      db.admins[0].last_env_hash === envFingerprint;
    if (changedInApp) {
      return db;
    }
    db.admins[0].password_hash = envHash;
    db.admins[0].last_env_hash = envFingerprint;
    delete db.admins[0].password_changed_at;
    saveDatabase(db);
    console.log('[WatchLab Security] Rotated admin password hash from ADMIN_PASSWORD_HASH (watches & transactions unchanged).');
  } else if (db.admins[0].last_env_hash !== envFingerprint) {
    db.admins[0].last_env_hash = envFingerprint;
    saveDatabase(db);
  }
  return db;
}

function loadDatabase() {
  if (memoryDb && Array.isArray(memoryDb.admins) && Array.isArray(memoryDb.watches)) {
    return memoryDb;
  }

  try {
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf8');
      memoryDb = applyEnvAdminHashOverride(normalizeDbShape(JSON.parse(raw)));
      return memoryDb;
    }
    const seedPath = path.join(__dirname, '..', 'watchlab.json');
    if (seedPath !== dbPath && fs.existsSync(seedPath)) {
      const raw = fs.readFileSync(seedPath, 'utf8');
      memoryDb = applyEnvAdminHashOverride(normalizeDbShape(JSON.parse(raw)));
      saveDatabase(memoryDb);
      return memoryDb;
    }
  } catch (err) {
    console.error('Database file read failed, using in-memory state:', err.message);
  }

  memoryDb = getInitialState();
  saveDatabase(memoryDb);
  return memoryDb;
}

function saveDatabase(data) {
  memoryDb = normalizeDbShape(data);
  try {
    const parentDir = path.dirname(dbPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    // Atomic write to prevent corruption on concurrent requests or abrupt restarts
    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(memoryDb, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  } catch (err) {
    console.warn('Filesystem write error, maintaining state in memory:', err.message);
  }
}

function pruneRevokedTokens(db) {
  const nowSec = Math.floor(Date.now() / 1000);
  db.revoked_tokens = db.revoked_tokens.filter(
    (entry) => entry && typeof entry.jti === 'string' && typeof entry.exp === 'number' && entry.exp > nowSec
  );
}

const dbOps = {
  loadDatabase,
  saveDatabase,

  // Token revocation (persisted for real logout across restarts)
  revokeToken: (jti, exp) => {
    if (typeof jti !== 'string' || !jti) return;
    const db = loadDatabase();
    pruneRevokedTokens(db);
    if (!db.revoked_tokens.some((e) => e.jti === jti)) {
      const expSec = typeof exp === 'number' && Number.isFinite(exp)
        ? exp
        : Math.floor(Date.now() / 1000) + 12 * 3600;
      db.revoked_tokens.push({ jti, exp: expSec });
      saveDatabase(db);
    }
  },
  isTokenRevoked: (jti) => {
    if (typeof jti !== 'string' || !jti) return true;
    const db = loadDatabase();
    pruneRevokedTokens(db);
    return db.revoked_tokens.some((e) => e.jti === jti);
  },

  // Admins
  getAdminByEmail: (email) => {
    if (typeof email !== 'string' || !email.trim()) return undefined;
    const target = email.trim().toLowerCase();
    const db = loadDatabase();
    return db.admins.find(
      (a) => a && typeof a.email === 'string' && a.email.toLowerCase() === target
    );
  },
  getAdminById: (id) => {
    const targetId = Number(id);
    if (!Number.isFinite(targetId)) return undefined;
    const db = loadDatabase();
    return db.admins.find((a) => a && Number(a.id) === targetId);
  },
  getCurrentEnvAdminHashFingerprint: () => getEnvHashFingerprint(getValidEnvAdminHash()),
  updateAdminPassword: (id, newPasswordHash) => {
    const targetId = Number(id);
    if (!Number.isFinite(targetId) || typeof newPasswordHash !== 'string' || !BCRYPT_HASH_RE.test(newPasswordHash)) {
      return null;
    }
    const db = loadDatabase();
    const admin = db.admins.find((a) => a && Number(a.id) === targetId);
    if (!admin) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    admin.password_hash = newPasswordHash;
    admin.password_changed_at = new Date().toISOString();
    admin.tokens_valid_after = nowSec;
    const envFingerprint = getEnvHashFingerprint(getValidEnvAdminHash());
    if (envFingerprint) {
      admin.last_env_hash = envFingerprint;
    }
    saveDatabase(db);
    return {
      id: admin.id,
      email: admin.email,
      password_changed_at: admin.password_changed_at
    };
  },

  // Watches
  getRawWatchesList: async () => {
    const db = loadDatabase();
    return db.watches;
  },

  getAllWatches: async ({ brand, condition, search } = {}) => {
    const watches = await dbOps.getRawWatchesList();
    let result = [...watches];

    if (typeof brand === 'string' && brand.trim() && brand !== 'All') {
      const b = brand.trim().toLowerCase().slice(0, 100);
      result = result.filter((w) => w && typeof w.brand === 'string' && w.brand.toLowerCase() === b);
    }

    if (typeof condition === 'string' && condition.trim() && condition !== 'All') {
      const c = condition.trim();
      result = result.filter((w) => w && w.condition === c);
    }

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase().slice(0, 100);
      result = result.filter((w) =>
        w && (
          (typeof w.name === 'string' && w.name.toLowerCase().includes(q)) ||
          (typeof w.brand === 'string' && w.brand.toLowerCase().includes(q)) ||
          (typeof w.description === 'string' && w.description.toLowerCase().includes(q))
        )
      );
    }

    result.sort((a, b) => Number(b.id || 0) - Number(a.id || 0) || new Date(b.created_at || 0) - new Date(a.created_at || 0));
    return result;
  },

  getNewArrivals: async (limit) => {
    const watches = await dbOps.getRawWatchesList();
    const flagged = watches
      .filter(
        (w) =>
          w &&
          (w.is_new_arrival === true ||
            w.is_new_arrival === 'true' ||
            w.is_new_arrival === 'TRUE' ||
            w.is_new_arrival === 1 ||
            w.is_new_arrival === '1')
      )
      .sort((a, b) => Number(b.id || 0) - Number(a.id || 0) || new Date(b.created_at || b.updated_at || 0) - new Date(a.created_at || a.updated_at || 0));
    if (limit !== undefined && limit !== null && Number.isInteger(Number(limit))) {
      const safeLimit = Math.min(100, Math.max(1, Number(limit)));
      return flagged.slice(0, safeLimit);
    }
    return flagged;
  },

  getWatchById: async (id) => {
    const watches = await dbOps.getRawWatchesList();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    return watches.find((w) => w && (Number(w.id) === targetId || String(w.id).trim() === targetStr));
  },

  getUniqueBrands: async () => {
    const watches = await dbOps.getRawWatchesList();
    const brandsSet = new Set(watches.map((w) => w?.brand).filter(Boolean));
    return Array.from(brandsSet).sort();
  },

  createWatch: (watchData) => {
    const db = loadDatabase();
    const maxId = db.watches.reduce((max, w) => (Number(w.id) > max ? Number(w.id) : max), 0);
    const imagesArray = Array.isArray(watchData.images) && watchData.images.length > 0
      ? watchData.images
      : (watchData.image_url ? [watchData.image_url] : []);

    const newWatch = {
      id: maxId + 1,
      name: watchData.name,
      brand: watchData.brand,
      price: Number(watchData.price),
      original_price: watchData.is_on_sale && Number(watchData.original_price) > Number(watchData.price)
        ? Number(watchData.original_price)
        : null,
      is_on_sale: Boolean(watchData.is_on_sale && Number(watchData.original_price) > Number(watchData.price)),
      stock: Number(watchData.stock),
      condition: watchData.condition,
      gender: watchData.gender || 'Unisex',
      description: watchData.description,
      image_url: imagesArray[0] || watchData.image_url || '',
      images: imagesArray,
      is_featured: Boolean(watchData.is_featured),
      is_new_arrival: Boolean(watchData.is_new_arrival),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.watches.unshift(newWatch);
    saveDatabase(db);
    return newWatch;
  },

  updateWatch: (id, watchData) => {
    const db = loadDatabase();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    const index = db.watches.findIndex((w) => w && (Number(w.id) === targetId || String(w.id).trim() === targetStr));
    if (index === -1) return null;

    const existing = db.watches[index];
    const newImages = watchData.images !== undefined
      ? (Array.isArray(watchData.images) ? watchData.images : [watchData.images])
      : (existing.images || (existing.image_url ? [existing.image_url] : []));

    const nextPrice = watchData.price !== undefined ? Number(watchData.price) : Number(existing.price);
    const nextIsOnSale = watchData.is_on_sale !== undefined
      ? Boolean(watchData.is_on_sale)
      : Boolean(existing.is_on_sale);
    const nextOriginalPriceRaw = watchData.original_price !== undefined
      ? watchData.original_price
      : existing.original_price;
    const nextOriginalPrice = nextIsOnSale && Number(nextOriginalPriceRaw) > nextPrice
      ? Number(nextOriginalPriceRaw)
      : null;

    const updatedWatch = {
      ...existing,
      name: watchData.name !== undefined ? watchData.name : existing.name,
      brand: watchData.brand !== undefined ? watchData.brand : existing.brand,
      price: nextPrice,
      original_price: nextOriginalPrice,
      is_on_sale: Boolean(nextIsOnSale && nextOriginalPrice !== null),
      stock: watchData.stock !== undefined ? Number(watchData.stock) : existing.stock,
      condition: watchData.condition !== undefined ? watchData.condition : existing.condition,
      gender: watchData.gender !== undefined ? watchData.gender : (existing.gender || 'Unisex'),
      description: watchData.description !== undefined ? watchData.description : existing.description,
      images: newImages,
      image_url: newImages[0] || (watchData.image_url !== undefined ? watchData.image_url : existing.image_url),
      is_featured: watchData.is_featured !== undefined ? Boolean(watchData.is_featured) : Boolean(existing.is_featured),
      is_new_arrival: watchData.is_new_arrival !== undefined ? Boolean(watchData.is_new_arrival) : Boolean(existing.is_new_arrival),
      updated_at: new Date().toISOString()
    };

    db.watches[index] = updatedWatch;
    saveDatabase(db);
    return updatedWatch;
  },

  deleteWatch: (id) => {
    const db = loadDatabase();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    const index = db.watches.findIndex((w) => w && (Number(w.id) === targetId || String(w.id).trim() === targetStr));
    if (index === -1) return null;

    const removed = db.watches.splice(index, 1)[0];
    saveDatabase(db);
    return removed;
  },

  getInventoryStats: async () => {
    const watches = await dbOps.getRawWatchesList();
    const totalWatches = watches.length;
    const availableStock = watches.reduce((sum, w) => sum + (Number(w?.stock) > 0 ? Number(w.stock) : 0), 0);
    const soldOutCount = watches.filter((w) => Number(w?.stock) === 0).length;
    const totalValue = watches.reduce((sum, w) => sum + (Number(w?.price || 0) * Number(w?.stock || 0)), 0);

    return { totalWatches, availableStock, soldOutCount, totalValue };
  },

  getGoogleSheetsConfig: () => {
    const db = loadDatabase();
    if (!db.settings.google_sheets) {
      db.settings.google_sheets = {
        webhook_url: process.env.GOOGLE_SHEET_WEBHOOK_URL || '',
        auto_sync: Boolean(process.env.GOOGLE_SHEET_WEBHOOK_URL),
        last_synced: null
      };
      saveDatabase(db);
    }
    return db.settings.google_sheets;
  },

  updateGoogleSheetsConfig: (newConfig) => {
    const db = loadDatabase();
    const existing = db.settings.google_sheets || {
      webhook_url: process.env.GOOGLE_SHEET_WEBHOOK_URL || '',
      auto_sync: Boolean(process.env.GOOGLE_SHEET_WEBHOOK_URL),
      last_synced: null
    };
    db.settings.google_sheets = {
      ...existing,
      webhook_url: typeof newConfig.webhook_url === 'string' ? newConfig.webhook_url : existing.webhook_url,
      auto_sync: typeof newConfig.auto_sync === 'boolean' ? newConfig.auto_sync : existing.auto_sync,
      last_synced: newConfig.last_synced !== undefined ? newConfig.last_synced : existing.last_synced
    };
    saveDatabase(db);
    return db.settings.google_sheets;
  },

  // Strict database-only readers (zero static fallback strings — used by AI Concierge)
  getDbBrandsOnly: () => {
    const db = loadDatabase();
    if (Array.isArray(db.settings?.brands)) {
      return db.settings.brands.filter((b) => typeof b === 'string' && b.trim());
    }
    return [];
  },

  getDbAboutOnly: () => {
    const db = loadDatabase();
    if (db.settings?.about && typeof db.settings.about === 'object') {
      return { ...db.settings.about };
    }
    return {};
  },

  // Managed Storefront Brands
  getManagedBrands: () => {
    const db = loadDatabase();
    if (Array.isArray(db.settings?.brands) && db.settings.brands.length > 0) {
      return [...db.settings.brands];
    }
    return [...DEFAULT_BRANDS];
  },

  updateManagedBrands: (brands, rename) => {
    const db = loadDatabase();
    if (!db.settings) db.settings = {};
    db.settings.brands = [...brands];

    let updatedWatchesCount = 0;
    if (rename && typeof rename.from === 'string' && typeof rename.to === 'string') {
      const fromLower = rename.from.trim().toLowerCase();
      const toName = rename.to.trim();
      if (fromLower && toName && fromLower !== toName.toLowerCase()) {
        for (const w of db.watches) {
          if (w && typeof w.brand === 'string' && w.brand.trim().toLowerCase() === fromLower) {
            w.brand = toName;
            w.updated_at = new Date().toISOString();
            updatedWatchesCount++;
          }
        }
      }
    }

    saveDatabase(db);
    return { brands: db.settings.brands, updatedWatchesCount };
  },

  // Editable About Page Content
  getAboutContent: () => {
    const db = loadDatabase();
    const saved = db.settings?.about && typeof db.settings.about === 'object' ? db.settings.about : {};
    return {
      ...DEFAULT_ABOUT,
      ...saved,
      highlights: Array.isArray(saved.highlights) ? saved.highlights : [...DEFAULT_ABOUT.highlights],
      delivery_options: Array.isArray(saved.delivery_options) ? saved.delivery_options : [...DEFAULT_ABOUT.delivery_options]
    };
  },

  updateAboutContent: (updates) => {
    const db = loadDatabase();
    if (!db.settings) db.settings = {};
    const current = dbOps.getAboutContent();
    const nextAbout = {
      ...current,
      ...updates,
      updated_at: new Date().toISOString()
    };
    db.settings.about = nextAbout;
    saveDatabase(db);
    return nextAbout;
  },

  // Site Controls: Maintenance Mode, Announcement Banner, Bulk Discount, Launch Effect
  getSiteSettings: () => {
    const db = loadDatabase();
    const saved = db.settings?.site && typeof db.settings.site === 'object' ? db.settings.site : {};
    return {
      maintenance: {
        ...DEFAULT_SITE_SETTINGS.maintenance,
        ...(saved.maintenance && typeof saved.maintenance === 'object' ? saved.maintenance : {})
      },
      announcement: {
        ...DEFAULT_SITE_SETTINGS.announcement,
        ...(saved.announcement && typeof saved.announcement === 'object' ? saved.announcement : {})
      },
      bulk_discount: normalizeBulkDiscount(saved.bulk_discount),
      launch: {
        ...DEFAULT_SITE_SETTINGS.launch,
        ...(saved.launch && typeof saved.launch === 'object' ? saved.launch : {})
      },
      updated_at: saved.updated_at || null
    };
  },

  updateSiteSection: (section, updates) => {
    const allowedSections = new Set(['maintenance', 'announcement', 'bulk_discount', 'launch']);
    if (!allowedSections.has(section)) {
      throw new Error(`Invalid site settings section: ${section}`);
    }
    const db = loadDatabase();
    if (!db.settings) db.settings = {};
    const current = dbOps.getSiteSettings();
    const nextSection = section === 'bulk_discount'
      ? normalizeBulkDiscount({ ...current.bulk_discount, ...updates })
      : { ...current[section], ...updates };
    const nextSite = {
      ...current,
      [section]: nextSection,
      updated_at: new Date().toISOString()
    };
    db.settings.site = nextSite;
    saveDatabase(db);
    return nextSite;
  },

  // Transactions CRUD
  getAllTransactions: async () => {
    const db = loadDatabase();
    return db.transactions.filter((t) => t && t.title && (t.image_url || t.image));
  },

  getTransactionById: async (id) => {
    const transactions = await dbOps.getAllTransactions();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    return transactions.find((t) => Number(t.id) === targetId || String(t.id).trim() === targetStr);
  },

  createTransaction: (data) => {
    const db = loadDatabase();
    const maxId = db.transactions.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
    const newTx = {
      id: maxId + 1,
      title: data.title,
      subtitle: data.subtitle,
      location: data.location || 'Cebu',
      category: data.category || 'Meetups',
      badge: data.badge || 'Handover',
      note: data.note || '',
      image_url: data.image_url,
      is_featured: data.is_featured !== undefined ? Boolean(data.is_featured) : true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.transactions.unshift(newTx);
    saveDatabase(db);
    return newTx;
  },

  updateTransaction: (id, updates) => {
    const db = loadDatabase();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    const index = db.transactions.findIndex((t) => t && (Number(t.id) === targetId || String(t.id).trim() === targetStr));
    if (index === -1) return null;

    const existing = db.transactions[index];
    const allowedKeys = ['title', 'subtitle', 'location', 'category', 'badge', 'note', 'image_url', 'is_featured'];
    const cleanedUpdates = {};
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        cleanedUpdates[key] = updates[key];
      }
    }

    const updated = {
      ...existing,
      ...cleanedUpdates,
      id: existing.id,
      is_featured: cleanedUpdates.is_featured !== undefined
        ? Boolean(cleanedUpdates.is_featured)
        : (existing.is_featured !== undefined ? existing.is_featured : true),
      updated_at: new Date().toISOString()
    };

    db.transactions[index] = updated;
    saveDatabase(db);
    return updated;
  },

  deleteTransaction: (id) => {
    const db = loadDatabase();
    const targetId = Number(id);
    const targetStr = String(id).trim();
    const index = db.transactions.findIndex((t) => t && (Number(t.id) === targetId || String(t.id).trim() === targetStr));
    if (index === -1) return null;

    const removed = db.transactions.splice(index, 1)[0];
    saveDatabase(db);
    return removed;
  }
};

module.exports = dbOps;
