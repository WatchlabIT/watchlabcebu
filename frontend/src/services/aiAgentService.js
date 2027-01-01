import { formatPrice, getSaleInfo, isSafeExternalUrl } from '../utils/format';

function formatWatchLine(w) {
  const sale = getSaleInfo(w);
  const priceText = sale.isOnSale
    ? `${formatPrice(sale.salePrice)} (ON SALE, was ${formatPrice(sale.originalPrice)})`
    : formatPrice(sale.salePrice);
  const cond = w.condition ? ` (${w.condition})` : '';
  const stockNum = Number(w.stock);
  const stockText = Number.isFinite(stockNum) && stockNum > 0
    ? `✅ In Stock (${stockNum})`
    : '❌ Sold Out';
  return `• **${w.brand || 'Watch'} ${w.name}** — ${priceText}${cond} ${stockText} [WATCH_ID:${w.id}]`;
}

function getSocialHandleLabel(url, fallback) {
  try {
    const segs = new URL(url).pathname.split('/').filter(Boolean);
    return segs[0] ? `@${segs[0].replace(/^@/, '')}` : fallback;
  } catch {
    return fallback;
  }
}

function buildContactSummary(about) {
  if (!about || typeof about !== 'object') {
    return 'No contact channels are currently listed in our store details.';
  }
  const lines = [];
  const phone = typeof about.phone === 'string' ? about.phone.trim() : '';
  const phoneDigits = phone.replace(/[^\d+]/g, '');
  const waDigits = typeof about.whatsapp_number === 'string' ? about.whatsapp_number.replace(/\D/g, '') : '';
  const email = typeof about.contact_email === 'string' ? about.contact_email.trim() : '';
  const messenger = isSafeExternalUrl(about.messenger_url) ? about.messenger_url.trim() : '';
  const facebook = isSafeExternalUrl(about.facebook_url) ? about.facebook_url.trim() : '';
  const instagram = isSafeExternalUrl(about.instagram_url) ? about.instagram_url.trim() : '';
  const tiktok = isSafeExternalUrl(about.tiktok_url) ? about.tiktok_url.trim() : '';

  if (phone) lines.push(phoneDigits.length >= 5 ? `• 📞 **Phone:** [${phone}](tel:${phoneDigits})` : `• 📞 **Phone:** ${phone}`);
  if (waDigits) lines.push(`• 📱 **WhatsApp:** [+${waDigits}](https://wa.me/${waDigits})`);
  if (email) lines.push(`• ✉️ **Email:** [${email}](mailto:${email})`);
  if (messenger) lines.push(`• 💬 **Messenger:** [Chat on Messenger](${messenger})`);
  if (facebook) lines.push(`• 📘 **Facebook:** [Visit Facebook Page](${facebook})`);
  if (instagram) lines.push(`• 📸 **Instagram:** [${getSocialHandleLabel(instagram, 'Open Instagram')}](${instagram})`);
  if (tiktok) lines.push(`• 🎵 **TikTok:** [${getSocialHandleLabel(tiktok, 'Open TikTok')}](${tiktok})`);

  if (lines.length === 0) {
    return 'No contact channels are currently listed in our store details.';
  }
  return lines.join('\n');
}

function getOwnerLabel(about) {
  const ownerName = about && typeof about.owner_name === 'string' ? about.owner_name.trim() : '';
  return ownerName ? `**${ownerName}**` : 'the owner';
}

/**
 * Smart Catalog Fallback — answers questions strictly from live admin-configured
 * watches, brands, and About/contact settings if the backend AI proxy is unavailable.
 */
