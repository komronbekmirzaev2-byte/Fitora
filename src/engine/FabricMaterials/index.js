// Fabric / skin / hair materials.
//
// Textures are clean, *deterministic* tileable patterns (weave, twill, grain, knit) – never random colour noise.
// Every pattern is built as a height field on a canvas and converted to a normal map with a periodic Sobel filter,
// so the tiles wrap without seams. Colour spaces are set explicitly (sRGB for colour maps, linear for data maps),
// mip-maps are generated and anisotropy is applied from the renderer's capabilities.
import * as THREE from 'three';
import { hash2, TAU } from '../../utils/math.js';

export const FABRIC_KEYS = ['cotton', 'denim', 'leather', 'suede', 'wool', 'fleece', 'nylon', 'down', 'membrane', 'polyester', 'mesh'];
export const SHOE_MATERIAL_KEYS = ['leather', 'calf', 'suede', 'nubuck', 'mesh', 'membrane', 'glossy', 'carbon', 'rubber'];

export const FABRICS = {
  cotton: { label: 'Cotton', tile: 0.1, roughness: 0.92, normal: 0.45, ao: 0.5, sheen: 0.35, desc: 'Soft matte cotton weave' },
  denim: { label: 'Denim', tile: 0.1, roughness: 0.86, normal: 0.7, ao: 0.6, sheen: 0.15, desc: 'Twill weave with warp/weft contrast' },
  leather: { label: 'Leather', tile: 0.16, roughness: 0.5, normal: 0.55, ao: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35, desc: 'Pebbled grain with natural highlights' },
  calf: { label: 'Smooth leather', tile: 0.2, roughness: 0.34, normal: 0.08, ao: 0.2, clearcoat: 0.55, clearcoatRoughness: 0.22, desc: 'Polished smooth calf leather' },
  fleece: { label: 'Fleece', tile: 0.05, roughness: 1, normal: 0.6, ao: 0.6, sheen: 1, sheenRoughness: 0.95, desc: 'Brushed, fluffy fleece pile' },
  down: { label: 'Down (puffer)', tile: 0.12, roughness: 0.42, normal: 0.25, ao: 0.35, sheen: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.45, desc: 'Quilted shell filled with down' },
  membrane: { label: 'Waterproof membrane', tile: 0.1, roughness: 0.3, normal: 0.15, ao: 0.25, clearcoat: 0.45, clearcoatRoughness: 0.3, desc: 'Laminated waterproof shell fabric with taped seams' },
  suede: { label: 'Suede', tile: 0.06, roughness: 0.97, normal: 0.12, ao: 0.2, sheen: 1, sheenRoughness: 0.7, desc: 'Matte napped suede' },
  wool: { label: 'Wool', tile: 0.11, roughness: 1, normal: 1.1, ao: 0.8, sheen: 0.9, sheenRoughness: 0.9, desc: 'Soft knitted surface' },
  nylon: { label: 'Nylon', tile: 0.12, roughness: 0.38, normal: 0.3, ao: 0.3, sheen: 0.3, clearcoat: 0.12, clearcoatRoughness: 0.5, desc: 'Smooth technical ripstop' },
  polyester: { label: 'Polyester', tile: 0.07, roughness: 0.52, normal: 0.2, ao: 0.2, sheen: 0.6, sheenRoughness: 0.4, desc: 'Sporty satin-twill finish' },
  mesh: { label: 'Mesh', tile: 0.05, roughness: 0.7, normal: 0.3, ao: 0.2, desc: 'Breathable open mesh' },
  nubuck: { label: 'Nubuck', tile: 0.05, roughness: 0.82, normal: 0.18, ao: 0.2, sheen: 0.7, sheenRoughness: 0.6, desc: 'Fine-napped nubuck' },
  glossy: { label: 'Glossy', tile: 0.1, roughness: 0.08, normal: 0.0, ao: 0, clearcoat: 1, clearcoatRoughness: 0.04, desc: 'High-gloss patent finish' },
  carbon: { label: 'Carbon', tile: 0.04, roughness: 0.3, normal: 0.8, ao: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12, sheen: 0.3, desc: 'Carbon-fibre twill weave' },
  rubber: { label: 'Translucent rubber', tile: 0.1, roughness: 0.18, normal: 0.0, ao: 0, clearcoat: 1, clearcoatRoughness: 0.08, translucent: true, desc: 'Semi-translucent rubber' },
};

