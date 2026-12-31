const express = require('express');
const multer = require('multer');
const path = require('path');
const dbOps = require('../db');
const { requireAdminAuth, csrfOriginCheck } = require('../middleware/auth');
const {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_IMAGE_EXT_RE,
  isSafeImageUrl,
  hasValidImageMagicBytes,
  parseBoundedString,
  parseBoundedNumber
} = require('../utils/security');
const {
  serializeAbout,
  resolveAboutImageRef,
  getBulkDiscountSets,
  isSingleBulkDiscountSetActive,
  isBulkDiscountActive
} = require('../utils/media');

const router = express.Router();

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_BRANDS = 50;
const MAX_LIST_ITEMS = 12;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_EXT_RE.test(ext) && ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Only JPG, JPEG, PNG, and WebP image formats are supported.');
    err.status = 400;
    return cb(err);
  }
});

function parseStringListInput(raw, { maxItems = MAX_LIST_ITEMS, maxLen = 160 } = {}) {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = raw.split('\n');
    }
  }
  if (!Array.isArray(list)) return null;

  const cleaned = [];
  for (const item of list) {
    if (typeof item !== 'string') return null;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxLen) return null;
    cleaned.push(trimmed);
  }
  if (cleaned.length > maxItems) return null;
  return cleaned;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_PHONE_CHARS_RE = /^[+\d()\s.-]*$/;

function parseOptionalHttpsUrl(raw, maxLen = 300) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (typeof raw !== 'string') return { ok: false, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > maxLen) return { ok: false, value: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return { ok: false, value: '' };
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, value: '' };
  }
}

// GET /api/settings/brands - Public list of managed brands
router.get('/settings/brands', (req, res) => {
  try {
    const brands = dbOps.getManagedBrands();
    return res.json({ brands });
  } catch (err) {
    console.error('Error fetching managed brands:', err.message);
    return res.status(500).json({ error: 'Failed to fetch watch brands.' });
  }
});

// PUT /api/settings/brands - Admin update managed brands (Protected)
router.put('/settings/brands', requireAdminAuth, csrfOriginCheck, (req, res) => {
  try {
    const rawBrands = req.body?.brands;
    if (!Array.isArray(rawBrands) || rawBrands.length === 0) {
      return res.status(400).json({ error: 'Please keep at least one watch brand.' });
    }
    if (rawBrands.length > MAX_BRANDS) {
      return res.status(400).json({ error: `A maximum of ${MAX_BRANDS} brands is allowed.` });
    }

    const seen = new Set();
    const cleanedBrands = [];
    for (const entry of rawBrands) {
      const parsed = parseBoundedString(entry, { maxLen: 60, required: true });
      if (!parsed.ok) {
        return res.status(400).json({ error: 'Each brand name must be between 1 and 60 characters.' });
      }
      const key = parsed.value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleanedBrands.push(parsed.value);
    }

    if (cleanedBrands.length === 0) {
      return res.status(400).json({ error: 'Please keep at least one watch brand.' });
    }

    let rename = null;
    if (req.body?.rename && typeof req.body.rename === 'object') {
      const fromRes = parseBoundedString(req.body.rename.from, { maxLen: 60, required: true });
      const toRes = parseBoundedString(req.body.rename.to, { maxLen: 60, required: true });
      if (fromRes.ok && toRes.ok) {
        rename = { from: fromRes.value, to: toRes.value };
      }
    }

    const result = dbOps.updateManagedBrands(cleanedBrands, rename);
    return res.json({
      message: 'Watch brands updated successfully.',
      brands: result.brands,
      updatedWatchesCount: result.updatedWatchesCount
    });
  } catch (err) {
    console.error('Error updating managed brands:', err.message);
    return res.status(500).json({ error: 'Failed to update watch brands.' });
  }
});

// GET /api/settings/about - Public About page details
router.get('/settings/about', (req, res) => {
  try {
    const about = dbOps.getAboutContent();
    return res.json({ about: serializeAbout(about) });
  } catch (err) {
    console.error('Error fetching about content:', err.message);
    return res.status(500).json({ error: 'Failed to fetch About page details.' });
  }
});

