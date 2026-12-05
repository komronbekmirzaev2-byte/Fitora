// Demo catalogue: every product is backed by its own procedural 3D model (the `type`), colourway and fabric.
import { TOP_SPECS } from '../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS, ACCESSORY_SUB } from '../engine/ClothingGenerator/accessories.js';
import { SIZES } from '../engine/ClothingGenerator/kit.js';

export const CATEGORIES = [
  { id: 'tops', label: 'Top Wear', short: 'Tops' },
  { id: 'bottoms', label: 'Bottom Wear', short: 'Bottoms' },
  { id: 'footwear', label: 'Footwear', short: 'Footwear' },
  { id: 'accessories', label: 'Accessories', short: 'Accessories' },
];

/** Extra tabs inside Accessories: id -> [label, slot]. */
export const ACC_TABS = [['hats', 'Hats', 'headwear'], ['bags', 'Bags', 'bag'], ['watches', 'Watches', 'wrist'], ['glasses', 'Glasses', 'eyewear']];

// slot used when a product is put on the avatar
export const SLOT_OF = { inner: 'tops', mid: 'tops', outer: 'tops', bottom: 'bottoms', shoes: 'footwear', headwear: 'accessories', eyewear: 'accessories', wrist: 'accessories', bag: 'accessories' };
export const SLOT_LABEL = { inner: 'Inner layer', mid: 'Mid layer', outer: 'Outer layer', bottom: 'Bottoms', shoes: 'Footwear', headwear: 'Headwear', eyewear: 'Eyewear', wrist: 'Wrist', bag: 'Bag' };

const DESC = {
  'tshirt-regular': 'Everyday crew-neck tee in soft cotton with a clean regular fit and ribbed collar.',
  'tshirt-oversize': 'Dropped shoulders, boxy body and long sleeves – a relaxed oversize silhouette.',
  'tshirt-slim': 'Close-cut slim tee that follows the body without feeling tight.',
  'tshirt-long': 'Longline tee that falls past the hip, made for layering.',
  'tshirt-printed': 'Regular tee with a chest graphic printed on the fabric.',
  'shirt': 'Button-up shirt with chest pocket, collar and buttoned cuffs.',
  'hoodie-classic': 'Heavy fleece hoodie with kangaroo pocket, drawcord hood and ribbed cuffs.',
  'hoodie-oversize': 'Extra-roomy hoodie with a dropped shoulder and a thick drawcord hood.',
  'hoodie-zip': 'Full-zip hoodie with side pockets and metal zipper.',
  'sweatshirt': 'Crewneck sweatshirt with ribbed neck, cuffs and hem.',
  'sweater': 'Chunky knit sweater with a rolled rib neck and cuffs.',
  'puffer': 'Quilted baffle puffer jacket with stand collar and zipped pockets.',
  'bomber': 'Classic bomber with rib collar, cuffs and hem and a full zip.',
  'leather-jacket': 'Biker-style leather jacket with lapel collar, zipper and chest pocket.',
  'denim-jacket': 'Trucker denim jacket with contrast stitching and two chest pockets.',
  'windbreaker': 'Light water-resistant windbreaker with a packable hood.',
  'winter-jacket': 'Insulated winter parka with fur-trimmed hood and deep baffles.',
  'baggy-jeans': 'Baggy denim with a low-slung stack at the hem, belt loops and five pockets.',
  'straight-jeans': 'Straight-leg jeans with classic five-pocket detailing and contrast stitching.',
  'slim-jeans': 'Slim tapered denim with a clean ankle.',
  'cargo': 'Utility cargo pants with big thigh pockets and cuffed hems.',
  'wide-pants': 'Wide-leg trousers with a sharp centre crease.',
  'classic-pants': 'Tailored classic trousers with a pressed crease.',
  'joggers': 'Tapered joggers with an elastic waist, drawcord and rib cuffs.',
  'sweatpants': 'Soft straight sweatpants with elastic waistband and drawcord.',
  'shorts': 'Knee-length shorts with belt loops and side pockets.',
  'lowtop': 'Clean low-top sneakers with a side swoosh and flat laces.',
  'hightop': 'High-top sneakers with an ankle patch and padded collar.',
  'chunky': 'Chunky runner with a thick midsole and lugged outsole.',
  'basketball': 'Basketball shoes with an ankle strap and chevron traction.',
  'running': 'Lightweight mesh running shoes with a pull tab.',
  'casual': 'Minimal casual lace-ups with a side stripe.',
  'boots': 'Rugged lace-up boots with a block heel and lugged sole.',
  'trail': 'Trail shoes with a toe bumper and deep lugs.',
  'oxford': 'Classic smooth-leather oxford shoes on a slim last with a thin leather sole.',
  'loafer': 'Slip-on suede loafers with a low heel.',
  'winter-boots': 'Insulated lace-up winter boots with a shearling cuff and a deep-lug sole.',
  'cap': 'Six-panel baseball cap with a curved brim.',
  'beanie': 'Warm knitted beanie with a folded cuff.',
  'sunglasses': 'Glossy sunglasses with dark tinted lenses.',
  'watch': 'Minimal wrist watch with a nylon strap.',
  'backpack': 'Roomy daypack with a front pocket, zipper and padded shoulder straps.',
  'crossbody': 'Compact crossbody bag with a flap and a strap worn across the chest.',
  'messenger': 'Large messenger bag with a flap, worn across the body.',
};