function generateFallbackResponse(userMessage, watches = [], { brands = [], about = null, transactions = [] } = {}) {
  const query = userMessage.toLowerCase().trim();
  const ownerLabel = getOwnerLabel(about);
  const rawAboutTitle = about && typeof about.title === 'string' ? about.title.trim() : '';
  const storeLabel = rawAboutTitle && !/^about(\s+us)?$/i.test(rawAboutTitle) ? rawAboutTitle : 'our store';

  // Dynamic brand list combining admin-managed brands and any brands present in inventory
  const brandSet = new Set();
  const allBrands = [];
  for (const b of [...brands, ...watches.map((w) => w?.brand)]) {
    if (typeof b === 'string' && b.trim()) {
      const key = b.trim().toLowerCase();
      if (!brandSet.has(key)) {
        brandSet.add(key);
        allBrands.push(b.trim());
      }
    }
  }

  for (const brandName of allBrands) {
    const bLower = brandName.toLowerCase();
    const shortTag = bLower === 'tag heuer' ? 'tag' : null;
    if (query.includes(bLower) || (shortTag && /\btag\b/.test(query))) {
      const matched = watches.filter((w) => w.brand?.toLowerCase() === bLower);
      if (matched.length > 0) {
        return `Here are our **${brandName}** watches in the catalog:\n\n` +
          matched.map(formatWatchLine).join('\n') +
          `\n\nReach out to ${ownerLabel} using our listed contact channels to inquire!`;
      }
      return `We currently don't have any **${brandName}** watches listed right now. Contact ${ownerLabel} to ask about availability.`;
    }
  }

  if (query.includes('sale') || query.includes('discount') || query.includes('promo')) {
    const onSale = watches.filter((w) => getSaleInfo(w).isOnSale);
    if (onSale.length > 0) {
      return `Here are our watches currently **on sale**:\n\n` +
        onSale.map(formatWatchLine).join('\n');
    }
    return `We don't have any watches marked on sale right now.`;
  }

  if (query.includes('cheap') || query.includes('affordable') || query.includes('budget') || query.includes('lowest') || query.includes('cheapest')) {
    const sorted = [...watches].sort((a, b) => getSaleInfo(a).salePrice - getSaleInfo(b).salePrice);
    if (sorted.length > 0) {
      return `Here are our lowest-priced watches starting from ${formatPrice(getSaleInfo(sorted[0]).salePrice)}:\n\n` +
        sorted.slice(0, 4).map(formatWatchLine).join('\n');
    }
  }

  if (query.includes('expensive') || query.includes('premium') || query.includes('luxury') || query.includes('highest') || query.includes('most expensive') || query.includes('top')) {
    const sorted = [...watches].sort((a, b) => getSaleInfo(b).salePrice - getSaleInfo(a).salePrice);
    if (sorted.length > 0) {
      return `Our highest-priced listings:\n\n` +
        sorted.slice(0, 4).map(formatWatchLine).join('\n');
    }
  }

  if (query.includes('brand new') || query.includes('new watch')) {
    const brandNew = watches.filter((w) => w.condition?.toLowerCase().includes('brand') || w.condition?.toLowerCase().includes('new'));
    if (brandNew.length > 0) {
      return `Here are our **Brand New** watches:\n\n` +
        brandNew.map(formatWatchLine).join('\n');
    }
    return `We don't currently have Brand New watches listed. Contact ${ownerLabel} for updates.`;
  }

  if (query.includes('pre-owned') || query.includes('pre owned') || query.includes('second hand') || query.includes('used')) {
    const preOwned = watches.filter((w) => w.condition?.toLowerCase().includes('pre'));
    if (preOwned.length > 0) {
      return `Here are our **Pre-Owned** watches:\n\n` +
        preOwned.map(formatWatchLine).join('\n');
    }
    return `We don't currently have Pre-Owned watches listed right now.`;
  }

  if (query.includes('in stock') || query.includes('available') || query.includes('stock')) {
    const inStock = watches.filter((w) => Number(w.stock || 0) > 0);
    if (inStock.length > 0) {
      return `We have **${inStock.length} watch${inStock.length === 1 ? '' : 'es'}** currently in stock:\n\n` +
        inStock.slice(0, 5).map(formatWatchLine).join('\n') +
        (inStock.length > 5 ? `\n\n...and ${inStock.length - 5} more on the Collection page.` : '');
    }
    return `No watches are currently marked in stock. Contact ${ownerLabel} for upcoming listings.`;
  }

  if (query.includes('contact') || query.includes('owner') || query.includes('message') || query.includes('whatsapp') || query.includes('messenger') || query.includes('phone') || query.includes('number') || query.includes('email') || query.includes('instagram') || query.includes('facebook') || query.includes('tiktok') || query.includes('reach')) {
    const bio = about && typeof about.owner_bio === 'string' && about.owner_bio.trim()
      ? `\n\n${about.owner_bio.trim()}`
      : '';
    return `Here is how to reach ${ownerLabel}:\n\n${buildContactSummary(about)}${bio}`;
  }

  if (query.includes('location') || query.includes('where') || query.includes('meetup') || query.includes('meet') || query.includes('address') || query.includes('ship') || query.includes('deliver') || query.includes('nationwide') || query.includes('province')) {
    const loc = about && typeof about.location_title === 'string' && about.location_title.trim()
      ? `📍 **${about.location_title.trim()}**`
      : '📍 Location is not currently specified in our store details.';
    const deliveryList = about && Array.isArray(about.delivery_options)
      ? about.delivery_options.map((d) => String(d || '').trim()).filter(Boolean)
      : [];
    const deliveryBlock = deliveryList.length > 0
      ? `\n\n**Delivery & Shipping Options:**\n` + deliveryList.map((d) => `• ${d}`).join('\n')
      : '';
    const note = about && typeof about.schedule_note === 'string' && about.schedule_note.trim()
      ? `\n\n${about.schedule_note.trim()}`
      : '';
    return `${loc}${deliveryBlock}${note}\n\n${buildContactSummary(about)}`;
  }

  if (query.includes('transaction') || query.includes('sold') || query.includes('meetup') && query.includes('past') || query.includes('history') || query.includes('review') || query.includes('proof')) {
    const txList = Array.isArray(transactions) ? transactions : [];
    const featuredTx = txList.filter((t) => t && t.is_featured !== false);
    if (txList.length > 0) {
      return `We have **${txList.length} showcased transaction${txList.length === 1 ? '' : 's'}** (**${featuredTx.length} featured** on our homepage):\n\n` +
        txList.slice(0, 6).map((t) => `• **${t.title}**${t.subtitle ? ` — ${t.subtitle}` : ''}${t.location ? ` (${t.location})` : ''}`).join('\n');
    }
    return `We don't have any showcased transactions posted right now.`;
  }

  if (query.includes('warranty') || query.includes('authentic') || query.includes('legit') || query.includes('original') || query.includes('genuine') || query.includes('dti') || query.includes('about')) {
    const highlights = about && Array.isArray(about.highlights)
      ? about.highlights.map((h) => String(h || '').trim()).filter(Boolean)
      : [];
    if (highlights.length > 0) {
      return `Here are our store highlights:\n\n` +
        highlights.map((h) => `• ${h}`).join('\n') +
        `\n\nReach out to ${ownerLabel} via:\n${buildContactSummary(about)}`;
    }
    return `Please contact ${ownerLabel} directly for authenticity and warranty details:\n\n${buildContactSummary(about)}`;
  }

  if (query.includes('price') || query.includes('cost') || query.includes('how much') || query.includes('peso') || query.includes('₱')) {
    const sorted = [...watches].sort((a, b) => getSaleInfo(a).salePrice - getSaleInfo(b).salePrice);
    if (sorted.length > 0) {
      return `Our listed watches range from **${formatPrice(getSaleInfo(sorted[0]).salePrice)}** to **${formatPrice(getSaleInfo(sorted[sorted.length - 1]).salePrice)}**:\n\n` +
        sorted.slice(0, 4).map(formatWatchLine).join('\n');
    }
  }

  if (query.includes('show') || query.includes('all watches') || query.includes('catalog') || query.includes('list') || query.includes('what do you have') || query.includes('collection')) {
    if (watches.length > 0) {
      return `Here are watches from our current catalog (${watches.length} total):\n\n` +
        watches.slice(0, 6).map(formatWatchLine).join('\n') +
        (watches.length > 6 ? `\n\n...and ${watches.length - 6} more on the **Collection** page.` : '');
    }
  }

  const matches = watches.filter((w) => {
    const searchIn = `${w.brand || ''} ${w.name || ''} ${w.description || ''} ${w.condition || ''} ${w.gender || ''}`.toLowerCase();
    const words = query.split(/\s+/).filter((word) => word.length > 2);
    return words.some((word) => searchIn.includes(word));
  });
  if (matches.length > 0) {
    return `Here are watches matching your search:\n\n` +
      matches.slice(0, 5).map((w) => {
        const desc = typeof w.description === 'string' && w.description.trim()
          ? `\n  ${w.description.trim().slice(0, 160)}`
          : '';
        return `${formatWatchLine(w)}${desc}`;
      }).join('\n');
  }

  const brandsText = allBrands.length > 0 ? allBrands.join(', ') : 'our current selection';
  return `Hi! I'm the AI Concierge for ${storeLabel}.\n\nOur current collection features **${watches.length} watch${watches.length === 1 ? '' : 'es'}** (${brandsText}).\n\nYou can ask me about:\n• Watch details, prices, sales & stock\n• Featured transactions\n• Location & delivery options\n• Store highlights\n• How to contact ${ownerLabel}`;
}

