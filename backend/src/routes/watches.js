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
const { serializeWatch, serializeWatchWithBulk, resolveWatchImageRefs } = require('../utils/media');

const router = express.Router();

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB per image
const MAX_UPLOAD_FILES = 10;
const MAX_BATCH_IMPORT_ITEMS = 200;
const ALLOWED_CONDITIONS = new Set(['Brand New', 'Pre-Owned']);
const ALLOWED_GENDERS = new Set(['Unisex', 'Men', 'Women']);
const DEFAULT_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000';

// Use memoryStorage so untrusted uploads are never written directly to disk
// and can be verified via magic bytes before base64 encoding.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_UPLOAD_FILES },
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

function encodeVerifiedImage(file) {
  if (!file || !file.buffer || !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
    return null;
  }
  return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
}

function parseImageArrayInput(rawImages, rawSingleUrl) {
  let list = [];
  if (rawImages !== undefined && rawImages !== null && rawImages !== '') {
    if (Array.isArray(rawImages)) {
      list = rawImages;
    } else if (typeof rawImages === 'string') {
      try {
        const parsed = JSON.parse(rawImages);
        list = Array.isArray(parsed) ? parsed : [rawImages];
      } catch {
        list = [rawImages];
      }
    } else {
      return null;
    }
  } else if (rawSingleUrl !== undefined && rawSingleUrl !== null && rawSingleUrl !== '') {
    if (typeof rawSingleUrl !== 'string') return null;
    list = [rawSingleUrl];
  }

  return list
    .filter((entry) => typeof entry === 'string' && entry.trim() !== '')
    .map((entry) => entry.trim());
}

function applyImageOrder(urlImages, fileImages, rawOrder) {
  const combined = [...urlImages, ...fileImages];
  if (typeof rawOrder !== 'string' || !rawOrder.trim()) return combined;
  try {
    const tokens = JSON.parse(rawOrder);
    if (!Array.isArray(tokens) || tokens.length !== combined.length) return combined;
    const seen = new Set();
    const ordered = [];
    for (const token of tokens) {
      if (typeof token !== 'string' || seen.has(token)) return combined;
      seen.add(token);
      if (token.startsWith('u:')) {
        const idx = Number(token.slice(2));
        if (!Number.isInteger(idx) || idx < 0 || idx >= urlImages.length) return combined;
        ordered.push(urlImages[idx]);
      } else if (token.startsWith('f:')) {
        const idx = Number(token.slice(2));
        if (!Number.isInteger(idx) || idx < 0 || idx >= fileImages.length) return combined;
        ordered.push(fileImages[idx]);
      } else {
        return combined;
      }
    }
    return ordered;
  } catch {
    return combined;
  }
}

// GET /api/watches - Public watch catalog listing with brand, condition, and search filters
router.get('/watches', async (req, res) => {
  try {
    const brand = typeof req.query.brand === 'string' ? req.query.brand : undefined;
    const condition = typeof req.query.condition === 'string' ? req.query.condition : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const watches = await dbOps.getAllWatches({ brand, condition, search });
    const bulkDiscount = dbOps.getSiteSettings().bulk_discount;
    return res.json({
      count: watches.length,
      watches: watches.map((w) => serializeWatchWithBulk(w, bulkDiscount))
    });
  } catch (err) {
    console.error('Error fetching watches:', err.message);
    return res.status(500).json({ error: 'Failed to fetch watch catalog.' });
  }
});

// GET /api/watches/new-arrivals - Public endpoint for newest watch listings
router.get('/watches/new-arrivals', async (req, res) => {
  try {
    const parsedLimit = parseBoundedNumber(req.query.limit, { min: 1, max: 50, integer: true });
    const limit = parsedLimit.ok && parsedLimit.value !== undefined ? parsedLimit.value : 4;
    const watches = await dbOps.getNewArrivals(limit);
    const bulkDiscount = dbOps.getSiteSettings().bulk_discount;
    return res.json({
      count: watches.length,
      watches: watches.map((w) => serializeWatchWithBulk(w, bulkDiscount))
    });
  } catch (err) {
    console.error('Error fetching new arrivals:', err.message);
    return res.status(500).json({ error: 'Failed to fetch new arrivals.' });
  }
});

