// Rule-based colour & style analysis. This is NOT an objective measure of taste: it applies simple, well known colour
// and layering rules (neutrals, hue harmony, contrast, style-family consistency) and says so in the UI.
import { colourClassOf } from '../../data/searchTerms.js';
import { TOP_SPECS } from '../ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../ClothingGenerator/accessories.js';

const WORN = ['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];
const specOf = (type) => TOP_SPECS[type] || BOTTOM_SPECS[type] || SHOE_SPECS[type] || ACCESSORY_SPECS[type];

export function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
}
const isNeutral = (hsl) => hsl.s < 0.2 || hsl.l < 0.14 || hsl.l > 0.88;
const hueDist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

// style family of a spec: sporty | casual | smart | outdoor
const FAMILY_STYLE = {
  Hoodies: 'casual', 'T-Shirts': 'casual', Sweatshirts: 'casual', Sweaters: 'smart', Shirts: 'smart', Jackets: 'outdoor',
  Jeans: 'casual', Trousers: 'smart', Joggers: 'sporty', Shorts: 'sporty', Cargo: 'casual',
  Sneakers: 'casual', Runners: 'sporty', Boots: 'outdoor', Headwear: 'casual', Eyewear: 'casual', Wrist: 'casual', Bags: 'casual',
};
const SMART_TYPES = new Set(['shirt', 'sweater', 'classic-pants', 'wide-pants', 'leather-jacket', 'boots']);
const SPORT_TYPES = new Set(['joggers', 'sweatpants', 'running', 'trail', 'basketball', 'windbreaker', 'shorts']);
const styleOf = (type) => (SMART_TYPES.has(type) ? 'smart' : SPORT_TYPES.has(type) ? 'sporty' : (FAMILY_STYLE[(specOf(type) || {}).family] || 'casual'));