/**
 * Calls the server-side AI proxy only (never exposes API keys in the browser
 * and lets the backend build the authoritative system prompt from the Railway database).
 */
export async function sendAiAgentMessage({ userMessage, history, watches = [], brands = [], about = null, transactions = [] }) {
  const safeMessage = String(userMessage || '').trim().slice(0, 1000);
  const updatedHistory = [...history.slice(-11), { role: 'user', content: safeMessage }]
    .map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content || '').slice(0, 1000)
    }));

  try {
    const envUrl = import.meta.env ? import.meta.env.VITE_API_URL : null;
    const rawApiUrl = (envUrl && envUrl.trim() !== '') ? envUrl.trim() : '';
    const apiBase = rawApiUrl ? `${rawApiUrl.replace(/\/+$/, '')}/api` : '/api';

    const backendRes = await fetch(`${apiBase}/ai/chat`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'WatchLab'
      },
      body: JSON.stringify({ messages: updatedHistory })
    });

    const data = await backendRes.json().catch(() => ({}));

    if (backendRes.ok && data.reply) {
      return { reply: data.reply, hasApiKey: true, provider: 'groq' };
    }
    console.warn(`Backend AI route returned HTTP ${backendRes.status}:`, data.error || 'No reply');
  } catch (backendErr) {
    console.warn('Backend AI route unavailable, using local catalog search:', backendErr);
  }

  const reply = generateFallbackResponse(safeMessage, watches, { brands, about, transactions });
  return { reply, hasApiKey: false };
}