// PUT /api/settings/about - Admin update About page details (Protected)
router.put('/settings/about', requireAdminAuth, csrfOriginCheck, upload.single('owner_image'), (req, res) => {
  try {
    const existing = dbOps.getAboutContent();
    const titleRes = parseBoundedString(req.body?.title, { maxLen: 120 });
    const locationRes = parseBoundedString(req.body?.location_title, { maxLen: 220 });
    const scheduleRes = parseBoundedString(req.body?.schedule_note, { maxLen: 260 });
    const badgeRes = parseBoundedString(req.body?.owner_badge, { maxLen: 60 });
    const ownerNameRes = parseBoundedString(req.body?.owner_name, { maxLen: 80 });
    const bioRes = parseBoundedString(req.body?.owner_bio, { maxLen: 1500 });
    const phoneRes = parseBoundedString(req.body?.phone, { maxLen: 40 });
    const whatsappRes = parseBoundedString(req.body?.whatsapp_number, { maxLen: 30 });
    const emailRes = parseBoundedString(req.body?.contact_email, { maxLen: 160 });
    const messengerRes = parseOptionalHttpsUrl(req.body?.messenger_url);
    const facebookRes = parseOptionalHttpsUrl(req.body?.facebook_url);
    const instagramRes = parseOptionalHttpsUrl(req.body?.instagram_url);
    const tiktokRes = parseOptionalHttpsUrl(req.body?.tiktok_url);

    if (!titleRes.ok || !locationRes.ok || !scheduleRes.ok || !badgeRes.ok || !ownerNameRes.ok || !bioRes.ok) {
      return res.status(400).json({ error: 'One or more About page text fields are invalid or too long.' });
    }
    if (!phoneRes.ok || (phoneRes.value && !SAFE_PHONE_CHARS_RE.test(phoneRes.value))) {
      return res.status(400).json({ error: 'Invalid phone number format.' });
    }
    if (!whatsappRes.ok || (whatsappRes.value && !SAFE_PHONE_CHARS_RE.test(whatsappRes.value))) {
      return res.status(400).json({ error: 'Invalid WhatsApp number format.' });
    }
    if (!emailRes.ok || (emailRes.value && !SIMPLE_EMAIL_RE.test(emailRes.value))) {
      return res.status(400).json({ error: 'Invalid contact email address.' });
    }
    if (!messengerRes.ok || !facebookRes.ok || !instagramRes.ok || !tiktokRes.ok) {
      return res.status(400).json({ error: 'Social and Messenger links must start with https:// (or be left empty).' });
    }

    const updates = {};
    if (titleRes.value !== undefined) updates.title = titleRes.value || 'About Watch Lab Cebu';
    if (locationRes.value !== undefined) updates.location_title = locationRes.value;
    if (scheduleRes.value !== undefined) updates.schedule_note = scheduleRes.value;
    if (badgeRes.value !== undefined) updates.owner_badge = badgeRes.value || 'MEET THE OWNER';
    if (ownerNameRes.value !== undefined) updates.owner_name = ownerNameRes.value;
    if (bioRes.value !== undefined) updates.owner_bio = bioRes.value;
    if (phoneRes.value !== undefined) updates.phone = phoneRes.value;
    if (whatsappRes.value !== undefined) updates.whatsapp_number = whatsappRes.value.replace(/\D/g, '');
    if (emailRes.value !== undefined) updates.contact_email = emailRes.value;
    if (messengerRes.value !== undefined) updates.messenger_url = messengerRes.value;
    if (facebookRes.value !== undefined) updates.facebook_url = facebookRes.value;
    if (instagramRes.value !== undefined) updates.instagram_url = instagramRes.value;
    if (tiktokRes.value !== undefined) updates.tiktok_url = tiktokRes.value;

    if (req.body?.highlights !== undefined) {
      const highlights = parseStringListInput(req.body.highlights, { maxItems: 10, maxLen: 120 });
      if (highlights === null) {
        return res.status(400).json({ error: 'Invalid highlights list (max 10 items, 120 chars each).' });
      }
      updates.highlights = highlights;
    }

    if (req.body?.delivery_options !== undefined) {
      const deliveryOptions = parseStringListInput(req.body.delivery_options, { maxItems: 10, maxLen: 160 });
      if (deliveryOptions === null) {
        return res.status(400).json({ error: 'Invalid delivery options list (max 10 items, 160 chars each).' });
      }
      updates.delivery_options = deliveryOptions;
    }

    if (req.file) {
      if (!hasValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
        return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
      }
      updates.owner_image_url = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    } else if (typeof req.body?.owner_image_url === 'string' && req.body.owner_image_url.trim()) {
      const candidate = resolveAboutImageRef(req.body.owner_image_url.trim(), existing);
      if (candidate !== existing.owner_image_url && !isSafeImageUrl(candidate)) {
        return res.status(400).json({ error: 'Invalid owner photo URL. Only HTTPS URLs, /owner-bea.jpg, /uploads paths, or JPG/PNG/WebP data URLs are allowed.' });
      }
      updates.owner_image_url = candidate;
    }

    const updated = dbOps.updateAboutContent(updates);
    return res.json({
      message: 'About page updated successfully.',
      about: serializeAbout(updated)
    });
  } catch (err) {
    console.error('Error updating about content:', err.message);
    return res.status(500).json({ error: 'Failed to update About page details.' });
  }
});