let maxAniso = 4;
const texCache = new Map();
const matCache = new Map();
const hasDOM = typeof document !== 'undefined';
let texSize = 256;

export function setTextureQuality(size = 256, anisotropy = 4) {
  if (size !== texSize) {
    texSize = size;
    texCache.forEach((t) => t.dispose && t.dispose());
    texCache.clear();
    matCache.forEach((m) => m.dispose());
    matCache.clear();
  }
  maxAniso = anisotropy;
  texCache.forEach((t) => (t.anisotropy = maxAniso));
}

// ---------- height-field helpers
function mkCanvas(n) {
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  return c;
}

function heightField(n, fn) {
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fn(x / n, y / n);
  return h;
}

function toNormalCanvas(h, n, strength) {
  const c = mkCanvas(n);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const o = (y * n + x) * 4;
      img.data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function toGrayCanvas(h, n, map) {
  const c = mkCanvas(n);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = Math.max(0, Math.min(255, Math.round(map(h[i], i) * 255)));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function tex(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

// ---------- patterns (all periodic over the unit square)
const fract = (x) => x - Math.floor(x);
const smooth = (x) => x * x * (3 - 2 * x);

function cellular(u, v, cells, seed) {
  // periodic Worley noise -> pebbled leather
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (((ix + i) % cells) + cells) % cells;
      const cy = (((iy + j) % cells) + cells) % cells;
      const px = ix + i + 0.15 + 0.7 * hash2(cx, cy, seed);
      const py = iy + j + 0.15 + 0.7 * hash2(cx, cy, seed + 7);
      const d = Math.hypot(x - px, y - py);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) d2 = d;
    }
  }
  return smooth(Math.min(1, (d2 - d1) * 2.4));
}

