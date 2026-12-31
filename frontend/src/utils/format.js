// Philippine Peso price formatter (e.g., ₱450,000)
export function formatPrice(price) {
  if (price === undefined || price === null || isNaN(price)) return '₱0';
  return '₱' + Number(price).toLocaleString('en-PH', {
    maximumFractionDigits: 0
  });
}

// Validate external HTTPS URLs safely (blocks javascript:, http:, data:, etc.)
export function isSafeExternalUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    return new URL(trimmed).protocol === 'https:';
  } catch {
    return false;
  }
}

// WhatsApp direct chat URL generator (reads admin-configured about settings when passed)
export function getWhatsAppUrl(watchName = '', price = 0, about = null) {
  const hasAbout = about && typeof about === 'object';
  const rawPhone = hasAbout && about.whatsapp_number !== undefined
    ? String(about.whatsapp_number || '')
    : '639436652681';
  const phone = rawPhone.replace(/\D/g, '');
  if (!phone) return '';
  if (watchName) {
    const formattedPrice = formatPrice(price);
    const ownerName = hasAbout && typeof about.owner_name === 'string' && about.owner_name.trim()
      ? about.owner_name.trim()
      : '';
    const greeting = ownerName ? `Hi ${ownerName}!` : 'Hi!';
    const message = `${greeting} I'm interested in the ${watchName} (${formattedPrice}). Is this still available?`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${phone}`;
}

// Facebook Messenger URL generator (reads admin-configured about settings when passed)
export function getMessengerUrl(watchName = '', price = 0, about = null) {
  const hasAbout = about && typeof about === 'object';
  const rawBase = hasAbout && about.messenger_url !== undefined
    ? String(about.messenger_url || '').trim()
    : 'https://m.me/61571550718463';
  if (!rawBase || !isSafeExternalUrl(rawBase)) return '';

  if (watchName) {
    const formattedPrice = formatPrice(price);
    const message = `Hi! I'm interested in the ${watchName} (${formattedPrice}). Is this still available?`;
    try {
      const parsed = new URL(rawBase);
      if (parsed.hostname === 'm.me' || parsed.hostname === 'www.m.me') {
        parsed.searchParams.set('text', message);
        parsed.searchParams.set('ref', message);
        return parsed.toString();
      }
      return parsed.toString();
    } catch {
      return '';
    }
  }
  return rawBase;
}

// Compute normalized sale pricing info for a watch (supports active bulk discount without mutating base price)
export function getSaleInfo(watch) {
  const bulk = watch?.bulk_discount;
  if (
    bulk &&
    bulk.active === true &&
    Number.isFinite(Number(bulk.sale_price)) &&
    Number.isFinite(Number(bulk.original_price)) &&
    Number(bulk.original_price) > Number(bulk.sale_price) &&
    Number(bulk.sale_price) >= 0
  ) {
    const originalPrice = Number(bulk.original_price);
    const salePrice = Number(bulk.sale_price);
    const savings = Math.max(0, originalPrice - salePrice);
    const discountPercent = originalPrice > 0 ? Math.max(1, Math.round((savings / originalPrice) * 100)) : 0;
    return {
      isOnSale: true,
      isBulk: true,
      label: typeof bulk.label === 'string' && bulk.label.trim() ? bulk.label.trim() : 'SALE',
      originalPrice,
      salePrice,
      discountPercent,
      savings
    };
  }

  const salePrice = Number(watch?.price || 0);
  const rawOriginal = Number(watch?.original_price);
  const flagged = watch?.is_on_sale === true || watch?.is_on_sale === 'true' || watch?.is_on_sale === 1;
  const isOnSale = Boolean(flagged && Number.isFinite(rawOriginal) && rawOriginal > salePrice && salePrice >= 0);
  if (!isOnSale) {
    return { isOnSale: false, isBulk: false, label: 'SALE', originalPrice: null, salePrice, discountPercent: 0, savings: 0 };
  }
  const savings = Math.max(0, rawOriginal - salePrice);
  const discountPercent = rawOriginal > 0 ? Math.max(1, Math.round((savings / rawOriginal) * 100)) : 0;
  return { isOnSale: true, isBulk: false, label: 'SALE', originalPrice: rawOriginal, salePrice, discountPercent, savings };
}

