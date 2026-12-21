import { formatPrice } from '../utils/format';

/**
 * Smart Catalog Fallback — answers questions using live watch inventory data
 * if the backend Groq AI proxy is temporarily unreachable or rate-limited.
 */
function generateFallbackResponse(userMessage, watches = []) {
  const query = userMessage.toLowerCase().trim();

  const brandMap = {
    seiko: watches.filter(w => w.brand?.toLowerCase().includes('seiko')),
    tissot: watches.filter(w => w.brand?.toLowerCase().includes('tissot')),
    omega: watches.filter(w => w.brand?.toLowerCase().includes('omega')),
    'tag heuer': watches.filter(w => w.brand?.toLowerCase().includes('tag')),
    tag: watches.filter(w => w.brand?.toLowerCase().includes('tag'))
  };

  for (const [keyword, matched] of Object.entries(brandMap)) {
    if (query.includes(keyword)) {
      if (matched.length > 0) {
        return `Here are our **${matched[0].brand}** watches currently available:\n\n` +
          matched.map(w => `• **${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) ${Number(w.stock) > 0 ? '✅ In Stock' : '❌ Sold Out'} [WATCH_ID:${w.id}]`).join('\n') +
          `\n\nInterested? Contact **Bea** on WhatsApp or Messenger to inquire!`;
      }
      return `We currently don't have any ${keyword.charAt(0).toUpperCase() + keyword.slice(1)} watches in stock right now. You can reach **Bea** on WhatsApp or Messenger to request custom sourcing!`;
    }
  }

  if (query.includes('cheap') || query.includes('affordable') || query.includes('budget') || query.includes('lowest') || query.includes('cheapest')) {
    const sorted = [...watches].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (sorted.length > 0) {
      return `Here are our most affordable watches starting from ${formatPrice(sorted[0].price)}:\n\n` +
        sorted.slice(0, 4).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) [WATCH_ID:${w.id}]`).join('\n');
    }
  }

  if (query.includes('expensive') || query.includes('premium') || query.includes('luxury') || query.includes('highest') || query.includes('most expensive') || query.includes('top')) {
    const sorted = [...watches].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    if (sorted.length > 0) {
      return `Our top timepieces by value:\n\n` +
        sorted.slice(0, 4).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) [WATCH_ID:${w.id}]`).join('\n');
    }
  }

  if (query.includes('brand new') || query.includes('new watch')) {
    const brandNew = watches.filter(w => w.condition?.toLowerCase().includes('brand') || w.condition?.toLowerCase().includes('new'));
    if (brandNew.length > 0) {
      return `Here are our **Brand New** watches:\n\n` +
        brandNew.map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} [WATCH_ID:${w.id}]`).join('\n');
    }
    return `We don't currently have Brand New watches listed, but new arrivals come in regularly! Contact **Bea** to be notified.`;
  }

  if (query.includes('pre-owned') || query.includes('pre owned') || query.includes('second hand') || query.includes('used')) {
    const preOwned = watches.filter(w => w.condition?.toLowerCase().includes('pre'));
    if (preOwned.length > 0) {
      return `Here are our **Pre-Owned** watches in excellent condition:\n\n` +
        preOwned.map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} [WATCH_ID:${w.id}]`).join('\n');
    }
  }

  if (query.includes('in stock') || query.includes('available') || query.includes('stock')) {
    const inStock = watches.filter(w => Number(w.stock || 0) > 0);
    if (inStock.length > 0) {
      return `We have **${inStock.length} watches** currently in stock:\n\n` +
        inStock.slice(0, 5).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} ✅ [WATCH_ID:${w.id}]`).join('\n') +
        (inStock.length > 5 ? `\n\n...and ${inStock.length - 5} more! View the full Collection page.` : '');
    }
  }

  if (query.includes('location') || query.includes('where') || query.includes('cebu') || query.includes('meetup') || query.includes('meet') || query.includes('address')) {
    return `📍 We are located at **Gorordo Avenue, Cebu City**.\n\n**Delivery Options:**\n• Meetups within Cebu City (send a message in advance to schedule)\n• Local delivery via Maxim / Angkas\n• Worldwide shipping via LBC and DHL Express\n\nContact **Bea** on WhatsApp or Messenger to schedule a meetup!`;
  }

  if (query.includes('contact') || query.includes('bea') || query.includes('owner') || query.includes('message') || query.includes('whatsapp') || query.includes('messenger')) {
    return `You can reach **Bea** (Founder of WatchLab Cebu) directly:\n\n• 💬 **Facebook Messenger** — facebook.com/p/Watch-Lab-Cebu-61571550718463\n• 📱 **WhatsApp** — available for inquiries and meetup scheduling\n\nShe's very responsive and will help you find the right watch! 😊`;
  }

  if (query.includes('price') || query.includes('cost') || query.includes('how much') || query.includes('peso') || query.includes('₱')) {
    const sorted = [...watches].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (sorted.length > 0) {
      return `Our watches range from **${formatPrice(sorted[0].price)}** to **${formatPrice(sorted[sorted.length - 1].price)}**.\n\nHere's a sample of our current listings:\n\n` +
        sorted.slice(0, 4).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) [WATCH_ID:${w.id}]`).join('\n');
    }
  }

  if (query.includes('show') || query.includes('all watches') || query.includes('catalog') || query.includes('list') || query.includes('what do you have') || query.includes('collection')) {
    if (watches.length > 0) {
      return `Here's our current WatchLab Cebu collection (${watches.length} watches):\n\n` +
        watches.slice(0, 6).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) ${Number(w.stock) > 0 ? '✅' : '❌'} [WATCH_ID:${w.id}]`).join('\n') +
        (watches.length > 6 ? `\n\n...and ${watches.length - 6} more! View the full catalog on the **Collection** page.` : '');
    }
  }

  if (query.includes('warranty') || query.includes('authentic') || query.includes('legit') || query.includes('original') || query.includes('genuine') || query.includes('dti')) {
    return `✅ **100% Guaranteed Authentic** — All our watches are verified genuine timepieces.\n\n• **Warranty Included** on eligible pieces\n• **DTI Registered** business\n• **300+ Watches Sold** with trusted customer satisfaction\n\nYou can shop with full confidence at WatchLab Cebu! 🎉`;
  }

  if (query.includes('ship') || query.includes('deliver') || query.includes('lbc') || query.includes('dhl') || query.includes('nationwide') || query.includes('province')) {
    return `📦 **We ship nationwide and worldwide!**\n\n• 🏍️ Local delivery via **Maxim / Angkas** (within Cebu City)\n• 📦 Nationwide shipping via **LBC**\n• 🌍 International shipping via **DHL Express**\n\nContact Bea on WhatsApp or Messenger to arrange shipping for your order!`;
  }

  const matches = watches.filter(w => {
    const searchIn = `${w.brand} ${w.name} ${w.description}`.toLowerCase();
    const words = query.split(/\s+/).filter(word => word.length > 2);
    return words.some(word => searchIn.includes(word));
  });
  if (matches.length > 0) {
    return `Here are WatchLab Cebu watches matching your search:\n\n` +
      matches.slice(0, 5).map(w => `• **${w.brand} ${w.name}** — ${formatPrice(w.price)} (${w.condition || 'Pre-Owned'}) [WATCH_ID:${w.id}]`).join('\n');
  }

  return `Hi there! 👋 I'm the **WatchLab Cebu AI Concierge**.\n\nWe currently have **${watches.length} watches** in our collection from top brands: **Seiko, Tissot, Omega, and Tag Heuer**.\n\nYou can ask me about:\n• 🔍 Specific brands or models\n• 💰 Pricing and budget ranges\n• ✅ Stock availability\n• 📍 Location and delivery options\n• 📞 How to contact Bea\n\nHow can I help you find your perfect timepiece today?`;
}

/**
 * Calls the server-side AI proxy only (never exposes API keys in the browser
 * and lets the backend build the authoritative system prompt).
 */
export async function sendAiAgentMessage({ userMessage, history, watches = [] }) {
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
  } catch (backendErr) {
    console.warn('Backend AI route unavailable, using local catalog search:', backendErr);
  }

  const reply = generateFallbackResponse(safeMessage, watches);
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
