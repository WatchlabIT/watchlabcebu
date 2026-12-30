const express = require('express');
const dbOps = require('../db');
const { parseDataImageUrl, isSafeImageUrl } = require('../utils/security');
const { getWatchImagesArray } = require('../utils/media');

const router = express.Router();

function sendMediaResponse(res, rawSrc) {
  if (typeof rawSrc !== 'string' || !rawSrc.trim()) {
    return res.status(404).end();
  }
  const src = rawSrc.trim();

  if (src.startsWith('data:')) {
    const parsed = parseDataImageUrl(src);
    if (!parsed) return res.status(404).end();

    res.setHeader('Content-Type', parsed.mimeType);
    res.setHeader('Content-Length', String(parsed.buffer.length));
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(parsed.buffer);
  }

  if (isSafeImageUrl(src) && (src.startsWith('https://') || src.startsWith('/uploads/'))) {
    return res.redirect(302, src);
  }

  return res.status(404).end();
}

// GET /api/media/watch/:id/:index - Serve watch image as cacheable binary response
router.get('/media/watch/:id/:index', async (req, res) => {
  try {
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || idx < 0 || idx > 20) {
      return res.status(400).end();
    }
    const watch = await dbOps.getWatchById(req.params.id);
    if (!watch) return res.status(404).end();

    const images = getWatchImagesArray(watch);
    const target = images[idx] || (idx === 0 ? watch.image_url : null);
    return sendMediaResponse(res, target);
  } catch (err) {
    console.error('Watch media error:', err.message);
    return res.status(500).end();
  }
});

// GET /api/media/about - Serve owner photo as cacheable binary response
router.get('/media/about', (req, res) => {
  try {
    const about = dbOps.getAboutContent();
    return sendMediaResponse(res, about?.owner_image_url || '/owner-bea.jpg');
  } catch (err) {
    console.error('About media error:', err.message);
    return res.status(500).end();
  }
});

// GET /api/media/transaction/:id - Serve transaction image as cacheable binary response
router.get('/media/transaction/:id', async (req, res) => {
  try {
    const tx = await dbOps.getTransactionById(req.params.id);
    if (!tx) return res.status(404).end();

    return sendMediaResponse(res, tx.image_url || tx.image);
  } catch (err) {
    console.error('Transaction media error:', err.message);
    return res.status(500).end();
  }
});

module.exports = router;