// GET /api/watches/brands - Public endpoint for dynamically generated brand filter list
router.get('/watches/brands', async (req, res) => {
  try {
    const brands = await dbOps.getUniqueBrands();
    return res.json({ brands });
  } catch (err) {
    console.error('Error fetching brands:', err.message);
    return res.status(500).json({ error: 'Failed to fetch watch brands.' });
  }
});

// GET /api/watches/:id - Public single watch detail page data
router.get('/watches/:id', async (req, res) => {
  try {
    const watch = await dbOps.getWatchById(req.params.id);
    if (!watch) {
      return res.status(404).json({ error: 'Watch listing not found.' });
    }
    const bulkDiscount = dbOps.getSiteSettings().bulk_discount;
    return res.json({ watch: serializeWatchWithBulk(watch, bulkDiscount) });
  } catch (err) {
    console.error('Error fetching watch:', err.message);
    return res.status(500).json({ error: 'Failed to fetch watch details.' });
  }
});

// GET /api/admin/stats - Admin dashboard metrics (Protected)
router.get('/admin/stats', requireAdminAuth, async (req, res) => {
  try {
    const stats = await dbOps.getInventoryStats();
    return res.json({ stats });
  } catch (err) {
    console.error('Error fetching stats:', err.message);
    return res.status(500).json({ error: 'Failed to fetch admin stats.' });
  }
});

// POST /api/upload - Admin image upload endpoint (Protected)
router.post('/upload', requireAdminAuth, csrfOriginCheck, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file uploaded.' });
  }
  const imageUrl = encodeVerifiedImage(req.file);
  if (!imageUrl) {
    return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
  }
  return res.json({ message: 'Image uploaded successfully.', image_url: imageUrl });
});

// POST /api/watches/batch-import - Admin batch import watches from Excel/CSV (Protected)
router.post(
  '/watches/batch-import',
  requireAdminAuth,
  csrfOriginCheck,
  express.json({ limit: '10mb' }),
  async (req, res) => {
    try {
      const { items } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'No watch items provided for import.' });
      }
      if (items.length > MAX_BATCH_IMPORT_ITEMS) {
        return res.status(400).json({ error: `Batch import is limited to ${MAX_BATCH_IMPORT_ITEMS} items per request.` });
      }

      const createdWatches = [];
      let skippedCount = 0;

      for (const item of items) {
        if (!item || typeof item !== 'object') {
          skippedCount++;
          continue;
        }
        const nameRes = parseBoundedString(item.name, { maxLen: 200, required: true });
        const brandRes = parseBoundedString(item.brand, { maxLen: 100, required: true });
        const priceRes = parseBoundedNumber(item.price, { min: 0, max: 100000000, required: true });
        const stockRes = parseBoundedNumber(
          item.stock !== undefined ? item.stock : 1,
          { min: 0, max: 100000, integer: true }
        );
        const descRes = parseBoundedString(
          typeof item.description === 'string' && item.description.trim()
            ? item.description
            : 'Watch details provided via Excel import.',
          { maxLen: 5000, required: true }
        );

        if (!nameRes.ok || !brandRes.ok || !priceRes.ok || !stockRes.ok || !descRes.ok) {
          skippedCount++;
          continue;
        }

        const condition = typeof item.condition === 'string' && ALLOWED_CONDITIONS.has(item.condition.trim())
          ? item.condition.trim()
          : 'Brand New';
        const gender = typeof item.gender === 'string' && ALLOWED_GENDERS.has(item.gender.trim())
          ? item.gender.trim()
          : 'Unisex';

        const candidateUrl = item.image_url || item.image || item['Image Link'] || item['Image URL'] || '';
        const rawImages = Array.isArray(item.images) ? item.images : (candidateUrl ? [candidateUrl] : []);
        const safeImages = rawImages
          .filter((u) => isSafeImageUrl(u))
          .slice(0, MAX_UPLOAD_FILES);
        const finalImages = safeImages.length > 0 ? safeImages : [DEFAULT_FALLBACK_IMAGE];

        const rawPrice = priceRes.value;
        const origRes = parseBoundedNumber(item.original_price, { min: 0, max: 100000000 });
        const itemOnSale = Boolean(
          (item.is_on_sale === true || item.is_on_sale === 'true' || String(item.is_on_sale || '').toLowerCase() === 'yes') &&
          origRes.ok &&
          origRes.value !== undefined &&
          origRes.value > rawPrice
        );

        const w = dbOps.createWatch({
          name: nameRes.value,
          brand: brandRes.value,
          price: rawPrice,
          original_price: itemOnSale ? origRes.value : null,
          is_on_sale: itemOnSale,
          stock: stockRes.value !== undefined ? stockRes.value : 1,
          condition,
          gender,
          description: descRes.value,
          image_url: finalImages[0],
          images: finalImages,
          is_featured: Boolean(item.is_featured)
        });
        createdWatches.push(w);
      }

      return res.json({
        message: `Successfully imported ${createdWatches.length} watch listings.` +
          (skippedCount > 0 ? ` (${skippedCount} invalid rows skipped.)` : ''),
        importedCount: createdWatches.length,
        skippedCount
      });
    } catch (err) {
      console.error('Batch import error:', err.message);
      return res.status(500).json({ error: 'Failed to import watches.' });
    }
  }
);