const PATTERNS = {
  cotton: (u, v) => 0.5 + 0.22 * Math.sin(TAU * u * 56) * Math.sin(TAU * v * 56) + 0.12 * Math.sin(TAU * u * 14),
  denim: (u, v) => 0.5 + 0.3 * Math.sin(TAU * (u * 40 + v * 40)) + 0.1 * Math.sin(TAU * v * 40) + 0.08 * Math.sin(TAU * (v * 3 + Math.sin(TAU * u * 2) * 0.3)),
  leather: (u, v) => 0.2 + 0.8 * cellular(u, v, 22, 3) * (0.85 + 0.15 * cellular(u, v, 11, 9)),
  suede: (u, v) => 0.5 + 0.2 * Math.sin(TAU * u * 90) * Math.sin(TAU * v * 90 + 1.3),
  wool: (u, v) => {
    const N = 20;
    const M = 26;
    const x = fract(u * N);
    const y = fract(v * M);
    const dl = Math.abs(x - (0.5 - 0.5 * y));
    const dr = Math.abs(x - (0.5 + 0.5 * y));
    const w = 0.17;
    const leg = Math.max(Math.exp(-Math.pow(dl / w, 2)), Math.exp(-Math.pow(dr / w, 2)));
    const l2 = Math.max(Math.exp(-Math.pow((x + 1 - (0.5 - 0.5 * y)) / w, 2)), Math.exp(-Math.pow((x - 1 - (0.5 + 0.5 * y)) / w, 2)));
    return 0.15 + 0.85 * Math.min(1, Math.max(leg, l2));
  },
  nylon: (u, v) => {
    const g = (fract(u * 8) < 0.06 || fract(v * 8) < 0.06 ? 0.3 : 0) + 0;
    return 0.5 + g + 0.12 * Math.sin(TAU * u * 64) * Math.sin(TAU * v * 64);
  },
  polyester: (u, v) => 0.5 + 0.3 * Math.sin(TAU * (u * 48 - v * 24)) * Math.sin(TAU * v * 48),
  mesh: (u, v) => 0.5 + 0.2 * Math.sin(TAU * u * 12) * Math.sin(TAU * v * 12),
  nubuck: (u, v) => 0.5 + 0.12 * Math.sin(TAU * u * 70) * Math.sin(TAU * v * 70 + 0.7),
  glossy: () => 0.5,
  carbon: (u, v) => {
    const x = Math.floor(u * 8);
    const y = Math.floor(v * 8);
    const horizontal = (x + y) % 2 === 0;
    const fx = fract(u * 8);
    const fy = fract(v * 8);
    return 0.5 + 0.4 * (horizontal ? Math.sin(Math.PI * fy * 4) : Math.sin(Math.PI * fx * 4)) * 0.5;
  },
  rubber: () => 0.5,
  // smooth calf: almost flat with faint creases
  calf: (u, v) => 0.5 + 0.06 * cellular(u, v, 6, 5) + 0.03 * Math.sin(TAU * (u * 3 + v * 5)),
  // fleece: dense random pile
  fleece: (u, v) => 0.35 + 0.65 * cellular(u, v, 40, 7) * (0.7 + 0.3 * cellular(u, v, 17, 2)),
  // down shell: fine ripstop plus soft puffs between quilting lines
  down: (u, v) => {
    const puff = Math.sin(Math.PI * fract(v * 2));
    const grid = fract(u * 32) < 0.05 || fract(v * 32) < 0.05 ? 0.06 : 0;
    return 0.2 + 0.7 * Math.pow(puff, 0.6) + grid;
  },
  // membrane: tight plain weave with a slight laminate sheen
  membrane: (u, v) => 0.5 + 0.12 * Math.sin(TAU * u * 72) * Math.sin(TAU * v * 72) + 0.05 * Math.sin(TAU * v * 6),
};

function buildFabricMaps(key) {
  if (!hasDOM) return {};
  const ck = `fab:${key}:${texSize}`;
  if (texCache.has(ck)) return texCache.get(ck);
  const n = texSize;
  const spec = FABRICS[key];
  const h = heightField(n, PATTERNS[key]);
  const maps = {};
  maps.normalMap = tex(toNormalCanvas(h, n, key === 'leather' ? 1.6 : key === 'fleece' ? 2.4 : key === 'down' ? 1.4 : key === 'wool' ? 2.2 : key === 'suede' ? 0.8 : key === 'denim' ? 1.1 : 1.2), false);
  maps.aoMap = tex(toGrayCanvas(h, n, (v) => 1 - spec.ao * 0.35 * (1 - v)), false);
  if (key === 'leather') maps.roughnessMap = tex(toGrayCanvas(h, n, (v) => 0.8 + 0.2 * v), false);
  if (key === 'denim') {
    // warp/weft colour contrast (multiplied with the tint colour)
    maps.map = tex(toGrayCanvas(h, n, (v, i) => {
      const x = (i % n) / n;
      const y = Math.floor(i / n) / n;
      const weft = 0.5 + 0.5 * Math.sin(TAU * (x * 40 + y * 40));
      return 0.78 + 0.16 * weft + 0.06 * (v - 0.5);
    }), true);
  }
  if (key === 'wool') maps.map = tex(toGrayCanvas(h, n, (v) => 0.72 + 0.28 * v), true);
  if (key === 'mesh') {
    const c = mkCanvas(n);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#fff';
    const cells = 12;
    const step = n / cells;
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const cx = (i + 0.5 + (j % 2 ? 0.5 : 0)) * step;
        const cy = (j + 0.5) * step;
        for (const ox of [0, -n, n]) {
          ctx.beginPath();
          ctx.arc(cx + ox, cy, step * 0.27, 0, TAU);
          ctx.fill();
        }
      }
    }
    // an opaque knit frame (value 255 => opaque) -> invert: holes must be transparent (0)
    const img = ctx.getImageData(0, 0, n, n);
    for (let i = 0; i < n * n; i++) {
      const hole = img.data[i * 4] > 128;
      const val = hole ? 0 : 255;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = val;
    }
    ctx.putImageData(img, 0, 0);
    maps.alphaMap = tex(c, false);
  }
  texCache.set(ck, maps);
  return maps;
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c;
}

