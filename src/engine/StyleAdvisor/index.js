// Rule-based fashion advice that works without any API key: "Improve my look" suggestions the user can apply or
// decline, weather requirements, seasonal sets, several generated outfits and "look from a text description".
// Everything is picked from the user's wardrobe (and, if allowed, FITORA's own 3D catalogue); nothing is invented.
// Item characteristics come from attrsOf(), so waterproof / water-resistant / insulated are only claimed when the item
// really has them.
import { analyseOutfit } from '../StyleAnalysis/index.js';
import { randomOutfit, seedFromString } from '../OutfitGenerator/index.js';
import { attrsOf } from '../../data/attributes.js';
import { colourClassOf } from '../../data/searchTerms.js';

const MAIN = ['inner', 'mid', 'outer', 'bottom', 'shoes'];
const hasTop = (o) => !!(o.inner || o.mid || o.outer);
const scoreOf = (o) => analyseOutfit(o).score;
const same = (a, b) => !!a && !!b && a.type === b.type && a.color === b.color && (a.fabric || '') === (b.fabric || '') && (a.name || '') === (b.name || '');
const worn = (o, slot) => o[slot] && o[slot].type && !o[slot]._base;

/** Temperature (°C) → season key used by attrsOf. */
export function seasonOfTemp(temp) {
  if (temp == null || Number.isNaN(temp)) return null;
  if (temp <= 5) return 'winter';
  if (temp <= 17) return 'demi';
  return 'summer';
}
/** Current season by month (northern hemisphere: Tashkent / Moscow). */
export function seasonOfDate(d = new Date()) {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m >= 5 && m <= 7) return 'summer';
  return 'demi';
}

/**
 * What the weather asks for: { season, needs: [{ slot, feature?, key }], avoid: [...] }.
 * weather: { temp, rain, wind } from fetchWeather.
 */
export function weatherNeeds(weather) {
  if (!weather) return { season: null, needs: [], avoid: [] };
  const season = seasonOfTemp(weather.temp);
  const needs = [];
  const avoid = [];
  if (season === 'winter') {
    needs.push({ slot: 'outer', feature: 'insulated', key: 'An insulated jacket or puffer' });
    needs.push({ slot: 'shoes', feature: 'insulated', key: 'Insulated winter shoes' });
    needs.push({ slot: 'headwear', key: 'A warm hat' });
  } else if (season === 'demi') {
    needs.push({ slot: 'outer', key: 'A light jacket or a warm layer' });
  } else if (weather.temp >= 26) {
    avoid.push({ slot: 'outer', key: 'No jacket: it is hot' });
    needs.push({ slot: 'shoes', feature: 'breathable', key: 'Light, breathable shoes', soft: true });
  }
  if (weather.rain) needs.push({ slot: 'shoes', feature: 'wet', key: 'Waterproof or water-resistant shoes' });
  if (weather.rain && season !== 'summer') needs.push({ slot: 'outer', feature: 'wet', key: 'A jacket that repels rain' });
  if (season === 'winter' || weather.rain) needs.push({ slot: 'shoes', feature: 'antiSlip', key: 'An anti-slip sole', soft: true });
  if (weather.wind >= 30) needs.push({ slot: 'outer', key: 'A windproof outer layer', soft: true });
  return { season, needs, avoid };
}

const hasFeature = (item, f) => {
  const a = attrsOf(item);
  if (f === 'wet') return a.features.includes('waterproof') || a.features.includes('waterResistant');
  return a.features.includes(f);
};
const fitsSeason = (item, season) => !season || attrsOf(item).seasons.includes(season);

/** Best entry of `slot` from the pool for an outfit, optionally filtered; returns { entry, score } or null. */
function bestFor(outfit, pool, slot, filter = () => true) {
  let best = null;
  for (const e of pool) {
    if (e.slot !== slot || !filter(e.item) || same(e.item, outfit[slot])) continue;
    const s = scoreOf({ ...outfit, [slot]: e.item }) + (e.source === 'wardrobe' ? 3 : 0); // prefer what the user owns
    if (!best || s > best.score) best = { entry: e, score: s };
  }
  return best;
}

const sug = (id, slot, entry, key, reason, params = {}) => ({ id, slot, key, reason, params: { ...params, name: entry ? entry.name || entry.item.name : '' }, patch: { [slot]: entry ? entry.item : null }, item: entry ? entry.item : null, source: entry ? entry.source : null });

/**
 * "Improve my look": concrete changes, each { id, key, reason, params, patch, gain }. Applying a suggestion means
 * merging its patch into the outfit (null removes the slot). Ordered by importance, at most `max`.
 */
