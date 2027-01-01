import { formatPrice, getSaleInfo } from './format';

export function getWatchShareUrl(watch) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.watchlabcebu.com';
  return `${origin}/watch/${encodeURIComponent(watch.id)}`;
}

export function getWatchShareTitle(watch) {
  const brand = String(watch?.brand || '').trim();
  const name = String(watch?.name || 'Watch').trim();
  const fullName = brand && !name.toLowerCase().startsWith(brand.toLowerCase())
    ? `${brand} ${name}`
    : name;
  const sale = getSaleInfo(watch);
  return `${fullName} — ${formatPrice(sale.salePrice)}`;
}

export async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Shares a watch using the native Web Share API when supported,
 * otherwise copies the watch URL to the clipboard.
 * Returns 'shared' | 'copied' | 'cancelled' | 'error'.
 */
export async function shareWatch(watch) {
  if (!watch || watch.id === undefined || watch.id === null) return 'error';
  const url = getWatchShareUrl(watch);
  const title = getWatchShareTitle(watch);
  const sale = getSaleInfo(watch);
  const condition = watch.condition ? `${watch.condition} • ` : '';
  const priceNote = sale.isOnSale
    ? `SALE ${formatPrice(sale.salePrice)} (was ${formatPrice(sale.originalPrice)})`
    : formatPrice(watch.price);
  const text = `${condition}${priceNote} at Watch Lab Cebu`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to copying link if native share fails
    }
  }

  const copied = await copyTextToClipboard(url);
  return copied ? 'copied' : 'error';
}