/** Cached fabric material for (fabric, colour). */
export function getFabricMaterial(key, color = '#808080', opts = {}) {
  const fabricKey = FABRICS[key] ? key : 'cotton';
  const ck = `${fabricKey}:${color}:${opts.side || 'front'}:${opts.flat ? 1 : 0}:${texSize}`;
  if (matCache.has(ck)) return matCache.get(ck);
  const spec = FABRICS[fabricKey];
  const maps = opts.flat || fabricKey === 'glossy' || fabricKey === 'rubber' ? {} : buildFabricMaps(fabricKey);
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness: spec.roughness,
    metalness: 0,
    sheen: spec.sheen || 0,
    sheenRoughness: spec.sheenRoughness ?? 0.5,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35),
    clearcoat: spec.clearcoat || 0,
    clearcoatRoughness: spec.clearcoatRoughness ?? 0.4,
    envMapIntensity: fabricKey === 'leather' || fabricKey === 'nylon' ? 1.1 : 0.7,
  });
  if (spec.translucent) {
    m.transparent = true;
    m.opacity = 0.62;
  }
  if (maps.map) m.map = maps.map;
  if (maps.normalMap && spec.normal > 0) {
    m.normalMap = maps.normalMap;
    m.normalScale = new THREE.Vector2(spec.normal, spec.normal);
  }
  if (maps.aoMap && spec.ao > 0) {
    m.aoMap = maps.aoMap;
    m.aoMapIntensity = 0.8;
  }
  if (maps.roughnessMap) m.roughnessMap = maps.roughnessMap;
  if (maps.alphaMap) {
    m.alphaMap = maps.alphaMap;
    m.alphaTest = 0.5;
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.DoubleSide;
  } else if (opts.side === 'double') m.side = THREE.DoubleSide;
  m.userData.sharedMaterial = true;
  m.userData.fabric = fabricKey;
  matCache.set(ck, m);
  return m;
}

export function getPlainMaterial(color, props = {}) {
  const ck = `plain:${color}:${JSON.stringify(props)}`;
  if (matCache.has(ck)) return matCache.get(ck);
  const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), roughness: 0.5, metalness: 0, ...props });
  m.userData.sharedMaterial = true;
  matCache.set(ck, m);
  return m;
}

export function getSkinMaterial(color) {
  const ck = `skin:${color}`;
  if (matCache.has(ck)) return matCache.get(ck);
  const base = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: base,
    roughness: 0.58,
    metalness: 0,
    sheen: 0.5,
    sheenRoughness: 0.6,
    sheenColor: base.clone().lerp(new THREE.Color('#ffb59a'), 0.5),
    clearcoat: 0.08,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.6,
  });
  m.userData.sharedMaterial = true;
  matCache.set(ck, m);
  return m;
}

let hairMaps = null;
export function getHairMaterial(color) {
  const ck = `hair:${color}:${texSize}`;
  if (matCache.has(ck)) return matCache.get(ck);
  if (hasDOM && !hairMaps) {
    const n = texSize;
    const h = heightField(n, (u, v) => 0.5 + 0.3 * Math.sin(TAU * u * 10 + 1.6 * Math.sin(TAU * v * 2)) + 0.2 * Math.sin(TAU * u * 4 + 1.1));
    hairMaps = { normalMap: tex(toNormalCanvas(h, n, 0.9), false) };
  }
  const base = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: base,
    roughness: 0.52,
    metalness: 0,
    sheen: 0.9,
    sheenRoughness: 0.35,
    sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.45),
    clearcoat: 0.2,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.9,
  });
  if (hairMaps) {
    m.normalMap = hairMaps.normalMap;
    m.normalScale = new THREE.Vector2(0.45, 0.45);
  }
  m.userData.sharedMaterial = true;
  matCache.set(ck, m);
  return m;
}