export function improveLook(outfit, pool, { weather = null, season = null, max = 6 } = {}) {
  const o = outfit || {};
  const out = [];
  const used = new Set();
  const season0 = (weather && seasonOfTemp(weather.temp)) || season;
  const add = (s) => {
    if (!s || used.has(s.slot)) return;
    used.add(s.slot);
    s.gain = scoreOf({ ...o, ...s.patch }) - scoreOf(o);
    out.push(s);
  };

  // 1) the look is incomplete
  if (!hasTop(o)) {
    const b = bestFor(o, pool, 'mid', (it) => fitsSeason(it, season0)) || bestFor(o, pool, 'inner', (it) => fitsSeason(it, season0)) || bestFor(o, pool, 'mid') || bestFor(o, pool, 'inner');
    if (b) add(sug('top', b.entry.slot, b.entry, 'Add a top: {name}', 'The look has no top yet.'));
  }
  if (!worn(o, 'bottom')) {
    const b = bestFor(o, pool, 'bottom', (it) => fitsSeason(it, season0)) || bestFor(o, pool, 'bottom');
    if (b) add(sug('bottom', 'bottom', b.entry, 'Add bottoms: {name}', 'The look has no bottoms yet.'));
  }

  // 2) shoes: missing, wrong season, not for rain / cold
  const shoeNeeds = [];
  if (season0 === 'winter') shoeNeeds.push('insulated');
  if (weather && weather.rain) shoeNeeds.push('wet');
  const shoesOk = (it) => fitsSeason(it, season0) && shoeNeeds.every((f) => hasFeature(it, f));
  if (!worn(o, 'shoes')) {
    const b = bestFor(o, pool, 'shoes', shoesOk) || bestFor(o, pool, 'shoes', (it) => fitsSeason(it, season0)) || bestFor(o, pool, 'shoes');
    if (b) add(sug('shoes-add', 'shoes', b.entry, 'Add shoes: {name}', 'Shoes finish the look.'));
  } else if (!shoesOk(o.shoes)) {
    const b = bestFor(o, pool, 'shoes', shoesOk);
    if (b) {
      const why = shoeNeeds.includes('insulated') && !hasFeature(o.shoes, 'insulated')
        ? 'Your shoes are not insulated, and it is cold.'
        : shoeNeeds.includes('wet') && !hasFeature(o.shoes, 'wet')
          ? 'Rain is expected: these shoes are neither waterproof nor water-resistant.'
          : 'These shoes are not made for this season.';
      add(sug('shoes-season', 'shoes', b.entry, 'Change shoes to {name}', why));
    }
  }

  // 3) outer layer for the weather / season
  if (season0 === 'winter') {
    if (!worn(o, 'outer') || !hasFeature(o.outer, 'insulated')) {
      const b = bestFor(o, pool, 'outer', (it) => hasFeature(it, 'insulated'));
      if (b) add(sug('outer-warm', 'outer', b.entry, worn(o, 'outer') ? 'Change the jacket to {name}' : 'Add a warm jacket: {name}', 'It is cold: an insulated outer layer keeps you warm.'));
    }
  } else if (weather && weather.temp >= 26 && worn(o, 'outer')) {
    add(sug('outer-off', 'outer', null, 'Take off the jacket', 'It is hot outside.'));
  } else if (weather && weather.rain && !worn(o, 'outer')) {
    const b = bestFor(o, pool, 'outer', (it) => hasFeature(it, 'wet'));
    if (b) add(sug('outer-rain', 'outer', b.entry, 'Add a rain-repelling jacket: {name}', 'Rain is expected.'));
  } else if (season0 === 'demi' && !worn(o, 'outer') && !worn(o, 'mid')) {
    const b = bestFor(o, pool, 'outer', (it) => fitsSeason(it, 'demi'));
    if (b) add(sug('outer-demi', 'outer', b.entry, 'Add a light jacket: {name}', 'Mid-season weather changes quickly.'));
  }
  if (season0 === 'winter' && !worn(o, 'headwear')) {
    const b = bestFor(o, pool, 'headwear', (it) => fitsSeason(it, 'winter'));
    if (b) add(sug('hat', 'headwear', b.entry, 'Add a warm hat: {name}', 'Most heat is lost through the head.'));
  }

  // 4) colour harmony / style consistency: the single swap that raises the score the most, per slot
  const a = analyseOutfit(o);
  const keys = new Set(a.tips.map((x) => x.key));
  const colourReason = keys.has('tip.tooManyColours') ? 'Too many bright colours: a calmer piece balances the look.'
    : keys.has('tip.nearHues') ? 'Two close but different colours clash: this one matches better.'
      : keys.has('tip.lowContrast') ? 'Top and bottom are the same tone: this adds contrast.'
        : keys.has('tip.monotone') ? 'All one colour: this adds some life.'
          : keys.has('tip.mixedStyle') ? 'Sporty and formal pieces are mixed: this keeps one style.'
            : 'This combination scores higher on colour and style rules.';
  const swaps = [];
  for (const slot of MAIN) {
    if (used.has(slot) || !worn(o, slot)) continue;
    const keepSeason = (it) => fitsSeason(it, season0) && (slot !== 'shoes' || shoesOk(it)) && (slot !== 'outer' || season0 !== 'winter' || hasFeature(it, 'insulated'));
    const b = bestFor(o, pool, slot, keepSeason);
    if (!b) continue;
    const gain = scoreOf({ ...o, [slot]: b.entry.item }) - a.score;
    if (gain >= 4) swaps.push({ slot, b, gain });
  }
  swaps.sort((x, y) => y.gain - x.gain);
  for (const s of swaps.slice(0, 2)) add(sug(`swap-${s.slot}`, s.slot, s.b.entry, 'Swap for {name}', colourReason));

  return out.slice(0, max);
}

