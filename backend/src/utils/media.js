function getVersionTag(item) {
  const ts = Date.parse(item?.updated_at || item?.created_at || '');
  return Number.isFinite(ts) && ts > 0 ? String(ts) : '1';
}

function getWatchImagesArray(watch) {
  if (Array.isArray(watch?.images) && watch.images.length > 0) {
    return watch.images;
  }
  return watch?.image_url ? [watch.image_url] : [];
}

function toPublicWatchImageUrl(watch, img, index) {
  if (typeof img !== 'string') return '';
  if (img.startsWith('data:')) {
    return `/api/media/watch/${encodeURIComponent(watch.id)}/${index}?v=${getVersionTag(watch)}`;
  }
  return img;
}

function serializeWatch(watch) {
  if (!watch || typeof watch !== 'object') return watch;
  const rawImages = getWatchImagesArray(watch);
  const publicImages = rawImages.map((img, idx) => toPublicWatchImageUrl(watch, img, idx));
  const publicMain = typeof watch.image_url === 'string' && watch.image_url.startsWith('data:')
    ? (publicImages[0] || `/api/media/watch/${encodeURIComponent(watch.id)}/0?v=${getVersionTag(watch)}`)
    : (watch.image_url || publicImages[0] || '');

  return {
    ...watch,
    image_url: publicMain,
    images: publicImages
  };
}

function serializeTransaction(tx) {
  if (!tx || typeof tx !== 'object') return tx;
  const rawImg = tx.image_url || tx.image || '';
  const publicImg = typeof rawImg === 'string' && rawImg.startsWith('data:')
    ? `/api/media/transaction/${encodeURIComponent(tx.id)}?v=${getVersionTag(tx)}`
    : rawImg;

  return {
    ...tx,
    image_url: publicImg,
    ...(tx.image !== undefined ? { image: publicImg } : {})
  };
}