function parseOptionalIsoDate(raw) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (typeof raw !== 'string') return { ok: false, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return { ok: false, value: '' };
  return { ok: true, value: new Date(ms).toISOString() };
}

function parseOptionalLink(raw, maxLen = 300) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (typeof raw !== 'string') return { ok: false, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > maxLen) return { ok: false, value: '' };
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return { ok: false, value: '' };
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, value: '' };
  }
}

function buildPublicSiteResponse(site) {
  const nowMs = Date.now();
  const sets = getBulkDiscountSets(site.bulk_discount).map((set) => ({
    ...set,
    is_active: isSingleBulkDiscountSetActive(set, nowMs)
  }));
  return {
    ...site,
    bulk_discount: {
      ...site.bulk_discount,
      sets,
      is_active: isBulkDiscountActive({ sets }, nowMs)
    },
    server_time: new Date(nowMs).toISOString()
  };
}

const MAX_BULK_DISCOUNT_SETS = 20;

function validateBulkDiscountSetInput(rawSet, existingSet, index = 0) {
  const src = rawSet && typeof rawSet === 'object' ? rawSet : {};
  const fallbackId = existingSet?.id || `set-${index + 1}`;
  const rawId = typeof src.id === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(src.id.trim())
    ? src.id.trim()
    : fallbackId;
  const nameRes = parseBoundedString(src.name, { maxLen: 60 });
  const labelRes = parseBoundedString(src.label, { maxLen: 32 });
  const discountType = src.discount_type !== undefined
    ? (src.discount_type === 'fixed' ? 'fixed' : 'percent')
    : (existingSet?.discount_type === 'fixed' ? 'fixed' : 'percent');
  const maxVal = discountType === 'percent' ? 90 : 10000000;
  const valRes = parseBoundedNumber(src.discount_value, { min: 0, max: maxVal });
  const allowedScopes = new Set(['all', 'brand', 'condition', 'selected']);
  const scope = allowedScopes.has(src.scope) ? src.scope : 'all';
  const brandRes = parseBoundedString(src.brand, { maxLen: 60 });
  const allowedConditions = new Set(['', 'Brand New', 'Pre-Owned']);
  const condition = allowedConditions.has(src.condition) ? src.condition : '';
  const scheduleEnabled = src.schedule_enabled === true;
  const startRes = parseOptionalIsoDate(src.start_at);
  const endRes = parseOptionalIsoDate(src.end_at);
  const enabled = src.enabled === true;

  const displayName = (nameRes.ok && nameRes.value && nameRes.value.trim())
    ? nameRes.value.trim()
    : (existingSet?.name || `Discount Set ${index + 1}`);

  if (!nameRes.ok || !labelRes.ok || !brandRes.ok) {
    return { ok: false, error: `Invalid name, label, or brand for "${displayName}".` };
  }
  if (!valRes.ok) {
    return {
      ok: false,
      error: discountType === 'percent'
        ? `Percentage discount for "${displayName}" must be between 1% and 90%.`
        : `Fixed discount amount for "${displayName}" must be valid.`
    };
  }
  if (enabled && (!valRes.value || valRes.value <= 0)) {
    return { ok: false, error: `Please enter a discount value greater than 0 for "${displayName}".` };
  }
  if (!startRes.ok || !endRes.ok) {
    return { ok: false, error: `Invalid schedule start or end date for "${displayName}".` };
  }
  if (scheduleEnabled && startRes.value && endRes.value && Date.parse(endRes.value) <= Date.parse(startRes.value)) {
    return { ok: false, error: `Schedule end date must be after the start date for "${displayName}".` };
  }

  let watchIds = [];
  if (Array.isArray(src.watch_ids)) {
    watchIds = src.watch_ids
      .slice(0, 200)
      .map((id) => String(id).trim())
      .filter((id) => /^[A-Za-z0-9_-]{1,32}$/.test(id));
  }
  if (enabled && scope === 'brand' && !(brandRes.value && brandRes.value.trim())) {
    return { ok: false, error: `Please select a brand for "${displayName}".` };
  }
  if (enabled && scope === 'condition' && !condition) {
    return { ok: false, error: `Please select a condition for "${displayName}".` };
  }
  if (enabled && scope === 'selected' && watchIds.length === 0) {
    return { ok: false, error: `Please pick at least one watch for "${displayName}".` };
  }

  return {
    ok: true,
    value: {
      id: rawId,
      name: displayName,
      enabled,
      label: (labelRes.value && labelRes.value.trim()) ? labelRes.value.trim().toUpperCase() : 'SALE',
      discount_type: discountType,
      discount_value: valRes.value ?? 0,
      scope,
      brand: scope === 'brand' ? (brandRes.value || '') : '',
      condition: scope === 'condition' ? condition : '',
      watch_ids: scope === 'selected' ? watchIds : [],
      schedule_enabled: scheduleEnabled,
      start_at: scheduleEnabled ? (startRes.value || '') : '',
      end_at: scheduleEnabled ? (endRes.value || '') : ''
    }
  };
}