/** Pool restricted to a season (and the weather's must-have features for shoes / jackets). */
export function seasonalPool(pool, season, weather = null) {
  return pool.filter((e) => {
    const it = e.item;
    if (!['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear'].includes(e.slot)) return true;
    // under a warm jacket, mid-season bottoms and tops are fine in winter
    const layered = season === 'winter' && ['inner', 'mid', 'bottom'].includes(e.slot) && fitsSeason(it, 'demi');
    if (!fitsSeason(it, season) && !layered) return false;
    if (e.slot === 'shoes' && season === 'winter' && !hasFeature(it, 'insulated')) return false;
    if (e.slot === 'outer' && season === 'winter' && !hasFeature(it, 'insulated')) return false;
    if (e.slot === 'shoes' && weather && weather.rain && !hasFeature(it, 'wet')) return false;
    return true;
  });
}

/** A complete set for a season: winter gets a warm jacket and hat when the pool has them, summer has no jacket. */
export function seasonalSet(pool, season, { seed = 1, weather = null } = {}) {
  const p = seasonalPool(pool, season, weather).filter((e) => !(season === 'summer' && e.slot === 'outer'));
  const o = randomOutfit(p, { seed, tries: 24 });
  if (!o) return null;
  if (season === 'winter') {
    const outer = bestFor(o, p, 'outer');
    if (!o.outer && outer) o.outer = outer.entry.item;
    const hat = bestFor(o, p, 'headwear');
    if (!o.headwear && hat) o.headwear = hat.entry.item;
  }
  return o;
}

const sig = (o) => MAIN.map((s) => (o[s] ? `${o[s].type}${o[s].color}` : '-')).join('|');
/** n different complete outfits (deterministic for a given seed). */
export function generateOutfits(pool, n = 4, { seed = 1, season = null, weather = null } = {}) {
  const p = season ? seasonalPool(pool, season, weather) : pool;
  const out = [];
  const seen = new Set();
  for (let i = 0; out.length < n && i < n * 8; i++) {
    const o = randomOutfit(p, { seed: seed * 7919 + i * 104729, tries: 16 });
    if (!o) break;
    const k = sig(o);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ outfit: o, score: scoreOf(o) });
  }
  return out;
}

