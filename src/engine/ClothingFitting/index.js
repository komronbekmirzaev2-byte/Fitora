// Layered outfit fitting.
//
// Layers are built from the skin outwards: shoes -> bottoms -> inner top -> mid top -> outer top.
// Every layer is generated as an offset surface of the body model and receives the *profile of everything under it*
// (`under.torso(y)`, `under.arm(sn)`, `under.leg(y)`), so a hoodie always clears the tee beneath it and pants always
// clear the shoe shaft.  This is parametric fitting with corrective geometry, not a physical cloth simulation.
import * as THREE from 'three';
import { buildTop, TOP_SPECS } from '../ClothingGenerator/tops.js';
import { buildBottom, BOTTOM_SPECS } from '../ClothingGenerator/bottoms.js';
import { buildAccessory, ACCESSORY_SPECS } from '../ClothingGenerator/accessories.js';
import { buildShoe, shoeLegOffset, SHOE_SPECS } from '../SneakerGenerator/index.js';
import { SIZE_MUL } from '../ClothingGenerator/kit.js';
import { FABRICS, getFabricMaterial, getPlainMaterial, getPrintMaterial, makeCanvasTexture } from '../FabricMaterials/index.js';

export const LAYER_SLOTS = ['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];
const TOP_SLOTS = ['inner', 'mid', 'outer'];

const isObj = (v) => v && typeof v === 'object';

/** Normalise an outfit description. Items are `{type, color, fabric, size, partColors, partMaterials, upload}`. */
export function resolveOutfit(outfit = {}) {
  const out = {};
  for (const slot of LAYER_SLOTS) {
    const it = outfit[slot];
    if (!isObj(it) || !it.type) {
      out[slot] = null;
      continue;
    }
    const specs = slot === 'bottom' ? BOTTOM_SPECS : slot === 'shoes' ? SHOE_SPECS : TOP_SLOTS.includes(slot) ? TOP_SPECS : ACCESSORY_SPECS;
    const spec = specs[it.type];
    if (!spec) {
      out[slot] = null;
      continue;
    }
    out[slot] = {
      ...it,
      color: it.color || '#808080',
      fabric: it.fabric && (FABRICS[it.fabric] || slot === 'shoes') ? it.fabric : spec.upperFabric || spec.fabric || 'cotton',
      size: SIZE_MUL[it.size] ? it.size : 'M',
    };
  }
  // the top-most visible garment decides whether the hood is built (hair is trimmed under it)
  let top = null;
  for (const slot of ['outer', 'mid', 'inner']) {
    if (out[slot]) {
      top = out[slot];
      break;
    }
  }
  out.hooded = !!(top && TOP_SPECS[top.type] && TOP_SPECS[top.type].neck === 'hood');
  return out;
}

/**
 * Dominant-axis planar UVs.  Lofted shoe parts pinch their UV ring at the toe/heel caps, which makes fine fabric normal maps
 * alias into noise there; projecting from the dominant normal axis keeps the texel density constant on the whole part.
 */
function boxProjectUV(geometry, tile) {
  const pos = geometry.getAttribute('position');
  const nrm = geometry.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ax >= ay && ax >= az) {
      uv[i * 2] = z / tile;
      uv[i * 2 + 1] = y / tile;
    } else if (ay >= az) {
      uv[i * 2] = x / tile;
      uv[i * 2 + 1] = z / tile;
    } else {
      uv[i * 2] = x / tile;
      uv[i * 2 + 1] = y / tile;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
const PROJECTED_SHOE_PARTS = new Set(['upper', 'toe', 'heel', 'swoosh']);

/**
 * Custom text on the outer side of a shoe.  The patch is laid onto the real upper by ray-casting a grid from outside,
 * so it follows the curvature of any shoe model instead of floating as a flat plane.
 */
const textMatCache = new Map();
function textMaterial(text, color) {
  const ck = `${text}|${color}`;
  if (textMatCache.has(ck)) return textMatCache.get(ck);
  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 96;
    ctx.font = `800 ${size}px Manrope, Inter, Arial, sans-serif`;
    while (ctx.measureText(text).width > 470 && size > 24) {
      size -= 4;
      ctx.font = `800 ${size}px Manrope, Inter, Arial, sans-serif`;
    }
    ctx.fillText(text.toUpperCase(), 256, 68);
    map = makeCanvasTexture(c);
  }
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.04, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  m.userData.sharedMaterial = true;
  textMatCache.set(ck, m);
  return m;
}
const _ray = new THREE.Raycaster();
function buildSideTextDecal(parts, text, color) {
  const bodies = parts.filter((p) => p.part === 'upper' || p.part === 'toe').map((p) => new THREE.Mesh(p.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  if (!bodies.length) return null;
  const box = new THREE.Box3();
  bodies.forEach((m) => {
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox);
  });
  const cx = (box.min.x + box.max.x) / 2;
  const dir = cx < 0 ? -1 : 1; // outer side of this shoe
  const len = box.max.z - box.min.z;
  const h = box.max.y - box.min.y;
  const z0 = box.min.z + len * 0.3;
  const z1 = box.min.z + len * 0.72;
  const yMid = box.min.y + Math.min(h * 0.38, 0.062);
  const yh = (z1 - z0) / 4;
  const NU = 18;
  const NV = 6;
  const pos = [];
  const uvs = [];
  const idx = [];
  let hits = 0;
  for (let j = 0; j <= NV; j++) {
    for (let i = 0; i <= NU; i++) {
      const z = z0 + ((z1 - z0) * i) / NU;
      const y = yMid + yh * (0.5 - j / NV);
      _ray.set(new THREE.Vector3(cx + dir * 0.4, y, z), new THREE.Vector3(-dir, 0, 0));
      const hit = _ray.intersectObjects(bodies, false)[0];
      if (hit) {
        hits++;
        const n = hit.face.normal.clone();
        pos.push(hit.point.x + dir * 0.0009 + n.x * 0.0004, hit.point.y, hit.point.z);
      } else pos.push(cx + dir * 0.06, y, z);
      uvs.push(dir > 0 ? i / NU : 1 - i / NU, 1 - j / NV);
    }
  }
  bodies.forEach((m) => m.material.dispose());
  if (hits < (NU + 1) * (NV + 1) * 0.6) return null;
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      const b = a + 1;
      const c = a + NU + 1;
      const d = c + 1;
      if (dir > 0) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, textMaterial(text, color));
  mesh.name = 'shoes:text';
  mesh.renderOrder = 3;
  mesh.userData = { slot: 'shoes', slotRole: 'text' };
  return mesh;
}

// ------------------------------------------------------------------ cache (LRU) of built garment geometry
const CACHE_MAX = 28;
const cache = new Map();
function cacheGet(key) {
  const v = cache.get(key);
  if (!v) return null;
  cache.delete(key);
  cache.set(key, v);
  return v;
}
function cacheSet(key, v) {
  cache.set(key, v);
  while (cache.size > CACHE_MAX) {
    const k = cache.keys().next().value;
    const old = cache.get(k);
    old.parts.forEach((p) => p.geometry.dispose());
    cache.delete(k);
  }
}
export function clearFittingCache() {
  cache.forEach((v) => v.parts.forEach((p) => p.geometry.dispose()));
  cache.clear();
}
const modelKey = (model) => `${model.cfg.gender}|${model.cfg.height}|${model.cfg.build}|${model.q ?? 1}|${model.calibrated ? 'cal' : 'proc'}`;

function cached(key, make) {
  let e = cacheGet(key);
  if (!e) {
    e = make();
    cacheSet(key, e);
  }
  return e;
}

// ------------------------------------------------------------------ user customisation (length / fit / sleeves / print)
const EASE_FIT = { slim: 0.55, regular: 1, relaxed: 1.35, oversize: 1.8 };
const HAS_FRONT_OPENING = (spec) => (spec.features || []).some((f) => f === 'zipper' || f === 'buttons') || spec.neck === 'lapel';
/** Stable key of the shape-changing customisations (part of the geometry cache key). */
export const customKey = (it) => [it.length || '', it.fit || '', it.sleeve || '', it.printText ? 'p' : ''].join(',');

/** Top spec with the item's length, fit, sleeve and print options applied. */
export function customTopSpec(spec, it) {
  if (!it || (!it.length && !it.fit && !it.sleeve && !it.printText)) return spec;
  const o = { ...spec, features: [...(spec.features || [])] };
  if (it.length === 'cropped') o.hem = spec.hem + 0.055;
  else if (it.length === 'long') o.hem = spec.hem - 0.05;
  const k = EASE_FIT[it.fit] || 1;
  if (k !== 1) {
    o.ease = spec.ease.map((e) => Math.max(0.003, e * k + (k > 1 ? 0.004 * (k - 1) : 0)));
    if (spec.sleeve) o.sleeve = { ...spec.sleeve, ease: spec.sleeve.ease.map((e) => Math.max(0.003, e * k)) };
  }
  if (it.sleeve && spec.sleeve) {
    const sl = { ...(o.sleeve || spec.sleeve) };
    if (it.sleeve === 'short') {
      sl.end = 0.34;
      delete sl.cuff;
    } else if (it.sleeve === 'long') {
      sl.end = 1;
      if (!sl.cuff) sl.cuff = { len: 0.06, ease: 0.004 };
    }
    o.sleeve = sl;
  }
  if (it.printText && String(it.printText).trim() && !HAS_FRONT_OPENING(spec) && !o.features.includes('print') && !o.features.includes('kangaroo')) o.features.push('print');
  return o;
}

/** Bottom spec with the item's length and fit applied. */
export function customBottomSpec(spec, it) {
  if (!it || (!it.length && !it.fit)) return spec;
  const o = { ...spec };
  if (spec.hemYFrac) {
    if (it.length === 'cropped') o.hemYFrac = spec.hemYFrac + 0.04;
    else if (it.length === 'long') o.hemYFrac = spec.hemYFrac - 0.05;
  } else if (it.length === 'cropped') o.hemY = spec.hemY + 0.09;
  else if (it.length === 'long') o.hemY = Math.max(0.035, spec.hemY - 0.03);
  const k = EASE_FIT[it.fit] || 1;
  if (k !== 1) o.ease = spec.ease.map((e) => Math.max(0.004, e * k));
  return o;
}

// ------------------------------------------------------------------ layer profile helpers
function stackUnder(layers) {
  const active = layers.filter(Boolean);
  if (!active.length) return {};
  return {
    torso: (y) => {
      let mx = null;
      for (const l of active) {
        const v = l.torsoOff ? l.torsoOff(y) : null;
        if (!v) continue;
        mx = mx ? [Math.max(mx[0], v[0]), Math.max(mx[1], v[1])] : [v[0], v[1]];
      }
      return mx;
    },
    arm: (sn) => {
      let m = -1;
      for (const l of active) if (l.armOff) m = Math.max(m, l.armOff(sn));
      return m;
    },
    leg: (y) => {
      let m = -1;
      for (const l of active) if (l.legOff) m = Math.max(m, l.legOff(y));
      return m;
    },
  };
}

// ------------------------------------------------------------------ colours
const C = (hex) => new THREE.Color(hex);
const mix = (a, b, t) => C(a).lerp(C(b), t);
const lum = (hex) => C(hex).getHSL({}).l;
const contrast = (hex) => (lum(hex) > 0.5 ? mix(hex, '#101114', 0.78) : mix(hex, '#ffffff', 0.78));

const metalProps = { metalness: 1, roughness: 0.28, envMapIntensity: 1.2 };

function garmentMaterial(role, item, spec, uploadMat) {
  const fabric = item.fabric;
  const color = item.color;
  const hex = (c) => '#' + c.getHexString();
  switch (role) {
    case 'main':
      return uploadMat || getFabricMaterial(fabric, color, { side: 'double' });
    case 'rib':
      return getFabricMaterial(fabric === 'leather' || fabric === 'nylon' || fabric === 'denim' ? 'wool' : fabric, hex(mix(color, '#000000', 0.04)), {});
    case 'trim':
      return getPlainMaterial(hex(mix(color, lum(color) > 0.5 ? '#ffffff' : '#d8d8d8', 0.6)), { roughness: 0.7 });
    case 'hardware':
      return getPlainMaterial('#c8cbd2', metalProps);
    case 'stitch':
      return getPlainMaterial(spec.stitchColor || hex(mix(color, '#ffffff', 0.25)), { roughness: 0.75 });
    case 'stitchTone':
      return getPlainMaterial(hex(mix(color, lum(color) > 0.5 ? '#000000' : '#ffffff', 0.16)), { roughness: 0.85 });
    case 'decal':
      return getPrintMaterial(color, item.printText, item.printColor);
    case 'button':
      return getPlainMaterial(hex(mix(color, '#f4f1ea', 0.75)), { roughness: 0.3, clearcoat: 0.4 });
    case 'slit':
      return getPlainMaterial(hex(mix(color, '#000000', 0.72)), { roughness: 1 });
    case 'fur':
      return getFabricMaterial('wool', '#eee8dc', {});
    case 'brim':
      return getFabricMaterial(fabric, hex(mix(color, '#000000', 0.08)), { side: 'double' });
    case 'strap':
      return getFabricMaterial('nylon', color, { side: 'double' });
    case 'frame':
      return getPlainMaterial(item.frameColor || '#15161a', { roughness: 0.28, metalness: 0.2 });
    case 'lens':
      return getPlainMaterial(item.lensColor || '#12151c', { roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.86, clearcoat: 1 });
    case 'dial':
      return getPlainMaterial('#0d0e12', { roughness: 0.12, metalness: 0.5, clearcoat: 1 });
    default:
      return getFabricMaterial(fabric, color, {});
  }
}

export const SHOE_DEFAULTS = (color) => ({
  upper: color,
  toe: color,
  heel: '#' + mix(color, '#000000', 0.18).getHexString(),
  swoosh: '#' + contrast(color).getHexString(),
  tongue: color,
  laces: '#f2f2f2',
  eyelets: '#c8cbd2',
  midsole: '#efefea',
  outsole: '#2b2c31',
});

export function shoeMaterial(part, item, spec) {
  if (part === 'fur') return getFabricMaterial('wool', '#eee6d6', {});
  if (part === 'sock') return getFabricMaterial('cotton', item.sockColor || (spec.family === 'Classic' ? '#1f2128' : '#e9e9e6'), { flat: false });
  const defs = SHOE_DEFAULTS(item.color);
  // leather-soled classic shoes and boots have dark welts/soles, not a white sneaker midsole
  if (spec.family === 'Classic') Object.assign(defs, { midsole: '#2a1f18', outsole: '#1e1814', heel: defs.upper, swoosh: defs.upper, laces: '#' + mix(item.color, '#000000', 0.45).getHexString() });
  else if (spec.family === 'Boots') Object.assign(defs, { midsole: '#34302c', outsole: '#24221f', laces: '#' + mix(item.color, '#000000', 0.35).getHexString() });
  const flat = !!(item.partTextureOff && item.partTextureOff[part]);
  const color = (item.partColors && item.partColors[part]) || defs[part];
  let mat = item.partMaterials && item.partMaterials[part];
  if (!mat) {
    const upperMat = (item.partMaterials && item.partMaterials.upper) || (item.fabric && item.fabric !== 'cotton' ? item.fabric : spec.upperFabric || 'leather');
    if (part === 'upper' || part === 'tongue' || part === 'toe' || part === 'heel') mat = upperMat;
    else if (part === 'swoosh') mat = spec.family === 'Classic' ? upperMat : 'leather';
    else if (part === 'laces') mat = 'cotton';
    if (mat === 'leather' && spec.family === 'Classic') mat = 'calf';
    if (part === 'eyelets') return getPlainMaterial('#c8cbd2', metalProps);
  }
  if (!mat) return getPlainMaterial(color, { roughness: part === 'outsole' ? 0.78 : 0.5 });
  if (part === 'tongue' || part === 'laces') return getFabricMaterial(mat, color, { flat: true });
  if (mat === 'mesh') return getFabricMaterial('mesh', color, { side: 'double', flat });
  return getFabricMaterial(mat, color, { flat });
}

// ------------------------------------------------------------------ upload textures
const uploadMats = new Map();
/** Material that shows the user's cut-out photo, projected onto the front of the garment. */
function uploadMaterial(id, uploads, fallback) {
  const tex = uploads && uploads[id];
  if (!tex) return fallback;
  const ck = `${id}:${tex.uuid || ''}`;
  if (uploadMats.has(ck)) return uploadMats.get(ck);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: false });
  m.userData.sharedMaterial = true;
  uploadMats.set(ck, m);
  return m;
}
export function releaseUploadMaterials() {
  uploadMats.forEach((m) => m.dispose());
  uploadMats.clear();
}