/** Small preview swatch (data URL) of a fabric in a colour, drawn from the same height-field. */
const swatchCache = new Map();
export function fabricSwatch(key, color) {
  if (!hasDOM) return '';
  const ck = `${key}:${color}`;
  if (swatchCache.has(ck)) return swatchCache.get(ck);
  const n = 64;
  const c = mkCanvas(n);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  const base = new THREE.Color(color).convertLinearToSRGB();
  const f = PATTERNS[key];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const hgt = f((x / n) * 1.0, (y / n) * 1.0);
      const m = key === 'mesh' ? (((x >> 2) + (y >> 2)) % 2 ? 0.55 : 1) : 0.7 + 0.5 * (hgt - 0.3);
      const o = (y * n + x) * 4;
      img.data[o] = Math.min(255, base.r * 255 * m);
      img.data[o + 1] = Math.min(255, base.g * 255 * m);
      img.data[o + 2] = Math.min(255, base.b * 255 * m);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  swatchCache.set(ck, url);
  return url;
}

/** Print / decal texture helpers */
export function makeCanvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

export { shade };

/** Printed graphic for the chest of printed tees (transparent, drawn on a canvas). */
const printCache = new Map();
export function getPrintMaterial(baseColor, text = '', inkColor = '') {
  const lum = new THREE.Color(baseColor).getHSL({}).l;
  const ink = inkColor || (lum > 0.55 ? '#14141a' : '#f5f5f7');
  const txt = String(text || '').trim().slice(0, 40);
  const ck = `print:${ink}:${txt}`;
  if (printCache.has(ck)) return printCache.get(ck);
  let map = null;
  if (hasDOM && txt) {
    // the user's own chest text: wrapped into up to 3 lines, as large as fits
    const c = mkCanvas(512);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = txt.split(/\s+/);
    let lines = [txt];
    let size = 120;
    const fits = (ls, sz) => {
      ctx.font = `800 ${sz}px Manrope, Inter, Arial, sans-serif`;
      return ls.every((l) => ctx.measureText(l).width < 470) && ls.length * sz * 1.1 < 470;
    };
    const wrap = (n) => {
      const per = Math.ceil(words.length / n);
      const out = [];
      for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(' '));
      return out;
    };
    for (size = 120; size > 26; size -= 6) {
      const opts = [1, 2, 3].map(wrap).filter((ls) => fits(ls, size));
      if (opts.length) {
        lines = opts[0];
        break;
      }
    }
    ctx.font = `800 ${size}px Manrope, Inter, Arial, sans-serif`;
    const lh = size * 1.1;
    lines.forEach((l, i) => ctx.fillText(l, 256, 256 + (i - (lines.length - 1) / 2) * lh));
    map = makeCanvasTexture(c);
  } else if (hasDOM) {
    const c = mkCanvas(512);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 200, 120, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(150, 250);
    ctx.lineTo(256, 120);
    ctx.lineTo(362, 250);
    ctx.closePath();
    ctx.fill();
    ctx.font = '800 92px Manrope, Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FITORA', 256, 395);
    ctx.font = '600 28px Inter, Arial, sans-serif';
    ctx.fillText('YOUR STYLE. YOUR RULES.', 256, 445);
    map = makeCanvasTexture(c);
  }
  if (map) {
    // the chest patch is parametrised right-to-left: mirror the texture so the print reads correctly
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = -1;
    map.offset.x = 1;
  }
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.02, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.sharedMaterial = true;
  printCache.set(ck, m);
  return m;
}