// ---------- Style Builder: a look from a text description (RU / UZ / EN keywords) ----------
const COLOUR_WORDS = {
  Black: ['черн', 'чёрн', 'qora', 'black'],
  White: ['бел', 'oq', 'white'],
  Grey: ['сер', 'kulrang', 'grey', 'gray'],
  Blue: ['син', 'голуб', 'темно-син', 'ko\'k', 'kok', 'blue', 'navy'],
  Green: ['зел', 'хаки', 'yashil', 'green', 'khaki', 'olive'],
  Red: ['красн', 'бордо', 'qizil', 'red', 'burgundy'],
  Brown: ['коричн', 'jigarrang', 'brown', 'tan'],
  Beige: ['беж', 'крем', 'bej', 'beige', 'cream'],
  Violet: ['фиолет', 'сирен', 'binafsha', 'violet', 'purple'],
  Yellow: ['желт', 'жёлт', 'sariq', 'yellow'],
};
const TYPE_WORDS = [
  [['футболк', 'futbolka', 't-shirt', 'tee'], ['tshirt-regular', 'tshirt-oversize', 'tshirt-slim', 'tshirt-printed', 'tshirt-long']],
  [['рубаш', "ko'ylak", 'koylak', 'shirt'], ['shirt']],
  [['худи', 'толстовк', 'xudi', 'hoodie'], ['hoodie-classic', 'hoodie-oversize', 'hoodie-zip']],
  [['свитшот', 'sweatshirt'], ['sweatshirt']],
  [['свитер', 'джемпер', 'sviter', 'sweater', 'jumper'], ['sweater']],
  [['пуховик', 'puxovik', 'puffer', 'down jacket'], ['puffer']],
  [['бомбер', 'bomber'], ['bomber']],
  [['кожан', 'косух', 'charm kurtka', 'leather jacket'], ['leather-jacket']],
  [['джинсовк', 'джинсовая куртка', 'denim jacket'], ['denim-jacket']],
  [['ветровк', 'shamol', 'windbreaker'], ['windbreaker']],
  [['зимняя куртка', 'qishki kurtka', 'winter jacket', 'парк', 'parka'], ['winter-jacket', 'puffer']],
  [['джинс', 'jinsi', 'jeans'], ['baggy-jeans', 'straight-jeans', 'slim-jeans']],
  [['карго', 'cargo'], ['cargo']],
  [['брюк', 'shim', 'trousers', 'pants', 'chinos'], ['classic-pants', 'wide-pants']],
  [['джоггер', 'joggers'], ['joggers']],
  [['спортивные штаны', 'sweatpants', 'треник'], ['sweatpants']],
  [['шорт', 'shorti', 'shorts'], ['shorts']],
  [['кроссов', 'krossovka', 'sneaker', 'trainers'], ['lowtop', 'chunky', 'running', 'casual', 'hightop', 'basketball']],
  [['кед', 'кеды', 'high-top', 'hightop'], ['hightop']],
  [['ботин', 'botinka', 'boots'], ['boots', 'winter-boots']],
  [['зимн обув', 'зимние ботинки', 'дутик', 'winter boots', 'qishki botinka'], ['winter-boots']],
  [['туфл', 'оксфорд', 'tufli', 'oxford', 'dress shoes'], ['oxford']],
  [['лофер', 'mokasin', 'мокасин', 'loafer'], ['loafer']],
  [['шапк', 'бини', 'shapka', 'beanie'], ['beanie']],
  [['кепк', 'бейсболк', 'kepka', 'cap'], ['cap']],
];
const SEASON_WORDS = { winter: ['зим', 'холод', 'мороз', 'снег', 'qish', 'sovuq', 'winter', 'cold', 'snow'], summer: ['лет', 'жар', 'зной', 'yoz', 'issiq', 'summer', 'hot'], demi: ['осен', 'весн', 'демисезон', 'kuz', 'bahor', 'autumn', 'fall', 'spring'] };
const RAIN_WORDS = ['дожд', 'ливен', 'слякот', "yomg'ir", 'yomgir', 'rain', 'wet'];
const STYLE_WORDS = {
  smart: ['офис', 'делов', 'классик', 'строг', 'свидан', 'театр', 'ofis', 'klassik', 'office', 'smart', 'formal', 'date', 'business'],
  sporty: ['спорт', 'трениров', 'зал', 'бег', 'sport', 'gym', 'run', 'workout'],
  casual: ['повседнев', 'прогулк', 'универ', 'учеб', 'kundalik', 'sayr', 'casual', 'walk', 'everyday'],
};
const SMART = new Set(['shirt', 'sweater', 'classic-pants', 'wide-pants', 'leather-jacket', 'oxford', 'loafer', 'boots', 'winter-boots', 'puffer', 'winter-jacket', 'straight-jeans', 'slim-jeans']);
const SPORT = new Set(['joggers', 'sweatpants', 'running', 'trail', 'basketball', 'windbreaker', 'shorts', 'hoodie-classic', 'hoodie-zip', 'sweatshirt', 'tshirt-regular', 'cap', 'lowtop', 'chunky']);

/** Parses a description into { colours, types, season, rain, style, words } (all optional). */
export function parseStyleText(text) {
  const s = ` ${String(text || '').toLowerCase().replace(/ё/g, 'е')} `;
  const has = (w) => s.includes(w.replace(/ё/g, 'е'));
  const colours = Object.keys(COLOUR_WORDS).filter((c) => COLOUR_WORDS[c].some(has));
  const types = [];
  // more specific phrases win: "зимние ботинки" also contains "ботин"
  for (const [words, ts] of TYPE_WORDS) if (words.some(has)) ts.forEach((x) => !types.includes(x) && types.push(x));
  if (types.includes('winter-boots') && !/ботин(?!.*зим)/.test(s) && SEASON_WORDS.winter.some(has)) {
    const i = types.indexOf('boots');
    if (i >= 0) types.splice(i, 1);
  }
  const season = Object.keys(SEASON_WORDS).find((k) => SEASON_WORDS[k].some(has)) || null;
  const rain = RAIN_WORDS.some(has);
  const style = Object.keys(STYLE_WORDS).find((k) => STYLE_WORDS[k].some(has)) || null;
  return { colours, types, season, rain, style };
}