// POST /api/watches - Admin create watch listing (Protected, supports JSON or multipart)
router.post('/watches', requireAdminAuth, csrfOriginCheck, upload.any(), async (req, res) => {
  try {
    const nameRes = parseBoundedString(req.body?.name, { maxLen: 200, required: true });
    const brandRes = parseBoundedString(req.body?.brand, { maxLen: 100, required: true });
    const priceRes = parseBoundedNumber(req.body?.price, { min: 0, max: 100000000, required: true });
    const stockRes = parseBoundedNumber(req.body?.stock, { min: 0, max: 100000, integer: true, required: true });
    const conditionRes = parseBoundedString(req.body?.condition, { maxLen: 30, required: true });
    const descRes = parseBoundedString(req.body?.description, { maxLen: 5000, required: true });
    const genderRes = parseBoundedString(req.body?.gender || 'Unisex', { maxLen: 20 });

    if (!nameRes.ok) return res.status(400).json({ error: 'Valid Watch Name is required (max 200 chars).' });
    if (!brandRes.ok) return res.status(400).json({ error: 'Valid Watch Brand is required (max 100 chars).' });
    if (!priceRes.ok) return res.status(400).json({ error: 'Valid Price is required.' });
    if (!stockRes.ok) return res.status(400).json({ error: 'Valid integer Stock Quantity is required.' });
    if (!conditionRes.ok || !ALLOWED_CONDITIONS.has(conditionRes.value)) {
      return res.status(400).json({ error: 'Condition must be either "Brand New" or "Pre-Owned".' });
    }
    if (!descRes.ok) return res.status(400).json({ error: 'Valid Watch Description is required (max 5000 chars).' });

    const rawImages = parseImageArrayInput(req.body?.images, req.body?.image_url);
    if (rawImages === null) {
      return res.status(400).json({ error: 'Invalid images format.' });
    }

    const urlImages = [];
    for (const url of rawImages) {
      if (!isSafeImageUrl(url)) {
        return res.status(400).json({ error: 'Invalid image URL. Only HTTPS URLs, /uploads paths, or JPG/PNG/WebP data URLs are allowed.' });
      }
      urlImages.push(url);
    }

    const fileImages = [];
    if (Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        const dataUrl = encodeVerifiedImage(file);
        if (!dataUrl) {
          return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
        }
        fileImages.push(dataUrl);
      }
    }

    const images = applyImageOrder(urlImages, fileImages, req.body?.image_order);

    if (images.length === 0) {
      return res.status(400).json({ error: 'Watch image is required (upload file or provide HTTPS image URL).' });
    }
    if (images.length > MAX_UPLOAD_FILES) {
      return res.status(400).json({ error: `A maximum of ${MAX_UPLOAD_FILES} images is allowed per watch.` });
    }

    const isOnSaleBool = req.body?.is_on_sale === true || req.body?.is_on_sale === 'true' || req.body?.is_on_sale === 1 || req.body?.is_on_sale === '1';
    const originalPriceRes = parseBoundedNumber(req.body?.original_price, { min: 0, max: 100000000 });
    if (!originalPriceRes.ok) {
      return res.status(400).json({ error: 'Invalid Original Price.' });
    }
    if (isOnSaleBool && (originalPriceRes.value === undefined || originalPriceRes.value <= priceRes.value)) {
      return res.status(400).json({ error: 'Original price must be higher than the sale price when marked On Sale.' });
    }

    const isFeaturedBool =
      req.body?.is_featured === true ||
      req.body?.is_featured === 'true' ||
      req.body?.is_featured === 'TRUE' ||
      req.body?.is_featured === 1 ||
      req.body?.is_featured === '1';
    const isNewArrivalBool =
      req.body?.is_new_arrival === true ||
      req.body?.is_new_arrival === 'true' ||
      req.body?.is_new_arrival === 'TRUE' ||
      req.body?.is_new_arrival === 1 ||
      req.body?.is_new_arrival === '1';

    const newWatch = dbOps.createWatch({
      name: nameRes.value,
      brand: brandRes.value,
      price: priceRes.value,
      original_price: isOnSaleBool ? originalPriceRes.value : null,
      is_on_sale: isOnSaleBool,
      stock: stockRes.value,
      condition: conditionRes.value,
      gender: genderRes.ok && ALLOWED_GENDERS.has(genderRes.value) ? genderRes.value : 'Unisex',
      description: descRes.value,
      image_url: images[0],
      images,
      is_featured: isFeaturedBool,
      is_new_arrival: isNewArrivalBool
    });

    return res.status(201).json({ message: 'Watch created successfully.', watch: serializeWatch(newWatch) });
  } catch (err) {
    console.error('Error creating watch:', err.message);
    return res.status(500).json({ error: 'Failed to create watch listing.' });
  }
});

