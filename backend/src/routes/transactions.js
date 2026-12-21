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
const { serializeTransaction, resolveTransactionImageRef } = require('../utils/media');

const router = express.Router();

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

// Use memoryStorage with strict MIME, anchored extension, and magic-byte verification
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

function encodeVerifiedImage(file) {
  if (!file || !file.buffer || !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
    return null;
  }
  return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
}

// GET /api/transactions - Public list of featured client transactions
router.get('/transactions', async (req, res) => {
  try {
    const transactions = await dbOps.getAllTransactions();
    return res.json({ count: transactions.length, transactions: transactions.map(serializeTransaction) });
  } catch (err) {
    console.error('Error fetching transactions:', err.message);
    return res.status(500).json({ error: 'Failed to fetch featured transactions.' });
  }
});

// GET /api/transactions/:id - Public single transaction details
router.get('/transactions/:id', async (req, res) => {
  try {
    const transaction = await dbOps.getTransactionById(req.params.id);
    if (!transaction) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    return res.json({ transaction: serializeTransaction(transaction) });
  } catch (err) {
    console.error('Error fetching transaction:', err.message);
    return res.status(500).json({ error: 'Failed to fetch transaction details.' });
  }
});

// POST /api/transactions - Admin create new featured transaction (Protected)
router.post('/transactions', requireAdminAuth, csrfOriginCheck, upload.single('image'), async (req, res) => {
  try {
    const titleRes = parseBoundedString(req.body?.title, { maxLen: 200, required: true });
    const subtitleRes = parseBoundedString(req.body?.subtitle, { maxLen: 300, required: true });
    const locationRes = parseBoundedString(req.body?.location || 'Cebu', { maxLen: 150 });
    const categoryRes = parseBoundedString(req.body?.category || 'Meetups', { maxLen: 50 });
    const badgeRes = parseBoundedString(req.body?.badge || 'Handover', { maxLen: 80 });
    const noteRes = parseBoundedString(req.body?.note || '', { maxLen: 2000 });

    if (!titleRes.ok) return res.status(400).json({ error: 'Valid Transaction Title is required (max 200 chars).' });
    if (!subtitleRes.ok) return res.status(400).json({ error: 'Valid Transaction Subtitle is required (max 300 chars).' });
    if (!locationRes.ok || !categoryRes.ok || !badgeRes.ok || !noteRes.ok) {
      return res.status(400).json({ error: 'One or more fields are invalid or too long.' });
    }

    let imageUrl = undefined;
    if (req.file) {
      imageUrl = encodeVerifiedImage(req.file);
      if (!imageUrl) {
        return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
      }
    } else if (req.body?.image_url !== undefined && req.body?.image_url !== '') {
      if (!isSafeImageUrl(req.body.image_url)) {
        return res.status(400).json({ error: 'Invalid image URL. Only HTTPS URLs, /uploads paths, or JPG/PNG/WebP data URLs are allowed.' });
      }
      imageUrl = req.body.image_url.trim();
    }

    if (!imageUrl) {
      return res.status(400).json({ error: 'Transaction image is required.' });
    }

    const isFeaturedBool = req.body?.is_featured !== undefined
      ? (req.body.is_featured === true || req.body.is_featured === 'true' || req.body.is_featured === 1)
      : true;

    const newTx = dbOps.createTransaction({
      title: titleRes.value,
      subtitle: subtitleRes.value,
      location: locationRes.value || 'Cebu',
      category: categoryRes.value || 'Meetups',
      badge: badgeRes.value || 'Handover',
      note: noteRes.value || '',
      image_url: imageUrl,
      is_featured: isFeaturedBool
    });

    return res.status(201).json({ message: 'Featured transaction added successfully.', transaction: serializeTransaction(newTx) });
  } catch (err) {
    console.error('Error creating transaction:', err.message);
    return res.status(500).json({ error: 'Failed to create featured transaction.' });
  }
});

// PUT /api/transactions/:id - Admin update featured transaction (Protected)
router.put('/transactions/:id', requireAdminAuth, csrfOriginCheck, upload.single('image'), async (req, res) => {
  try {
    // Fixed missing await so nonexistent IDs properly return 404
    const existing = await dbOps.getTransactionById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    const titleRes = parseBoundedString(req.body?.title, { maxLen: 200 });
    const subtitleRes = parseBoundedString(req.body?.subtitle, { maxLen: 300 });
    const locationRes = parseBoundedString(req.body?.location, { maxLen: 150 });
    const categoryRes = parseBoundedString(req.body?.category, { maxLen: 50 });
    const badgeRes = parseBoundedString(req.body?.badge, { maxLen: 80 });
    const noteRes = parseBoundedString(req.body?.note, { maxLen: 2000 });

    if (!titleRes.ok || !subtitleRes.ok || !locationRes.ok || !categoryRes.ok || !badgeRes.ok || !noteRes.ok) {
      return res.status(400).json({ error: 'One or more fields are invalid or too long.' });
    }

    const updates = {};
    if (titleRes.value) updates.title = titleRes.value;
    if (subtitleRes.value) updates.subtitle = subtitleRes.value;
    if (locationRes.value) updates.location = locationRes.value;
    if (categoryRes.value) updates.category = categoryRes.value;
    if (badgeRes.value) updates.badge = badgeRes.value;
    if (noteRes.value !== undefined) updates.note = noteRes.value;

    if (req.file) {
      const encoded = encodeVerifiedImage(req.file);
      if (!encoded) {
        return res.status(400).json({ error: 'Uploaded file content does not match a valid JPG, PNG, or WebP image.' });
      }
      updates.image_url = encoded;
    } else if (typeof req.body?.image_url === 'string' && req.body.image_url.trim()) {
      const candidate = resolveTransactionImageRef(req.body.image_url.trim(), existing);
      if (candidate !== existing.image_url && !isSafeImageUrl(candidate)) {
        return res.status(400).json({ error: 'Invalid image URL. Only HTTPS URLs, /uploads paths, or JPG/PNG/WebP data URLs are allowed.' });
      }
      updates.image_url = candidate;
    }

    if (req.body?.is_featured !== undefined) {
      updates.is_featured = (req.body.is_featured === true || req.body.is_featured === 'true' || req.body.is_featured === 1);
    }

    const updatedTx = dbOps.updateTransaction(req.params.id, updates);
    return res.json({ message: 'Featured transaction updated successfully.', transaction: serializeTransaction(updatedTx) });
  } catch (err) {
    console.error('Error updating transaction:', err.message);
    return res.status(500).json({ error: 'Failed to update transaction.' });
  }
});

// DELETE /api/transactions/:id - Admin delete transaction (Protected)
router.delete('/transactions/:id', requireAdminAuth, csrfOriginCheck, async (req, res) => {
  try {
    const deleted = dbOps.deleteTransaction(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    return res.json({
      message: 'Featured transaction deleted successfully.',
      transaction: serializeTransaction(deleted)
    });
  } catch (err) {
    console.error('Error deleting transaction:', err.message);
    return res.status(500).json({ error: 'Failed to delete transaction.' });
  }
});

module.exports = router;