/**
 * Builds the best outfit for a description from the pool. Returns { outfit, parsed, matched: [slot], missing: [key] }
 * or null when the pool is empty.
 */
export function buildFromText(text, pool, { seed = null } = {}) {
  const q = parseStyleText(text);
  const weather = q.rain ? { rain: true } : null;
  let p = q.season ? seasonalPool(pool, q.season, weather) : weather ? pool.filter((e) => e.slot !== 'shoes' || hasFeature(e.item, 'wet')) : pool;
  if (!p.some((e) => e.slot === 'bottom') || !p.some((e) => e.slot === 'shoes')) p = pool; // too strict: fall back
  const typeSlots = new Set(q.types.map((ty) => (pool.find((e) => e.item.type === ty) || {}).slot).filter(Boolean));
  const wantStyle = (it) => !q.style || (q.style === 'smart' ? SMART.has(it.type) : q.style === 'sporty' ? SPORT.has(it.type) : true);
  const rank = (e) => {
    let r = 0;
    if (q.types.includes(e.item.type)) r += 6;
    else if (typeSlots.has(e.slot)) r -= 6; // the user asked for another type in this slot
    if (q.colours.includes(colourClassOf(e.item.color))) r += 3;
    if (wantStyle(e.item)) r += 2;
    if (q.style === 'smart' && SPORT.has(e.item.type) && !SMART.has(e.item.type)) r -= 3;
    if (q.style === 'sporty' && SMART.has(e.item.type) && !SPORT.has(e.item.type)) r -= 3;
    if (e.source === 'wardrobe') r += 1;
    return r;
  };
  const slots = ['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear'];
  const top = {};
  slots.forEach((slot) => {
    const c = p.filter((e) => e.slot === slot).map((e) => ({ e, r: rank(e) })).sort((a, b) => b.r - a.r);
    top[slot] = c;
  });
  // candidate outfits: combine the best few per slot, then keep the best by rank + style score
  const rnd = (() => { let a = seed == null ? seedFromString(String(text)) : seed; return () => ((a = (Math.imul(a, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; })();
  const pick = (slot, n = 3) => { const c = top[slot].slice(0, n).filter((x) => x.r >= (top[slot][0] ? top[slot][0].r - 3 : 0)); return c.length ? c[Math.floor(rnd() * c.length)] : null; };
  let best = null;
  for (let i = 0; i < 40; i++) {
    const o = {};
    let r = 0;
    const midFirst = typeSlots.has('mid') || (!typeSlots.has('inner') && rnd() < 0.5);
    const tp = pick(midFirst ? 'mid' : 'inner') || pick(midFirst ? 'inner' : 'mid');
    if (tp) { o[tp.e.slot] = tp.e.item; r += tp.r; }
    const wantOuter = typeSlots.has('outer') || q.season === 'winter' || (q.season === 'demi' && rnd() < 0.6) || (q.rain && rnd() < 0.7);
    if (wantOuter && q.season !== 'summer') { const x = pick('outer'); if (x) { o.outer = x.e.item; r += x.r; } }
    for (const slot of ['bottom', 'shoes']) { const x = pick(slot); if (x) { o[slot] = x.e.item; r += x.r; } }
    if (typeSlots.has('headwear') || q.season === 'winter') { const x = pick('headwear'); if (x) { o.headwear = x.e.item; r += x.r; } }
    const total = r * 4 + scoreOf(o);
    if (!best || total > best.total) best = { total, o };
  }
  if (!best || !Object.keys(best.o).length) return null;
  const o = best.o;
  const missing = [];
  for (const ty of q.types) if (!Object.values(o).some((it) => it && it.type === ty) && !q.types.some((t2) => t2 !== ty && Object.values(o).some((it) => it && it.type === t2) && slotOfType(pool, t2) === slotOfType(pool, ty))) missing.push(ty);
  const colourHit = q.colours.filter((c) => Object.values(o).some((it) => it && colourClassOf(it.color) === c));
  return { outfit: o, parsed: q, missingTypes: [...new Set(missing)], missingColours: q.colours.filter((c) => !colourHit.includes(c)) };
}
const slotOfType = (pool, ty) => (pool.find((e) => e.item.type === ty) || {}).slot;