// GET /api/settings/site - Public site controls (maintenance, announcement, bulk discount status, launch)
router.get('/settings/site', (req, res) => {
  try {
    const site = dbOps.getSiteSettings();
    return res.json(buildPublicSiteResponse(site));
  } catch (err) {
    console.error('Error fetching site settings:', err.message);
    return res.status(500).json({ error: 'Failed to fetch site settings.' });
  }
});

// PUT /api/settings/maintenance - Admin toggle/update maintenance mode
router.put('/settings/maintenance', requireAdminAuth, csrfOriginCheck, (req, res) => {
  try {
    const enabled = req.body?.enabled === true;
    const titleRes = parseBoundedString(req.body?.title, { maxLen: 100 });
    const messageRes = parseBoundedString(req.body?.message, { maxLen: 500 });
    const etaRes = parseBoundedString(req.body?.eta_text, { maxLen: 100 });

    if (!titleRes.ok || !messageRes.ok || !etaRes.ok) {
      return res.status(400).json({ error: 'One or more maintenance fields are invalid or too long.' });
    }

    const updated = dbOps.updateSiteSection('maintenance', {
      enabled,
      ...(titleRes.value !== undefined ? { title: titleRes.value || "We'll Be Right Back" } : {}),
      ...(messageRes.value !== undefined ? { message: messageRes.value } : {}),
      ...(etaRes.value !== undefined ? { eta_text: etaRes.value } : {})
    });

    return res.json({
      message: enabled ? 'Maintenance mode enabled.' : 'Maintenance mode disabled.',
      ...buildPublicSiteResponse(updated)
    });
  } catch (err) {
    console.error('Error updating maintenance mode:', err.message);
    return res.status(500).json({ error: 'Failed to update maintenance mode.' });
  }
});

// PUT /api/settings/announcement - Admin update announcement banner
router.put('/settings/announcement', requireAdminAuth, csrfOriginCheck, (req, res) => {
  try {
    const enabled = req.body?.enabled === true;
    const messageRes = parseBoundedString(req.body?.message, { maxLen: 220 });
    const linkLabelRes = parseBoundedString(req.body?.link_label, { maxLen: 50 });
    const linkUrlRes = parseOptionalLink(req.body?.link_url);
    const allowedStyles = new Set(['maroon', 'gold', 'dark']);
    const style = allowedStyles.has(req.body?.style) ? req.body.style : 'maroon';

    if (!messageRes.ok || !linkLabelRes.ok) {
      return res.status(400).json({ error: 'Announcement text or link label is too long.' });
    }
    if (!linkUrlRes.ok) {
      return res.status(400).json({ error: 'Link URL must start with https:// or be an internal path like /collection.' });
    }
    if (enabled && !(messageRes.value && messageRes.value.trim())) {
      return res.status(400).json({ error: 'Please enter an announcement message before turning the banner on.' });
    }

    const updated = dbOps.updateSiteSection('announcement', {
      enabled,
      ...(messageRes.value !== undefined ? { message: messageRes.value } : {}),
      ...(linkUrlRes.value !== undefined ? { link_url: linkUrlRes.value } : {}),
      ...(linkLabelRes.value !== undefined ? { link_label: linkLabelRes.value } : {}),
      style
    });

    return res.json({
      message: enabled ? 'Announcement banner enabled.' : 'Announcement banner updated.',
      ...buildPublicSiteResponse(updated)
    });
  } catch (err) {
    console.error('Error updating announcement banner:', err.message);
    return res.status(500).json({ error: 'Failed to update announcement banner.' });
  }
});

