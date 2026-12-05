// Item characteristics used by filters, the shop-search query, the stylist and the weather advice.
// Defaults describe FITORA's own 3D model of each type; a catalogue colourway or the user can override them.
// Waterproof (membrane / sealed seams: water does not get in) and water-resistant (repels light rain / splashes for a
// while) are two different, mutually exclusive features. Nothing is ever claimed that the item does not have.

export const SEASONS = [
  ['summer', 'Summer'],
  ['demi', 'Mid-season'],
  ['winter', 'Winter'],
];

export const SHOE_KINDS = [
  ['sneakers', 'Sneakers'],
  ['classic', 'Classic shoes'],
  ['boots', 'Boots'],
  ['winter', 'Winter boots'],
  ['hightop', 'High-tops'],
  ['sport', 'Sport shoes'],
  ['casual', 'Casual shoes'],
];

export const FEATURES = [
  ['insulated', 'Insulated'],
  ['uninsulated', 'Not insulated'],
  ['waterproof', 'Waterproof'],
  ['waterResistant', 'Water-resistant'],
  ['breathable', 'Breathable'],
  ['antiSlip', 'Anti-slip sole'],
  ['cushioning', 'Soft cushioning'],
];
/** Features that only make sense for footwear. */
export const SHOE_ONLY_FEATURES = ['antiSlip', 'cushioning'];
/** Pairs that can never both be true. */
export const EXCLUSIVE = [
  ['insulated', 'uninsulated'],
  ['waterproof', 'waterResistant'],
];

export const SHOE_MATERIALS = [
  ['leather', 'Leather'],
  ['suede', 'Suede'],
  ['textile', 'Textile'],
  ['synthetic', 'Synthetic'],
];

// shoe type -> default characteristics of the 3D model
const SHOE_ATTRS = {
  lowtop: { kind: 'sneakers', seasons: ['summer', 'demi'], features: ['uninsulated', 'cushioning'], material: 'leather' },
  hightop: { kind: 'hightop', seasons: ['demi'], features: ['uninsulated', 'cushioning'], material: 'leather' },
  chunky: { kind: 'sneakers', seasons: ['summer', 'demi'], features: ['uninsulated', 'cushioning'], material: 'synthetic' },
  basketball: { kind: 'sport', seasons: ['summer', 'demi'], features: ['uninsulated', 'cushioning', 'antiSlip'], material: 'synthetic' },
  running: { kind: 'sport', seasons: ['summer'], features: ['uninsulated', 'breathable', 'cushioning'], material: 'textile' },
  casual: { kind: 'casual', seasons: ['summer'], features: ['uninsulated', 'breathable'], material: 'textile' },
  boots: { kind: 'boots', seasons: ['demi'], features: ['uninsulated', 'waterResistant', 'antiSlip'], material: 'leather' },
  trail: { kind: 'sport', seasons: ['summer', 'demi'], features: ['uninsulated', 'waterResistant', 'antiSlip', 'cushioning'], material: 'synthetic' },
  oxford: { kind: 'classic', seasons: ['summer', 'demi'], features: ['uninsulated'], material: 'leather' },
  loafer: { kind: 'classic', seasons: ['summer', 'demi'], features: ['uninsulated'], material: 'suede' },
  'winter-boots': { kind: 'winter', seasons: ['winter'], features: ['insulated', 'waterResistant', 'antiSlip'], material: 'suede' },
};

// garment type -> seasons / features (material comes from the fabric)
const GARMENT_ATTRS = {
  'tshirt-regular': { seasons: ['summer'] },
  'tshirt-oversize': { seasons: ['summer'] },
  'tshirt-slim': { seasons: ['summer'] },
  'tshirt-long': { seasons: ['summer', 'demi'] },
  'tshirt-printed': { seasons: ['summer'] },
  shirt: { seasons: ['summer', 'demi'] },
  'hoodie-classic': { seasons: ['demi'] },
  'hoodie-oversize': { seasons: ['demi'] },
  'hoodie-zip': { seasons: ['demi'] },
  sweatshirt: { seasons: ['demi'] },
  sweater: { seasons: ['demi', 'winter'] },
  puffer: { seasons: ['winter'], features: ['insulated', 'waterResistant'] },
  bomber: { seasons: ['demi'] },
  'leather-jacket': { seasons: ['demi'] },
  'denim-jacket': { seasons: ['demi'] },
  windbreaker: { seasons: ['summer', 'demi'], features: ['uninsulated', 'waterResistant'] },
  'winter-jacket': { seasons: ['winter'], features: ['insulated', 'waterResistant'] },
  'baggy-jeans': { seasons: ['demi'] },
  'straight-jeans': { seasons: ['demi'] },
  'slim-jeans': { seasons: ['demi'] },
  cargo: { seasons: ['demi'] },
  'wide-pants': { seasons: ['summer', 'demi'] },
  'classic-pants': { seasons: ['demi'] },
  joggers: { seasons: ['demi'] },
  sweatpants: { seasons: ['demi', 'winter'] },
  shorts: { seasons: ['summer'] },
  beanie: { seasons: ['demi', 'winter'] },
  cap: { seasons: ['summer', 'demi'] },
};