// [type, [[colour name, hex, fabric?, attrs?], ...]]  (attrs: real characteristics, see data/attributes.js)
const RAW = [
  ['tshirt-regular', [['White', '#f1f1f3'], ['Black', '#1a1b1f'], ['Sky', '#79b4e8']]],
  ['tshirt-oversize', [['Sand', '#cbb89a'], ['Charcoal', '#3a3d45']]],
  ['tshirt-slim', [['Navy', '#22304f'], ['Forest', '#2f5d46']]],
  ['tshirt-long', [['Off-white', '#e6e0d3'], ['Graphite', '#2f3138']]],
  ['tshirt-printed', [['Black', '#17181c'], ['Cream', '#eae3d2']]],
  ['shirt', [['Oxford Blue', '#8fb0d9'], ['White', '#f2f2f0']]],
  ['hoodie-classic', [['Slate', '#5b6b8a'], ['Black', '#1c1d21']]],
  ['hoodie-oversize', [['Heather Grey', '#8a8d95'], ['Violet', '#7a62c9']]],
  ['hoodie-zip', [['Olive', '#5c6444'], ['Navy', '#1f2b48']]],
  ['sweatshirt', [['Burgundy', '#6e2635'], ['Stone', '#b5b0a4']]],
  ['sweater', [['Oatmeal', '#cdbfa6'], ['Deep Teal', '#245a63']]],
  ['puffer', [['Black', '#18191d'], ['Cobalt', '#2f55c4']]],
  ['bomber', [['Olive', '#4d5640'], ['Black', '#1a1b1f']]],
  ['leather-jacket', [['Black', '#1b1b1d'], ['Cognac', '#7a4528']]],
  ['denim-jacket', [['Mid Wash', '#4b6a96'], ['Dark Wash', '#27385a']]],
  ['windbreaker', [['Signal Red', '#c93a3a'], ['Mint', '#6fc3b0']]],
  ['winter-jacket', [['Ink', '#1d2433'], ['Khaki', '#6b6a4a']]],
  ['baggy-jeans', [['Washed Blue', '#4f6f9c'], ['Black', '#202226']]],
  ['straight-jeans', [['Indigo', '#2f4468'], ['Light Wash', '#7d9cc4']]],
  ['slim-jeans', [['Dark Indigo', '#222f4a'], ['Grey', '#5c6068']]],
  ['cargo', [['Khaki', '#7b7655'], ['Black', '#222326']]],
  ['wide-pants', [['Cream', '#d8cfba'], ['Charcoal', '#34363d']]],
  ['classic-pants', [['Navy', '#222c45'], ['Taupe', '#7d7264']]],
  ['joggers', [['Grey', '#6b6e76'], ['Black', '#1c1d20']]],
  ['sweatpants', [['Heather', '#9a9ca3'], ['Navy', '#222a44']]],
  ['shorts', [['Sand', '#c4b393'], ['Denim', '#4c6890']]],
  ['lowtop', [['White', '#f0f0f0'], ['Black', '#1f2024']]],
  ['hightop', [['Red', '#cc3b3b'], ['White', '#efefef']]],
  ['chunky', [['Grey Mix', '#a2a5ad'], ['Cream', '#e5dcc8']]],
  ['basketball', [['Royal', '#3c63c8'], ['Black', '#1b1c20']]],
  ['running', [['Volt', '#c8e04a'], ['Slate', '#4e5568']]],
  ['casual', [['Canvas', '#d9d2c0'], ['Navy', '#26304d']]],
  ['boots', [['Tan', '#8a5a34'], ['Black', '#1d1c1b']]],
  ['trail', [['Moss', '#58704a'], ['Orange', '#d9702f']]],
  ['cap', [['Black', '#191a1d'], ['Red', '#b52f2f'], ['Navy', '#1f2a48']]],
  ['beanie', [['Charcoal', '#33353b'], ['Mustard', '#c99a2e']]],
  ['sunglasses', [['Black', '#15161a'], ['Tortoise', '#6b4a2b']]],
  ['watch', [['Midnight', '#23252c'], ['Olive', '#4d5640']]],
  ['backpack', [['Black', '#1b1c20'], ['Olive', '#4d5640'], ['Navy', '#1f2b48']]],
  ['crossbody', [['Black', '#1b1b1d'], ['Cognac', '#7a4528']]],
  ['messenger', [['Charcoal', '#3a3d45'], ['Khaki', '#7b7655']]],
  // added later: kept at the end so the ids of existing products (saved in wardrobes) never change
  ['oxford', [['Brown', '#4a2e1c'], ['Black', '#16130f']]],
  ['loafer', [['Tobacco', '#6b4a2e', 'suede'], ['Navy', '#25304a', 'suede']]],
  // two winter boots that really differ: treated suede repels water, sealed leather keeps it out
  ['winter-boots', [['Tan', '#8a6a4a', 'suede', { features: ['insulated', 'waterResistant', 'antiSlip'] }], ['Black', '#1b1917', 'leather', { material: 'leather', features: ['insulated', 'waterproof', 'antiSlip'] }]]],
];