/** Planar front projection of the photo onto a garment part (x/y of the part's own bounding box). */
function projectFront(geometry, bbox, textureAspect) {
  const pos = geometry.getAttribute('position');
  const nrm = geometry.getAttribute('normal');
  const w = bbox.max.x - bbox.min.x;
  const h = bbox.max.y - bbox.min.y;
  const uv = new Float32Array(pos.count * 2);
  const fit = Math.min(w / h, textureAspect) / textureAspect; // keep the photo's aspect inside the bbox
  const sx = textureAspect >= w / h ? 1 : fit;
  for (let i = 0; i < pos.count; i++) {
    const front = nrm.getZ(i) >= 0 ? 1 : -1;
    const u = (pos.getX(i) - bbox.min.x) / w;
    uv[i * 2] = 0.5 + (front * (u - 0.5)) / sx;
    uv[i * 2 + 1] = (pos.getY(i) - bbox.min.y) / h;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ------------------------------------------------------------------ main entry
function addParts(group, parts, matFor, nameBase, extra = {}) {
  for (const p of parts) {
    const geo = p.geometry.clone();
    const mat = matFor(p);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${nameBase}:${p.name}`;
    mesh.userData = { slotRole: p.role, ...extra };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (geo.userData && geo.userData.decal) mesh.renderOrder = 2;
    group.add(mesh);
  }
}

/**
 * Build all clothing meshes of an outfit around a body model.
 * @returns THREE.Group with `userData.layers` = per-slot info (spec label, part count).
 */
export function buildOutfitGroup(model, resolved, { uploads = {} } = {}) {
  const group = new THREE.Group();
  group.name = 'outfit';
  const q = model.q ?? 1;
  const mk = modelKey(model);
  const info = {};

  // ---- shoes
  const shoeItem = resolved.shoes || { type: 'base-slipper', color: '#d9d9d9', fabric: 'cotton', size: 'M', _base: true };
  const shoeSpec = SHOE_SPECS[shoeItem.type];
  const shoeLayer = { legOff: shoeLegOffset(model, shoeSpec) };
  {
    const sk = `${mk}|shoe|${shoeItem.type}`;
    const e = cached(sk, () => {
      const L = buildShoe(model, shoeSpec, -1, { quality: q });
      const R = buildShoe(model, shoeSpec, 1, { quality: q });
      [...L, ...R].forEach((p) => {
        if (PROJECTED_SHOE_PARTS.has(p.part)) boxProjectUV(p.geometry, 0.05);
      });
      return { parts: [...L, ...R], sides: [L, R] };
    });
    addParts(group, e.parts, (p) => shoeMaterial(p.part, shoeItem, shoeSpec), 'shoes', { slot: 'shoes' });
    if (shoeItem.text && String(shoeItem.text).trim()) {
      e.sides.forEach((parts) => {
        const g = buildSideTextDecal(parts, String(shoeItem.text).trim().slice(0, 14), shoeItem.textColor || '#ffffff');
        if (g) group.add(g);
      });
    }
    info.shoes = { label: shoeSpec.label, parts: e.parts.length, base: !!shoeItem._base };
  }

  // ---- bottoms
  const botItem = resolved.bottom || { type: 'base-boxers', color: '#3a3d46', fabric: 'cotton', size: 'M', _base: true };
  const botSpec = customBottomSpec(BOTTOM_SPECS[botItem.type], botItem);
  const botUnder = stackUnder([shoeLayer]);
  const bk = `${mk}|bottom|${botItem.type}|${botItem.size}|${shoeItem.type}|${customKey(botItem)}`;
  const be = cached(bk, () =>
    buildBottom(model, botSpec, { size: botItem.size, under: botUnder, tile: FABRICS[botItem.fabric].tile, quality: q })
  );
  addParts(group, be.parts, (p) => garmentMaterial(p.role, botItem, botSpec, null), 'bottom', { slot: 'bottom' });
  info.bottom = { label: botSpec.label, parts: be.parts.length, base: !!botItem._base };
  const botLayer = { torsoOff: be.torsoOff, legOff: null };

  // ---- tops: base tank only when nothing else covers the torso
  const topSlots = TOP_SLOTS.filter((s) => resolved[s]);
  const tops = topSlots.length ? topSlots : ['base'];
  let lower = [botLayer];
  let chain = `${botItem.type}${botItem.size}${customKey(botItem)}`;
  let armLayers = [];
  tops.forEach((slot, idx) => {
    const item = slot === 'base' ? { type: 'base-tank', color: '#5b5f6b', fabric: 'cotton', size: 'M', _base: true } : resolved[slot];
    const spec = customTopSpec(TOP_SPECS[item.type], item);
    const hideNeck = idx < tops.length - 1;
    // the torso profile comes from tops and bottoms, the arm profile only from tops
    const underFull = {
      torso: stackUnder(lower).torso,
      arm: stackUnder(armLayers).arm,
    };
    const key = `${mk}|top|${item.type}|${item.size}|${hideNeck ? 1 : 0}|${chain}|${customKey(item)}`;
    const e = cached(key, () =>
      buildTop(model, spec, { size: item.size, under: underFull, tile: FABRICS[item.fabric].tile, quality: q, hideNeck })
    );
    const upMat = item.upload ? uploadMaterial(item.upload, uploads, null) : null;
    addParts(group, e.parts, (p) => garmentMaterial(p.role, item, spec, p.role === 'main' && p.name === 'torso' ? upMat : null), slot, { slot });
    if (upMat) {
      group.children.forEach((m) => {
        if (m.userData.slot === slot && m.userData.slotRole === 'main' && m.material === upMat) {
          m.geometry.computeBoundingBox();
          const tex = uploads[item.upload];
          const asp = tex && tex.image && tex.image.width ? tex.image.width / tex.image.height : 1;
          projectFront(m.geometry, m.geometry.boundingBox, asp);
        }
      });
    }
    info[slot === 'base' ? 'inner' : slot] = { label: spec.label, parts: e.parts.length, base: !!item._base };
    lower = [...lower, { torsoOff: e.torsoOff }];
    armLayers = [...armLayers, { armOff: e.armOff }];
    chain += `>${item.type}${item.size}${customKey(item)}`;
  });

  // ---- accessories
  const armOffTop = armLayers.length ? stackUnder(armLayers).arm : null;
  for (const slot of ['headwear', 'eyewear', 'wrist', 'bag']) {
    const item = resolved[slot];
    if (!item) continue;
    const spec = ACCESSORY_SPECS[item.type];
    if (!spec) continue;
    const key = `${mk}|acc|${item.type}|${slot === 'wrist' ? chain : ''}`;
    const parts = cached(key, () => ({ parts: buildAccessory(model, item.type, { quality: q, armOff: armOffTop }) })).parts;
    addParts(group, parts, (p) => garmentMaterial(p.role, item, spec, null), slot, { slot });
    info[slot] = { label: spec.label, parts: parts.length };
  }

  group.userData.layers = info;
  return group;
}
