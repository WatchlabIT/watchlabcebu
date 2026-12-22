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

module.exports = {
  getWatchImagesArray,
  serializeWatch,
  serializeTransaction,
  serializeAbout,
  resolveWatchImageRefs,
  resolveTransactionImageRef,
  resolveAboutImageRef
};