const categoryOf = (type) =>
  TOP_SPECS[type] ? 'tops' : BOTTOM_SPECS[type] ? 'bottoms' : SHOE_SPECS[type] ? 'footwear' : 'accessories';
const specOf = (type) => TOP_SPECS[type] || BOTTOM_SPECS[type] || SHOE_SPECS[type] || ACCESSORY_SPECS[type];
const slotOf = (type) => {
  if (TOP_SPECS[type]) return TOP_SPECS[type].slot === 'base' ? 'inner' : TOP_SPECS[type].slot;
  if (BOTTOM_SPECS[type]) return 'bottom';
  if (SHOE_SPECS[type]) return 'shoes';
  return ACCESSORY_SPECS[type].slot;
};

export const PRODUCTS = [];
let n = 0;
RAW.forEach(([type, colourways]) => {
  const spec = specOf(type);
  const category = categoryOf(type);
  colourways.forEach(([cname, color, fabric, attrs]) => {
    n++;
    PRODUCTS.push({
      id: `p${String(n).padStart(3, '0')}`,
      type,
      name: `${spec.label} — ${cname}`,
      baseName: spec.label,
      family: spec.family,
      category,
      sub: category === 'accessories' ? ACCESSORY_SUB[spec.slot] : null,
      slot: slotOf(type),
      color,
      colorName: cname,
      fabric: fabric || spec.upperFabric || spec.fabric || 'cotton',
      ...(attrs ? { attrs } : {}),
      description: DESC[type],
      sizes: category === 'accessories' ? ['One size'] : category === 'footwear' ? ['38', '39', '40', '41', '42', '43', '44', '45'] : SIZES,
      popularity: (n * 37) % 100,
      addedAt: n,
    });
  });
});

export const productById = (id) => PRODUCTS.find((p) => p.id === id);
export const FAMILIES = Array.from(new Set(PRODUCTS.map((p) => p.family)));
export const COLOR_FILTERS = [
  ['Black', '#1a1b1f'], ['Grey', '#8a8d95'], ['White', '#f1f1f3'], ['Blue', '#3f63a8'], ['Green', '#4f6a48'],
  ['Red', '#c0392b'], ['Brown', '#8a5a34'], ['Beige', '#cbb89a'], ['Violet', '#7a62c9'], ['Yellow', '#c8e04a'],
];

function hueClass(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (l < 0.16) return 'Black';
  if (l > 0.86) return 'White';
  if (d < 0.1) return 'Grey';
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (l > 0.65 && d < 0.25) return 'Beige';
  if (h < 15 || h >= 345) return 'Red';
  if (h < 45) return l < 0.45 ? 'Brown' : 'Beige';
  if (h < 70) return 'Yellow';
  if (h < 170) return 'Green';
  if (h < 255) return 'Blue';
  if (h < 345) return 'Violet';
  return 'Grey';
}
PRODUCTS.forEach((p) => {
  p.colorClass = hueClass(p.color);
});

/** Build the outfit item for a product (default size M / 42). */
export function itemFromProduct(p, overrides = {}) {
  return {
    type: p.type,
    color: p.color,
    fabric: p.fabric,
    size: p.category === 'accessories' ? 'M' : p.category === 'footwear' ? 'M' : 'M',
    productId: p.id,
    name: p.name,
    ...(p.attrs ? { attrs: JSON.parse(JSON.stringify(p.attrs)) } : {}),
    ...overrides,
  };
}