const DATA_IMAGE_PREFIX_RE = /^data:image\/(jpeg|jpg|png|webp);base64,/i;
const SAFE_UPLOAD_PATH_RE = /^\/uploads\/[A-Za-z0-9._-]+$/;
const SAFE_MEDIA_PATH_RE = /^\/api\/media\/(watch\/[A-Za-z0-9_-]+\/\d+|transaction\/[A-Za-z0-9_-]+|about)(\?v=[0-9]+)?$/;
const SAFE_STATIC_ASSETS = new Set(['/owner-bea.jpg']);

// Safely resolve image URLs (keeps /uploads relative through proxy; blocks unsafe schemes)
export function getImageUrl(path) {
  const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000';
  if (!path || typeof path !== 'string' || !path.trim()) {
    return FALLBACK_IMAGE;
  }
  const cleanPath = path.trim();

  if (SAFE_STATIC_ASSETS.has(cleanPath)) {
    return cleanPath;
  }

  // Convert Google Drive view/share links to direct HTTPS image URLs
  if (cleanPath.includes('drive.google.com')) {
    const fileIdMatch = cleanPath.match(/\/d\/([a-zA-Z0-9_-]+)/) || cleanPath.match(/id=([a-zA-Z0-9_-]+)/);
    if (fileIdMatch && fileIdMatch[1]) {
      return `https://lh3.googleusercontent.com/d/${fileIdMatch[1]}`;
    }
  }

  // Fast O(1) prefix check for safe raster image data URLs (avoids scanning megabytes of base64 on every render)
  if (cleanPath.startsWith('data:')) {
    return DATA_IMAGE_PREFIX_RE.test(cleanPath.slice(0, 64)) ? cleanPath : FALLBACK_IMAGE;
  }

  // Safe internal binary media proxy URL
  if (cleanPath.startsWith('/api/media/')) {
    if (cleanPath.includes('..') || !SAFE_MEDIA_PATH_RE.test(cleanPath)) {
      return FALLBACK_IMAGE;
    }
    const envUrl = import.meta.env ? import.meta.env.VITE_API_URL : null;
    const rawApiUrl = (envUrl && envUrl.trim() !== '') ? envUrl.trim() : '';
    if (!rawApiUrl) return cleanPath;
    const backendOrigin = rawApiUrl.replace(/\/+$/, '').replace(/\/api$/, '');
    return `${backendOrigin}${cleanPath}`;
  }

  // Allow local browser object preview URLs
  if (cleanPath.startsWith('blob:')) {
    return cleanPath;
  }

  // Allow HTTPS URLs only (blocks javascript:, vbscript:, http:// mixed content)
  if (cleanPath.startsWith('https://')) {
    try {
      const parsed = new URL(cleanPath);
      return parsed.protocol === 'https:' ? cleanPath : FALLBACK_IMAGE;
    } catch {
      return FALLBACK_IMAGE;
    }
  }

  // Reject any other explicit URI scheme (e.g. javascript:, http:, file:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanPath)) {
    return FALLBACK_IMAGE;
  }

  // Relative backend upload path (proxied through Vercel/Cloudflare by default)
  const normalizedPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  if (normalizedPath.includes('..') || !SAFE_UPLOAD_PATH_RE.test(normalizedPath)) {
    return FALLBACK_IMAGE;
  }

  const envUrl = import.meta.env ? import.meta.env.VITE_API_URL : null;
  const rawApiUrl = (envUrl && envUrl.trim() !== '') ? envUrl.trim() : '';
  if (!rawApiUrl) {
    return normalizedPath;
  }
  const backendOrigin = rawApiUrl.replace(/\/+$/, '').replace(/\/api$/, '');
  return `${backendOrigin}${normalizedPath}`;
}

// Normalize transaction badge/category labels consistently across Home and Transactions pages
export function formatTxCategory(tx) {
  const raw = String(tx?.badge || tx?.category || '').trim();
  if (!raw) return '';
  if (/oversea/i.test(raw)) return 'Overseas Delivery';
  if (/meetup/i.test(raw)) return 'Meetups';
  if (/deliver/i.test(raw)) return 'Delivery';
  return raw;
}
