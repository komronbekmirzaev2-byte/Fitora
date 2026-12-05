// Local (no AI) outfit generation: Random Outfit and the fallback Outfit of the Day. Picks from the wardrobe, or from
// the catalogue when the wardrobe is too small, then keeps the best of several random candidates by the rule-based score.
import { analyseOutfit } from '../StyleAnalysis/index.js';

const mulberry = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const seedFromString = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** pool: entries from buildPool. Returns { slot: item } with a top, bottom and shoes when the pool allows it. */
export function randomOutfit(pool, { seed = null, tries = 14, keepAccessories = true } = {}) {
  const rnd = seed == null ? Math.random : mulberry(seed);
  const by = (slots) => pool.filter((p) => slots.includes(p.slot));
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const tops = by(['inner', 'mid']);
  const bottoms = by(['bottom']);
  const shoes = by(['shoes']);
  if (!tops.length && !bottoms.length && !shoes.length) return null;
  let best = null;
  for (let i = 0; i < tries; i++) {
    const o = {};
    const t = tops.length ? pick(tops) : null;
    if (t) o[t.slot] = t.item;
    // sometimes layer a second top / jacket
    const outers = by(['outer']);
    if (outers.length && rnd() < 0.4) o.outer = pick(outers).item;
    if (t && t.slot === 'mid' && rnd() < 0.5) {
      const inn = by(['inner']);
      if (inn.length) o.inner = pick(inn).item;
    }
    if (bottoms.length) o.bottom = pick(bottoms).item;
    if (shoes.length) o.shoes = pick(shoes).item;
    if (keepAccessories) {
      for (const slot of ['headwear', 'eyewear', 'wrist', 'bag']) {
        const a = by([slot]);
        if (a.length && rnd() < 0.3) o[slot] = pick(a).item;
      }
    }
    const score = analyseOutfit(o).score + rnd() * 18; // randomness keeps results varied
    if (!best || score > best.score) best = { score, o };
  }
  return best.o;
}

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