// PUT /api/watches/:id - Admin update watch listing (Protected)
router.put('/watches/:id', requireAdminAuth, csrfOriginCheck, upload.any(), async (req, res) => {
  try {
    const existingWatch = await dbOps.getWatchById(req.params.id);
    if (!existingWatch) {
      return res.status(404).json({ error: 'Watch listing not found.' });
    }

    const existingUrlSet = new Set(
      [
        ...(Array.isArray(existingWatch.images) ? existingWatch.images : []),
        existingWatch.image_url
      ].filter((u) => typeof u === 'string' && u.trim())
    );

    const nameRes = parseBoundedString(req.body?.name, { maxLen: 200 });
    const brandRes = parseBoundedString(req.body?.brand, { maxLen: 100 });
    const priceRes = parseBoundedNumber(req.body?.price, { min: 0, max: 100000000 });
    const stockRes = parseBoundedNumber(req.body?.stock, { min: 0, max: 100000, integer: true });
    const conditionRes = parseBoundedString(req.body?.condition, { maxLen: 30 });
    const genderRes = parseBoundedString(req.body?.gender, { maxLen: 20 });
    const descRes = parseBoundedString(req.body?.description, { maxLen: 5000 });

    if (!nameRes.ok) return res.status(400).json({ error: 'Invalid Watch Name.' });
    if (!brandRes.ok) return res.status(400).json({ error: 'Invalid Watch Brand.' });
    if (!priceRes.ok) return res.status(400).json({ error: 'Invalid Price.' });
    if (!stockRes.ok) return res.status(400).json({ error: 'Invalid Stock Quantity.' });
    if (!conditionRes.ok || (conditionRes.value !== undefined && !ALLOWED_CONDITIONS.has(conditionRes.value))) {
      return res.status(400).json({ error: 'Condition must be either "Brand New" or "Pre-Owned".' });
    }
    if (!genderRes.ok) return res.status(400).json({ error: 'Invalid Gender.' });
    if (!descRes.ok) return res.status(400).json({ error: 'Invalid Description.' });

    let urlImages = undefined;
    const hasImagesField = req.body?.images !== undefined || req.body?.image_url !== undefined;
    if (hasImagesField) {
      const rawImages = parseImageArrayInput(req.body?.images, req.body?.image_url);
      if (rawImages === null) {
        return res.status(400).json({ error: 'Invalid images format.' });
      }
      urlImages = [];
      const resolvedUrls = resolveWatchImageRefs(rawImages, existingWatch);
      for (const url of resolvedUrls) {
        // Keep unchanged existing URLs intact for backward compatibility; validate any new URL
        if (!existingUrlSet.has(url) && !isSafeImageUrl(url)) {
          return res.status(400).json({ error: 'Invalid image URL. Only HTTPS URLs, /uploads paths, or JPG/PNG/WebP data URLs are allowed.' });
        }
        urlImages.push(url);
      }
    }

    const fileImages = [];
    if (Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        const dataUrl = encodeVerifiedImage(file);
        if (!dataUrl) {
          return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
        }
        fileImages.push(dataUrl);
      }
    }

    const images = (urlImages !== undefined || fileImages.length > 0)
      ? applyImageOrder(urlImages || [], fileImages, req.body?.image_order)
      : undefined;

    if (images && images.length > MAX_UPLOAD_FILES) {
      return res.status(400).json({ error: `A maximum of ${MAX_UPLOAD_FILES} images is allowed per watch.` });
    }

    const isOnSaleDefined = req.body?.is_on_sale !== undefined;
    const isOnSaleBool = req.body?.is_on_sale === true || req.body?.is_on_sale === 'true' || req.body?.is_on_sale === 1 || req.body?.is_on_sale === '1';
    const originalPriceRes = parseBoundedNumber(req.body?.original_price, { min: 0, max: 100000000 });
    if (!originalPriceRes.ok) {
      return res.status(400).json({ error: 'Invalid Original Price.' });
    }

    const updatingPricingFields =
      priceRes.value !== undefined || isOnSaleDefined || originalPriceRes.value !== undefined;
    const effectivePrice = priceRes.value !== undefined ? priceRes.value : Number(existingWatch.price);
    const effectiveOnSale = isOnSaleDefined ? isOnSaleBool : Boolean(existingWatch.is_on_sale);
    const effectiveOriginal = originalPriceRes.value !== undefined ? originalPriceRes.value : existingWatch.original_price;
    if (
      updatingPricingFields &&
      effectiveOnSale &&
      (effectiveOriginal === undefined || effectiveOriginal === null || Number(effectiveOriginal) <= effectivePrice)
    ) {
      return res.status(400).json({ error: 'Original price must be higher than the sale price when marked On Sale.' });
    }

    const isFeaturedDefined = req.body?.is_featured !== undefined;
    const isFeaturedBool =
      req.body?.is_featured === true ||
      req.body?.is_featured === 'true' ||
      req.body?.is_featured === 'TRUE' ||
      req.body?.is_featured === 1 ||
      req.body?.is_featured === '1';
    const isNewArrivalDefined = req.body?.is_new_arrival !== undefined;
    const isNewArrivalBool =
      req.body?.is_new_arrival === true ||
      req.body?.is_new_arrival === 'true' ||
      req.body?.is_new_arrival === 'TRUE' ||
      req.body?.is_new_arrival === 1 ||
      req.body?.is_new_arrival === '1';

    const updatedWatch = dbOps.updateWatch(req.params.id, {
      name: nameRes.value || undefined,
      brand: brandRes.value || undefined,
      price: priceRes.value,
      original_price: updatingPricingFields ? (effectiveOnSale ? Number(effectiveOriginal) : null) : undefined,
      is_on_sale: updatingPricingFields ? effectiveOnSale : undefined,
      stock: stockRes.value,
      condition: conditionRes.value || undefined,
      gender: genderRes.value && ALLOWED_GENDERS.has(genderRes.value) ? genderRes.value : undefined,
      description: descRes.value || undefined,
      images: images && images.length > 0 ? images : undefined,
      image_url: images && images.length > 0 ? images[0] : undefined,
      is_featured: isFeaturedDefined ? isFeaturedBool : undefined,
      is_new_arrival: isNewArrivalDefined ? isNewArrivalBool : undefined
    });

    return res.json({ message: 'Watch updated successfully.', watch: serializeWatch(updatedWatch) });
  } catch (err) {
    console.error('Error updating watch:', err.message);
    return res.status(500).json({ error: 'Failed to update watch listing.' });
  }
});

// DELETE /api/watches/:id - Admin delete watch listing (Protected)
router.delete('/watches/:id', requireAdminAuth, csrfOriginCheck, async (req, res) => {
  try {
    const deleted = dbOps.deleteWatch(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Watch listing not found.' });
    }
    return res.json({
      message: 'Watch listing deleted successfully.',
      watch: serializeWatch(deleted)
    });
  } catch (err) {
    console.error('Error deleting watch:', err.message);
    return res.status(500).json({ error: 'Failed to delete watch listing.' });
  }
});

module.exports = router;