const WATCH_MEDIA_REF_RE = /^\/api\/media\/watch\/([^/?#]+)\/(\d+)(?:\?.*)?$/;
const TX_MEDIA_REF_RE = /^\/api\/media\/transaction\/([^/?#]+)(?:\?.*)?$/;

function resolveWatchImageRefs(urls, existingWatch) {
  const existingImages = getWatchImagesArray(existingWatch);
  return urls.map((url) => {
    if (typeof url !== 'string') return url;
    const match = url.match(WATCH_MEDIA_REF_RE);
    if (!match) return url;
    const refId = decodeURIComponent(match[1]);
    const refIdx = Number(match[2]);
    if (String(refId) === String(existingWatch?.id) && Number.isInteger(refIdx) && existingImages[refIdx]) {
      return existingImages[refIdx];
    }
    return url;
  });
}

function resolveTransactionImageRef(url, existingTx) {
  if (typeof url !== 'string') return url;
  const match = url.match(TX_MEDIA_REF_RE);
  if (!match) return url;
  const refId = decodeURIComponent(match[1]);
  if (String(refId) === String(existingTx?.id)) {
    return existingTx.image_url || existingTx.image || url;
  }
  return url;
}

const ABOUT_MEDIA_REF_RE = /^\/api\/media\/about(?:\?.*)?$/;

function serializeAbout(about) {
  if (!about || typeof about !== 'object') return about;
  const rawImg = about.owner_image_url || '/owner-bea.jpg';
  const publicImg = typeof rawImg === 'string' && rawImg.startsWith('data:')
    ? `/api/media/about?v=${getVersionTag(about)}`
    : rawImg;
  return {
    ...about,
    owner_image_url: publicImg
  };
}

function resolveAboutImageRef(url, existingAbout) {
  if (typeof url !== 'string') return url;
  if (ABOUT_MEDIA_REF_RE.test(url.trim())) {
    return existingAbout?.owner_image_url || '/owner-bea.jpg';
  }
  return url;
}

function getBulkDiscountSets(bulkDiscount) {
  if (!bulkDiscount || typeof bulkDiscount !== 'object') return [];
  if (Array.isArray(bulkDiscount.sets)) return bulkDiscount.sets;
  return [bulkDiscount];
}

function isSingleBulkDiscountSetActive(set, nowMs = Date.now()) {
  if (!set || set.enabled !== true) return false;
  const type = set.discount_type === 'fixed' ? 'fixed' : 'percent';
  const value = Number(set.discount_value);
  if (!Number.isFinite(value) || value <= 0) return false;
  if (type === 'percent' && value > 90) return false;

  if (set.schedule_enabled) {
    if (set.start_at) {
      const startMs = Date.parse(set.start_at);
      if (Number.isFinite(startMs) && nowMs < startMs) return false;
    }
    if (set.end_at) {
      const endMs = Date.parse(set.end_at);
      if (Number.isFinite(endMs) && nowMs > endMs) return false;
    }
  }
  return true;
}

function isBulkDiscountActive(bulkDiscount, nowMs = Date.now()) {
  return getBulkDiscountSets(bulkDiscount).some((set) => isSingleBulkDiscountSetActive(set, nowMs));
}

function doesBulkDiscountMatchWatch(watch, bulkDiscount) {
  if (!watch || !bulkDiscount) return false;
  const scope = bulkDiscount.scope || 'all';
  if (scope === 'all') return true;
  if (scope === 'brand') {
    const target = String(bulkDiscount.brand || '').trim().toLowerCase();
    return Boolean(target && String(watch.brand || '').trim().toLowerCase() === target);
  }
  if (scope === 'condition') {
    const target = String(bulkDiscount.condition || '').trim().toLowerCase();
    return Boolean(target && String(watch.condition || '').trim().toLowerCase() === target);
  }
  if (scope === 'selected') {
    const ids = Array.isArray(bulkDiscount.watch_ids)
      ? bulkDiscount.watch_ids.map((v) => String(v).trim())
      : [];
    return ids.includes(String(watch.id).trim());
  }
  return false;
}

function computeSingleBulkSetForWatch(watch, set, nowMs = Date.now()) {
  if (!isSingleBulkDiscountSetActive(set, nowMs)) return null;
  if (!doesBulkDiscountMatchWatch(watch, set)) return null;

  const basePrice = Number(watch?.price || 0);
  const manualOrig = Number(watch?.original_price);
  const hasManualSale = Boolean(
    (watch?.is_on_sale === true || watch?.is_on_sale === 'true' || watch?.is_on_sale === 1) &&
    Number.isFinite(manualOrig) &&
    manualOrig > basePrice &&
    basePrice >= 0
  );
  const compareOriginal = hasManualSale ? manualOrig : basePrice;
  if (!Number.isFinite(compareOriginal) || compareOriginal <= 0) return null;

  const type = set.discount_type === 'fixed' ? 'fixed' : 'percent';
  const rawVal = Number(set.discount_value);
  let candidateSale = compareOriginal;
  if (type === 'percent') {
    candidateSale = Math.max(0, Math.round(compareOriginal * (1 - rawVal / 100)));
  } else {
    candidateSale = Math.max(0, Math.round(compareOriginal - rawVal));
  }

  // Never worsen an existing individual manual sale; apply only if bulk sale is strictly cheaper
  const currentEffective = hasManualSale ? basePrice : compareOriginal;
  if (candidateSale >= currentEffective) return null;

  const savings = Math.max(0, compareOriginal - candidateSale);
  const discountPercent = Math.max(1, Math.round((savings / compareOriginal) * 100));
  return {
    active: true,
    set_id: set.id ? String(set.id) : null,
    set_name: set.name ? String(set.name).trim().slice(0, 60) : null,
    label: String(set.label || 'SALE').trim().slice(0, 32) || 'SALE',
    type,
    value: rawVal,
    original_price: compareOriginal,
    sale_price: candidateSale,
    discount_percent: discountPercent,
    savings
  };
}

function computeBulkDiscountForWatch(watch, bulkDiscount, nowMs = Date.now()) {
  const sets = getBulkDiscountSets(bulkDiscount);
  let best = null;
  for (const set of sets) {
    const candidate = computeSingleBulkSetForWatch(watch, set, nowMs);
    if (!candidate) continue;
    // If multiple active sets match a watch, pick the lowest price (never double-stack)
    if (!best || candidate.sale_price < best.sale_price) {
      best = candidate;
    }
  }
  return best;
}

function serializeWatchWithBulk(watch, bulkDiscount, nowMs = Date.now()) {
  const serialized = serializeWatch(watch);
  if (!serialized || typeof serialized !== 'object') return serialized;
  const bulk = computeBulkDiscountForWatch(watch, bulkDiscount, nowMs);
  return bulk ? { ...serialized, bulk_discount: bulk } : { ...serialized, bulk_discount: null };
}

module.exports = {
  getWatchImagesArray,
  serializeWatch,
  serializeWatchWithBulk,
  serializeTransaction,
  serializeAbout,
  resolveWatchImageRefs,
  resolveTransactionImageRef,
  resolveAboutImageRef,
  getBulkDiscountSets,
  isSingleBulkDiscountSetActive,
  isBulkDiscountActive,
  doesBulkDiscountMatchWatch,
  computeBulkDiscountForWatch
};