/** Returns { score, parts:[{id, score, tipKey, tipVars}], palette:[{slot,hex,cls}], notes:[...] }. Tips are i18n keys. */
export function analyseOutfit(outfit) {
  const items = WORN.map((slot) => ({ slot, it: outfit[slot] })).filter((x) => x.it && x.it.type && !x.it._base);
  const out = { score: 0, parts: [], palette: [], tips: [], count: items.length };
  if (!items.length) return out;
  const cols = items.map(({ slot, it }) => ({ slot, hex: it.color || '#808080', cls: colourClassOf(it.color || '#808080'), hsl: hexToHsl(it.color || '#808080'), type: it.type }));
  out.palette = cols.map((c) => ({ slot: c.slot, hex: c.hex, cls: c.cls }));
  const main = cols.filter((c) => ['inner', 'mid', 'outer', 'bottom', 'shoes'].includes(c.slot));
  const chroma = main.filter((c) => !isNeutral(c.hsl));

  // 1) completeness
  const has = (s) => items.some((x) => x.slot === s);
  const topOk = has('inner') || has('mid') || has('outer');
  let comp = 100;
  if (!topOk) comp -= 40;
  if (!has('bottom')) comp -= 40;
  if (!has('shoes')) comp -= 20;
  out.parts.push({ id: 'complete', score: Math.max(0, comp) });
  if (!topOk) out.tips.push({ key: 'tip.addTop' });
  if (!has('bottom')) out.tips.push({ key: 'tip.addBottom' });
  if (!has('shoes')) out.tips.push({ key: 'tip.addShoes' });

  // 2) colour harmony
  let harm = 100;
  const hues = chroma.map((c) => c.hsl.h);
  if (chroma.length >= 3) {
    // three or more saturated colours: fine only if they are analogous
    const spread = Math.max(...hues.map((a) => Math.max(...hues.map((b) => hueDist(a, b)))));
    if (spread > 70) {
      harm -= 28 + Math.min(24, (chroma.length - 3) * 10);
      out.tips.push({ key: 'tip.tooManyColours' });
    }
  }
  if (chroma.length === 2) {
    const d = hueDist(hues[0], hues[1]);
    if (d > 25 && d < 70) {
      harm -= 18;
      out.tips.push({ key: 'tip.nearHues' });
    } else if (d >= 150) {
      harm += 0; // complementary: classic accent
    }
  }
  if (chroma.length === 0 && main.length >= 3 && new Set(main.map((c) => c.cls)).size === 1) {
    harm -= 8;
    out.tips.push({ key: 'tip.monotone' });
  }
  if (chroma.length === 1) out.tips.push({ key: 'tip.accent' });
  const acc = cols.filter((c) => ['headwear', 'bag', 'eyewear', 'wrist'].includes(c.slot) && !isNeutral(c.hsl));
  if (chroma.length >= 2 && acc.length) {
    harm -= 8;
    out.tips.push({ key: 'tip.accessoryLoud' });
  }
  out.parts.push({ id: 'colour', score: Math.max(0, Math.min(100, harm)) });

  // 3) contrast between top and bottom (lightness)
  const topC = cols.find((c) => c.slot === 'outer') || cols.find((c) => c.slot === 'mid') || cols.find((c) => c.slot === 'inner');
  const botC = cols.find((c) => c.slot === 'bottom');
  let con = 85;
  if (topC && botC) {
    const dl = Math.abs(topC.hsl.l - botC.hsl.l);
    if (dl < 0.08 && hueDist(topC.hsl.h, botC.hsl.h) < 25 && topC.cls === botC.cls) {
      con = 62;
      out.tips.push({ key: 'tip.lowContrast' });
    } else if (dl > 0.25) con = 100;
  }
  out.parts.push({ id: 'contrast', score: con });

  // 4) style consistency (formal / sporty / casual / outdoor)
  const styles = items.filter((x) => ['inner', 'mid', 'outer', 'bottom', 'shoes'].includes(x.slot)).map((x) => styleOf(x.it.type));
  const cnt = {};
  styles.forEach((s) => (cnt[s] = (cnt[s] || 0) + 1));
  let cons = 100;
  if ((cnt.smart || 0) >= 1 && (cnt.sporty || 0) >= 1) {
    cons = 60;
    out.tips.push({ key: 'tip.mixedStyle' });
  } else if (Object.keys(cnt).length >= 3) {
    cons = 80;
  }
  out.parts.push({ id: 'style', score: cons });

  // 5) layering sanity
  let lay = 100;
  if (has('outer') && !has('mid') && !has('inner')) lay -= 15;
  if (has('mid') && has('outer') && outfit.mid && outfit.outer && specOf(outfit.mid.type) && specOf(outfit.outer.type) && (outfit.mid.type || '').startsWith('hoodie') && (outfit.outer.type || '') === 'puffer') lay -= 0;
  out.parts.push({ id: 'layers', score: lay });

  const w = { complete: 0.25, colour: 0.3, contrast: 0.15, style: 0.2, layers: 0.1 };
  out.score = Math.round(out.parts.reduce((a, p) => a + p.score * w[p.id], 0));
  if (!out.tips.length) out.tips.push({ key: 'tip.balanced' });
  return out;
}

/** Colour-match recommendations: suggest colours that go with the dominant colour (names are base-colour keys). */
const PAIRS = {
  Black: ['White', 'Grey', 'Beige', 'Red'],
  White: ['Black', 'Blue', 'Grey', 'Beige'],
  Grey: ['Black', 'White', 'Blue', 'Violet'],
  Blue: ['White', 'Beige', 'Grey', 'Brown'],
  Green: ['Beige', 'White', 'Brown', 'Black'],
  Red: ['Black', 'White', 'Grey', 'Blue'],
  Brown: ['Beige', 'White', 'Blue', 'Green'],
  Beige: ['Brown', 'Blue', 'Green', 'White'],
  Violet: ['Grey', 'White', 'Black', 'Beige'],
  Yellow: ['Grey', 'Blue', 'Black', 'White'],
};
export const colourPairs = (cls) => PAIRS[cls] || PAIRS.Grey;
export const BASE_COLOURS = { Black: '#1a1b1f', Grey: '#8a8d95', White: '#f1f1f3', Blue: '#3f63a8', Green: '#4f6a48', Red: '#c0392b', Brown: '#8a5a34', Beige: '#cbb89a', Violet: '#7a62c9', Yellow: '#c8e04a' };