/**
 * Parses watch IDs from text tags like [WATCH_ID:12] and returns matching watch objects
 */
export function extractWatchCardsFromText(text, watches = []) {
  if (!text || !watches.length) return [];
  const matches = text.match(/\[WATCH_ID:(\d+)\]/g);
  const foundIds = new Set();
  const extracted = [];

  if (matches) {
    for (const match of matches) {
      const idNum = match.replace('[WATCH_ID:', '').replace(']', '');
      if (idNum && !foundIds.has(idNum)) {
        foundIds.add(idNum);
        const watchObj = watches.find(w => String(w.id) === String(idNum));
        if (watchObj) {
          extracted.push(watchObj);
        }
      }
    }
  }

  if (extracted.length === 0) {
    const lowerText = text.toLowerCase();
    for (const w of watches) {
      if (!w || !w.name) continue;
      const modelCodeMatch = w.name.match(/[A-Z0-9]{4,}/i);
      const modelCode = modelCodeMatch ? modelCodeMatch[0].toLowerCase() : null;
      const fullName = w.name.toLowerCase();

      if ((modelCode && modelCode.length >= 4 && lowerText.includes(modelCode)) || lowerText.includes(fullName)) {
        if (!foundIds.has(String(w.id))) {
          foundIds.add(String(w.id));
          extracted.push(w);
        }
      }
    }
  }

  return extracted.slice(0, 5);
}