// PUT /api/settings/bulk-discount - Admin configure one or multiple bulk discount sets & schedules
router.put('/settings/bulk-discount', requireAdminAuth, csrfOriginCheck, (req, res) => {
  try {
    const existingBulk = dbOps.getSiteSettings().bulk_discount;
    const existingSets = Array.isArray(existingBulk.sets) && existingBulk.sets.length > 0
      ? existingBulk.sets
      : [existingBulk];

    let nextSets = [];
    let requestedActiveId = typeof req.body?.active_set_id === 'string'
      ? req.body.active_set_id.trim()
      : existingBulk.active_set_id;

    if (Array.isArray(req.body?.sets)) {
      if (req.body.sets.length === 0) {
        return res.status(400).json({ error: 'Keep at least one bulk discount set.' });
      }
      if (req.body.sets.length > MAX_BULK_DISCOUNT_SETS) {
        return res.status(400).json({ error: `You can save up to ${MAX_BULK_DISCOUNT_SETS} bulk discount sets.` });
      }

      const seenIds = new Set();
      for (let i = 0; i < req.body.sets.length; i += 1) {
        const rawSet = req.body.sets[i];
        const matchExisting = existingSets.find((s) => rawSet?.id && s.id === rawSet.id) || null;
        const result = validateBulkDiscountSetInput(rawSet, matchExisting, i);
        if (!result.ok) {
          return res.status(400).json({ error: result.error });
        }
        let uniqueId = result.value.id;
        if (seenIds.has(uniqueId)) {
          uniqueId = `${uniqueId.slice(0, 40)}-${i + 1}`;
        }
        seenIds.add(uniqueId);
        nextSets.push({ ...result.value, id: uniqueId });
      }
    } else {
      // Legacy single-set update payload: update the first set without dropping other sets
      const result = validateBulkDiscountSetInput(req.body, existingSets[0], 0);
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      nextSets = [result.value, ...existingSets.slice(1)];
      requestedActiveId = result.value.id;
    }

    const activeSet = nextSets.find((s) => s.id === requestedActiveId)
      || nextSets.find((s) => s.enabled)
      || nextSets[0];

    const updated = dbOps.updateSiteSection('bulk_discount', {
      active_set_id: activeSet.id,
      sets: nextSets
    });

    return res.json({
      message: 'Bulk discount settings saved.',
      ...buildPublicSiteResponse(updated)
    });
  } catch (err) {
    console.error('Error updating bulk discount:', err.message);
    return res.status(500).json({ error: 'Failed to update bulk discount settings.' });
  }
});

// PUT /api/settings/launch - Admin configure January 3 timepiece launch effect
router.put('/settings/launch', requireAdminAuth, csrfOriginCheck, (req, res) => {
  try {
    const enabled = req.body?.enabled === true;
    const allowedModes = new Set(['countdown_with_preview', 'strict_lock', 'reveal_only']);
    const mode = allowedModes.has(req.body?.mode) ? req.body.mode : 'strict_lock';
    const launchAtRes = parseOptionalIsoDate(req.body?.launch_at);
    const headlineRes = parseBoundedString(req.body?.headline, { maxLen: 100 });
    const subtitleRes = parseBoundedString(req.body?.subtitle, { maxLen: 300 });
    const showOpeningEffect = req.body?.show_opening_effect !== false;

    if (!launchAtRes.ok || !headlineRes.ok || !subtitleRes.ok) {
      return res.status(400).json({ error: 'One or more launch settings are invalid.' });
    }

    const updated = dbOps.updateSiteSection('launch', {
      enabled,
      mode,
      ...(launchAtRes.value !== undefined && launchAtRes.value !== '' ? { launch_at: launchAtRes.value } : {}),
      ...(headlineRes.value !== undefined ? { headline: headlineRes.value || 'Opening January 3, 2027' } : {}),
      ...(subtitleRes.value !== undefined ? { subtitle: subtitleRes.value } : {}),
      show_opening_effect: showOpeningEffect
    });

    return res.json({
      message: 'Launch settings saved.',
      ...buildPublicSiteResponse(updated)
    });
  } catch (err) {
    console.error('Error updating launch settings:', err.message);
    return res.status(500).json({ error: 'Failed to update launch settings.' });
  }
});

module.exports = router;
