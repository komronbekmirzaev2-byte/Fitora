// Browser side of the AI stylist: talks only to our own /api (the API key stays on the server).
import { PRODUCTS, productById, itemFromProduct } from '../../data/catalog.js';
import { slotForType } from '../../hooks/useStore.js';
import { colourClassOf } from '../../data/searchTerms.js';

let statusP = null;
export function getAiStatus(force = false) {
  if (!statusP || force) {
    statusP = fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { ai: false }))
      .then((j) => ({ ai: !!j.ai, server: true }))
      .catch(() => ({ ai: false, server: false }));
  }
  return statusP;
}

/** Outfit item for a wardrobe record (same rules as the store's wearWardrobeItem). */
export function wardrobeToItem(w) {
  if (w.kind === 'custom' && w.item) return { ...JSON.parse(JSON.stringify(w.item)), wardrobeId: w.id };
  if (w.kind === 'catalog') {
    const p = productById(w.productId);
    if (p) return itemFromProduct(p, { color: w.color, fabric: w.fabric, size: w.size || 'M' });
  }
  return { type: w.type, color: w.color, fabric: w.fabric || 'cotton', size: w.size || 'M', name: w.name, wardrobeId: w.id, ...(w.upload && w.upload.textured ? { upload: w.id } : {}) };
}

/**
 * Items the AI/randomiser may use: the user's wardrobe, plus (optionally) the catalogue so a new user with an empty
 * wardrobe still gets complete looks. Returns entries { id, slot, name, colour, fabric, source, item }.
 */
export function buildPool(wardrobe, includeCatalog) {
  const out = [];
  wardrobe.forEach((w) => {
    const item = wardrobeToItem(w);
    const slot = slotForType(item.type);
    if (!slot || String(item.type).startsWith('base-')) return;
    out.push({ id: w.id, slot, name: w.name, colour: colourClassOf(item.color), fabric: item.fabric, source: 'wardrobe', item });
  });
  if (includeCatalog) {
    PRODUCTS.forEach((p) => out.push({ id: p.id, slot: p.slot, name: p.name, colour: colourClassOf(p.color), fabric: p.fabric, source: 'catalog', item: itemFromProduct(p) }));
  }
  return out;
}

export const outfitSummary = (outfit) =>
  Object.entries(outfit)
    .filter(([, it]) => it && it.type && !String(it.type).startsWith('base-'))
    .map(([slot, it]) => ({ slot, name: it.name || it.type, colour: colourClassOf(it.color || '#808080') }));

/** payload: { task, text, lang, messages, pool(entries), outfit, weather, occasion } -> { reply, outfit:{slot:item}|null, missing } */
export async function askStylist({ task = 'chat', text = '', lang, messages = [], pool, outfit = {}, weather = '', occasion = '' }) {
  let r;
  try {
    r = await fetch('/api/stylist', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        task, text, lang, messages, weather, occasion,
        pool: pool.map(({ id, slot, name, colour, fabric, source }) => ({ id, slot, name, colour, fabric, source })),
        current: outfitSummary(outfit),
      }),
    });
  } catch {
    throw Object.assign(new Error('network'), { code: 'network' });
  }
  let j = null;
  try {
    j = await r.json();
  } catch {
    /* ignore */
  }
  if (!r.ok) throw Object.assign(new Error((j && j.error) || 'error'), { code: (j && j.error) || 'error', status: r.status, detail: j && j.detail });
  const byId = new Map(pool.map((p) => [p.id, p]));
  let map = null;
  if (j.outfit) {
    map = {};
    Object.entries(j.outfit).forEach(([slot, id]) => {
      const p = byId.get(id);
      if (p && p.slot === slot) map[slot] = p.item;
    });
    if (!Object.keys(map).length) map = null;
  }
  return { reply: j.reply, outfit: map, missing: j.missing || [] };
}

export async function fetchWeather(city) {
  const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`).then((r) => r.json());
  const place = g.results && g.results[0];
  if (!place) throw Object.assign(new Error('city'), { code: 'city' });
  const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,precipitation,wind_speed_10m,weather_code&timezone=auto`).then((r) => r.json());
  const c = w.current;
  return { place: `${place.name}${place.country ? ', ' + place.country : ''}`, temp: Math.round(c.temperature_2m), rain: c.precipitation > 0 || (c.weather_code >= 51 && c.weather_code <= 99), wind: Math.round(c.wind_speed_10m) };
}
