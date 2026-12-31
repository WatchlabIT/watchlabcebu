const express = require('express');
const dbOps = require('../db');
const { serializeWatchWithBulk } = require('../utils/media');

const router = express.Router();

const DEFAULT_SITE_ORIGIN = 'https://www.watchlabcebu.com';

function getSiteOrigin() {
  const configured = (process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:') return parsed.origin;
    } catch {
      // Fallback to canonical domain
    }
  }
  return DEFAULT_SITE_ORIGIN;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPhp(price) {
  const num = Number(price);
  if (!Number.isFinite(num)) return '₱0';
  return '₱' + num.toLocaleString('en-PH', { maximumFractionDigits: 0 });
}

function buildAbsoluteImageUrl(rawUrl, siteOrigin) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return `${siteOrigin}/watchlab-logo.png`;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    return `${siteOrigin}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    // Invalid URL; fall back to brand logo
  }
  return `${siteOrigin}/watchlab-logo.png`;
}

function cleanSingleLine(value, maxLen = 220) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

// GET /api/share/watch/:id - Server-rendered Open Graph / Twitter Card HTML for link previews
// Rewritten from /watch/:id for social scrapers (Messenger, WhatsApp, Facebook, X, Discord, Telegram, etc.)
router.get('/share/watch/:id', async (req, res) => {
  try {
    const siteOrigin = getSiteOrigin();
    const watchRaw = await dbOps.getWatchById(req.params.id);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self' https:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

    if (!watchRaw) {
      const fallbackUrl = `${siteOrigin}/collection`;
      const fallbackImg = `${siteOrigin}/watchlab-logo.png`;
      return res.status(404).send(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Watch Lab Cebu</title>
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Watch Lab Cebu" />
    <meta property="og:title" content="Watch Lab Cebu" />
    <meta property="og:description" content="Explore authentic Brand New and Pre-Owned watches at Watch Lab Cebu." />
    <meta property="og:image" content="${escapeHtml(fallbackImg)}" />
    <meta property="og:url" content="${escapeHtml(fallbackUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="${escapeHtml(fallbackUrl)}" />
  </head>
  <body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 20px;color:#1f1718;">
    <h1>Watch Not Found</h1>
    <p><a href="${escapeHtml(fallbackUrl)}" style="color:#7F1D1D;font-weight:700;">Browse Collection on Watch Lab Cebu</a></p>
  </body>
</html>`);
    }

    const bulkDiscount = dbOps.getSiteSettings().bulk_discount;
    const watch = serializeWatchWithBulk(watchRaw, bulkDiscount);
    const watchUrl = `${siteOrigin}/watch/${encodeURIComponent(watch.id)}`;
    const imageUrl = buildAbsoluteImageUrl(watch.image_url, siteOrigin);

    const brand = cleanSingleLine(watch.brand, 60);
    const name = cleanSingleLine(watch.name, 140) || 'Timepiece';
    const fullName = brand && !name.toLowerCase().startsWith(brand.toLowerCase())
      ? `${brand} ${name}`
      : name;

    const bulk = watch.bulk_discount && watch.bulk_discount.active ? watch.bulk_discount : null;
    const basePriceNum = Number(watch.price);
    const priceNum = bulk ? Number(bulk.sale_price) : basePriceNum;
    const origNum = bulk ? Number(bulk.original_price) : Number(watch.original_price);
    const isSale = Boolean(bulk || (watch.is_on_sale && Number.isFinite(origNum) && origNum > priceNum && priceNum >= 0));
    const priceText = formatPhp(priceNum);
    const discountPct = bulk
      ? bulk.discount_percent
      : (isSale && origNum > 0 ? Math.max(1, Math.round(((origNum - priceNum) / origNum) * 100)) : 0);
    const saleBadgeLabel = bulk ? cleanSingleLine(bulk.label, 32) || 'SALE' : 'SALE';

    const ogTitle = isSale
      ? `${fullName} — ${priceText} (${saleBadgeLabel} -${discountPct}%)`
      : `${fullName} — ${priceText}`;

    const stockNum = Number(watch.stock);
    const availabilityLabel = stockNum > 0 ? 'In Stock' : 'Sold Out';
    const availabilityMeta = stockNum > 0 ? 'in stock' : 'out of stock';
    const summaryParts = [
      watch.condition ? cleanSingleLine(watch.condition, 30) : '',
      watch.gender ? cleanSingleLine(watch.gender, 20) : '',
      isSale ? `Was ${formatPhp(origNum)}, now ${priceText}` : priceText,
      availabilityLabel
    ].filter(Boolean);
    const descSnippet = cleanSingleLine(watch.description, 160);
    const ogDescription = cleanSingleLine(
      descSnippet ? `${summaryParts.join(' • ')} — ${descSnippet}` : `${summaryParts.join(' • ')} | Watch Lab Cebu`,
      260
    );

    const escapedTitle = escapeHtml(ogTitle);
    const escapedDesc = escapeHtml(ogDescription);
    const escapedImg = escapeHtml(imageUrl);
    const escapedUrl = escapeHtml(watchUrl);
    const escapedName = escapeHtml(fullName);
    const escapedPriceAmount = Number.isFinite(priceNum) ? String(priceNum) : '0';

    return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapedTitle} | Watch Lab Cebu</title>
    <meta name="description" content="${escapedDesc}" />
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="Watch Lab Cebu" />
    <meta property="og:title" content="${escapedTitle}" />
    <meta property="og:description" content="${escapedDesc}" />
    <meta property="og:image" content="${escapedImg}" />
    <meta property="og:image:secure_url" content="${escapedImg}" />
    <meta property="og:image:alt" content="${escapedName}" />
    <meta property="og:url" content="${escapedUrl}" />
    <meta property="product:price:amount" content="${escapeHtml(escapedPriceAmount)}" />
    <meta property="product:price:currency" content="PHP" />
    <meta property="product:availability" content="${availabilityMeta}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapedTitle}" />
    <meta name="twitter:description" content="${escapedDesc}" />
    <meta name="twitter:image" content="${escapedImg}" />
    <meta name="twitter:image:alt" content="${escapedName}" />
    <link rel="canonical" href="${escapedUrl}" />
  </head>
  <body style="font-family:system-ui,sans-serif;max-width:560px;margin:40px auto;padding:24px;text-align:center;color:#1f1718;">
    <img src="${escapedImg}" alt="${escapedName}" style="max-width:100%;max-height:380px;border-radius:16px;object-fit:cover;" />
    <h1 style="margin:18px 0 8px;font-size:1.5rem;">${escapedName}</h1>
    <p style="font-size:1.25rem;font-weight:800;color:#7F1D1D;margin:0 0 12px;">${escapeHtml(priceText)}</p>
    <p style="color:#4b5563;line-height:1.5;margin:0 0 20px;">${escapedDesc}</p>
    <a href="${escapedUrl}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#7F1D1D;color:#FFFFFF;text-decoration:none;font-weight:700;">View on Watch Lab Cebu</a>
  </body>
</html>`);
  } catch (err) {
    console.error('Share preview error:', err.message);
    return res.status(500).send('Unable to generate watch preview.');
  }
});

module.exports = router;
