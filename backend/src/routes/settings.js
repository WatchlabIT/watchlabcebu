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
  parseBoundedString
} = require('../utils/security');
const { serializeAbout, resolveAboutImageRef } = require('../utils/media');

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

module.exports = router;