// fabric key -> material key used in queries ("кожаный", "хлопковый" …)
export const FABRIC_MATERIAL = {
  cotton: 'cotton', denim: 'denim', leather: 'leather', calf: 'leather', suede: 'suede', nubuck: 'suede', wool: 'wool', fleece: 'fleece',
  nylon: 'nylon', down: 'down', membrane: 'membrane', polyester: 'polyester', mesh: 'textile', glossy: 'synthetic', carbon: 'synthetic', rubber: 'synthetic',
};

export const isShoeType = (type) => !!SHOE_ATTRS[type];

/** Removes contradictions (a later feature of an exclusive pair wins) and duplicates. */
export function sanitizeFeatures(list = []) {
  const out = [];
  for (const f of list) {
    if (!FEATURES.some(([k]) => k === f) || out.includes(f)) continue;
    const pair = EXCLUSIVE.find((p) => p.includes(f));
    if (pair) {
      const other = pair[0] === f ? pair[1] : pair[0];
      const i = out.indexOf(other);
      if (i >= 0) out.splice(i, 1);
    }
    out.push(f);
  }
  return out;
}

/**
 * Characteristics of an outfit / wardrobe item: { kind?, seasons[], features[], material }.
 * `item.attrs` (set by the catalogue or the user) overrides the defaults field by field.
 */
export function attrsOf(item) {
  if (!item || !item.type) return { seasons: [], features: [], material: null };
  const shoe = SHOE_ATTRS[item.type];
  const base = shoe || GARMENT_ATTRS[item.type] || {};
  const own = item.attrs || {};
  let material = own.material || null;
  if (!material) {
    if (shoe) {
      const f = (item.partMaterials && item.partMaterials.upper) || item.fabric;
      material = f && f !== 'cotton' ? shoeMaterialOfFabric(f) || shoe.material : shoe.material;
    } else material = FABRIC_MATERIAL[item.fabric] || null;
  }
  return {
    kind: own.kind || base.kind,
    seasons: own.seasons ? [...own.seasons] : [...(base.seasons || [])],
    features: sanitizeFeatures(own.features ? own.features : base.features || []),
    material,
  };
}

function shoeMaterialOfFabric(f) {
  if (f === 'leather' || f === 'calf' || f === 'glossy') return 'leather';
  if (f === 'suede' || f === 'nubuck') return 'suede';
  if (f === 'mesh' || f === 'cotton' || f === 'membrane') return 'textile';
  if (f === 'carbon' || f === 'rubber' || f === 'nylon' || f === 'polyester') return 'synthetic';
  return null;
}

/** Does an item match footwear filters { kind, season, features[], material } (empty = any)? */
export function matchesShoeFilter(item, flt) {
  const a = attrsOf(item);
  if (flt.kind && a.kind !== flt.kind) return false;
  if (flt.season && !a.seasons.includes(flt.season)) return false;
  if (flt.material && a.material !== flt.material) return false;
  if (flt.features && flt.features.some((f) => !a.features.includes(f))) return false;
  return true;
}

export const featureLabel = (k) => (FEATURES.find(([id]) => id === k) || [k, k])[1];
export const seasonLabel = (k) => (SEASONS.find(([id]) => id === k) || [k, k])[1];
export const kindLabel = (k) => (SHOE_KINDS.find(([id]) => id === k) || [k, k])[1];
export const MATERIAL_LABELS = {
  leather: 'Leather', suede: 'Suede', textile: 'Textile', synthetic: 'Synthetic', cotton: 'Cotton', denim: 'Denim', wool: 'Wool', fleece: 'Fleece',
  nylon: 'Nylon', down: 'Down (puffer)', membrane: 'Waterproof membrane', polyester: 'Polyester',
};
