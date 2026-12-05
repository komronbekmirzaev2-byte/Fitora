// Realistic avatar body (MakeHuman-based GLB, CC0) — loading, build/face morphs, skin shading, eyes, lashes,
// and the two fitting passes that make clothing and hair sit on the real surface:
//   • shrinkBodyUnderOutfit: skin that would show through a garment is pulled just inside the garment's inner face
//   • conformOutside: hair (or any shell) is pushed just outside the skin wherever it would cut into the head
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { calibrationTransform } from './bodyModel.js';
import { lerp, smoothstep } from '../../utils/math.js';

const hasDOM = typeof document !== 'undefined';
// MakeHuman's eyelash helper needs its original alpha texture to look right; without it the cards read as dark blocks,
// so the lash line is painted in the skin masks instead.
const SHOW_LASH_GEOMETRY = false;
const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
const URLS = {
  male: `${BASE}models/human-male.glb`,
  female: `${BASE}models/human-female.glb`,
  masks: `${BASE}models/skin-masks.png`,
};

// ------------------------------------------------------------------ loading
let assets = null;
let loading = null;

function extractPrimitive(gltf, name) {
  let found = null;
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.name === name) found = o;
  });
  if (!found) return null;
  const g = found.geometry;
  const dict = found.morphTargetDictionary || {};
  const morphNames = [];
  Object.entries(dict).forEach(([k, i]) => (morphNames[i] = k));
  return { geometry: g, morphNames };
}

/** Loads both bodies and the skin masks once. Resolves to null when 3D assets are unavailable (procedural fallback). */
export function loadHumanAssets() {
  if (assets) return Promise.resolve(assets);
  if (!hasDOM) return Promise.resolve(null);
  if (loading) return loading;
  loading = (async () => {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
    const [m, f, masks] = await Promise.all([
      load(URLS.male),
      load(URLS.female),
      new Promise((res) => new THREE.TextureLoader().load(URLS.masks, res, undefined, () => res(null))),
    ]);
    if (masks) {
      masks.flipY = false;
      masks.colorSpace = THREE.NoColorSpace;
      masks.anisotropy = 4;
    }
    const pack = (gltf) => {
      const body = extractPrimitive(gltf, 'body');
      const lashes = extractPrimitive(gltf, 'lashes');
      return { body, lashes, extras: gltf.scene.userData || {} };
    };
    assets = { male: pack(m), female: pack(f), masks };
    return assets;
  })().catch((e) => {
    console.warn('[fitora] realistic avatar unavailable, using the parametric body', e);
    loading = null;
    return null;
  });
  return loading;
}
export const getHumanAssets = () => assets;

// ------------------------------------------------------------------ geometry
const geoCache = new Map();
const BUILD_MORPH = { slim: 'slim', athletic: 'athletic', muscular: 'muscular', broad: 'broad' };

/** Smooth normals accumulated per original (welded) vertex so UV seams never show. */
export function weldedNormals(geometry) {
  const pos = geometry.getAttribute('position');
  const weld = geometry.getAttribute('_weld');
  const idx = geometry.getIndex().array;
  const n = pos.count;
  const maxW = weld ? weld.array.reduce((a, b) => Math.max(a, b), 0) + 1 : n;
  const acc = new Float32Array(maxW * 3);
  const W = (i) => (weld ? weld.array[i] : i);
  const p = pos.array;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      const w = W(k) * 3;
      acc[w] += nx;
      acc[w + 1] += ny;
      acc[w + 2] += nz;
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = W(i) * 3;
    const l = Math.hypot(acc[w], acc[w + 1], acc[w + 2]) || 1;
    out[i * 3] = acc[w] / l;
    out[i * 3 + 1] = acc[w + 1] / l;
    out[i * 3 + 2] = acc[w + 2] / l;
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

function morphedPositions(prim, build, face, model) {
  const g = prim.geometry;
  const base = g.getAttribute('position').array;
  const out = new Float32Array(base);
  const names = prim.morphNames;
  const morphs = g.morphAttributes.position || [];
  const addMorph = (name, w) => {
    const k = names.indexOf(name);
    if (k < 0 || !morphs[k] || !w) return;
    const d = morphs[k].array;
    for (let i = 0; i < out.length; i++) out[i] += d[i] * w;
  };
  if (BUILD_MORPH[build]) addMorph(BUILD_MORPH[build], 1);
  if (face > 0) addMorph(`face${face}`, 1);
  const tr = calibrationTransform(model.H, model.s, model.ws);
  for (let i = 0; i < out.length; i += 3) {
    out[i] = tr.X(out[i]);
    out[i + 1] = tr.Y(out[i + 1]);
    out[i + 2] = tr.Z(out[i + 2]);
  }
  return out;
}

/** Body geometry for an avatar configuration (cached; callers get a clone they may modify). */
export function realBodyGeometry(model) {
  const a = assets && assets[model.cfg.gender];
  if (!a || !a.body) return null;
  const key = `${model.cfg.gender}|${model.cfg.build}|${model.cfg.face}|${model.cfg.height}`;
  let g = geoCache.get(key);
  if (!g) {
    const src = a.body.geometry;
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(morphedPositions(a.body, model.cfg.build, model.cfg.face, model), 3));
    g.setAttribute('uv', src.getAttribute('uv'));
    if (src.getAttribute('color')) g.setAttribute('color', src.getAttribute('color'));
    if (src.getAttribute('_weld')) g.setAttribute('_weld', src.getAttribute('_weld'));
    g.setIndex(src.getIndex());
    weldedNormals(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    geoCache.set(key, g);
    while (geoCache.size > 8) {
      const k = geoCache.keys().next().value;
      geoCache.get(k).dispose();
      geoCache.delete(k);
    }
  }
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', g.getAttribute('position').clone());
  c.setAttribute('normal', g.getAttribute('normal').clone());
  c.setAttribute('uv', g.getAttribute('uv'));
  if (g.getAttribute('color')) c.setAttribute('color', g.getAttribute('color'));
  if (g.getAttribute('_weld')) c.setAttribute('_weld', g.getAttribute('_weld'));
  c.setIndex(g.getIndex());
  c.boundingBox = g.boundingBox.clone();
  c.boundingSphere = g.boundingSphere.clone();
  c.userData.shared = ['uv', 'color', '_weld', 'index'];
  return c;
}

function lashGeometry(model) {
  const a = assets && assets[model.cfg.gender];
  if (!a || !a.lashes) return null;
  const src = a.lashes.geometry;
  const p = new Float32Array(src.getAttribute('position').array);
  const tr = calibrationTransform(model.H, model.s, model.ws);
  for (let i = 0; i < p.length; i += 3) {
    p[i] = tr.X(p[i]);
    p[i + 1] = tr.Y(p[i + 1]);
    p[i + 2] = tr.Z(p[i + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', src.getAttribute('normal'));
  g.setAttribute('uv', src.getAttribute('uv'));
  g.setIndex(src.getIndex());
  g.userData.shared = ['normal', 'uv', 'index'];
  return g;
}

// ------------------------------------------------------------------ materials
const matCache = new Map();
let poreNormal = null;
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function getPoreNormal() {
  if (poreNormal || !hasDOM) return poreNormal;
  // tileable micro-relief (pores and fine creases) as a normal map
  const n = 256;
  const h = new Float32Array(n * n);
  const cells = 48;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x / n) * cells, v = (y / n) * cells;
      const iu = Math.floor(u), iv = Math.floor(v);
      let d = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = (((iu + i) % cells) + cells) % cells, cy = (((iv + j) % cells) + cells) % cells;
        const px = iu + i + hash(cx, cy), py = iv + j + hash(cy + 13, cx + 7);
        d = Math.min(d, Math.hypot(u - px, v - py));
      }
      const pore = Math.exp(-Math.pow(d / 0.16, 2));
      const crease = 0.5 + 0.5 * Math.sin((x / n) * Math.PI * 2 * 9 + Math.sin((y / n) * Math.PI * 2 * 3) * 2);
      h[y * n + x] = -pore * 0.9 + crease * 0.15 + hash(x, y) * 0.12;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = at(x + 1, y) - at(x - 1, y);
    const dy = at(x, y + 1) - at(x, y - 1);
    const nx = -dx * 1.6, ny = dy * 1.6, l = Math.hypot(nx, ny, 1);
    const o = (y * n + x) * 4;
    img.data[o] = ((nx / l) * 0.5 + 0.5) * 255;
    img.data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
    img.data[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  poreNormal = new THREE.CanvasTexture(c);
  poreNormal.wrapS = poreNormal.wrapT = THREE.RepeatWrapping;
  poreNormal.repeat.set(36, 36);
  poreNormal.colorSpace = THREE.NoColorSpace;
  poreNormal.anisotropy = 4;
  return poreNormal;
}

/**
 * Physically based skin: base tone × baked AO (vertex colour), lips, brows and natural flush from the baked masks,
 * soft sheen for the subsurface look and a micro-relief normal map for pores.
 */
export function getRealSkinMaterial(skinHex, browHex) {
  const ck = `${skinHex}|${browHex}`;
  if (matCache.has(ck)) return matCache.get(ck);
  const skin = new THREE.Color(skinHex);
  const hsl = skin.getHSL({});
  const lip = new THREE.Color().setHSL(0.01, Math.min(0.42, hsl.s + 0.08), Math.max(0.18, hsl.l * 0.8)).lerp(skin, 0.35);
  const flush = new THREE.Color().setHSL(0.01, 0.6, Math.max(0.3, hsl.l * 0.9));
  const brow = new THREE.Color(browHex).multiplyScalar(0.85);
  const m = new THREE.MeshPhysicalMaterial({
    color: skin,
    roughness: 0.5,
    metalness: 0,
    vertexColors: true,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: skin.clone().lerp(new THREE.Color('#ff8a6a'), 0.55),
    specularIntensity: 0.55,
    clearcoat: 0.06,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.65,
  });
  const pores = getPoreNormal();
  if (pores) {
    m.normalMap = pores;
    m.normalScale = new THREE.Vector2(0.18, 0.18);
  }
  const masks = assets && assets.masks;
  if (masks) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.maskMap = { value: masks };
      shader.uniforms.lipColor = { value: lip };
      shader.uniforms.flushColor = { value: flush };
      shader.uniforms.browColor = { value: brow };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSkinUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSkinUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSkinUv;\nuniform sampler2D maskMap;\nuniform vec3 lipColor;\nuniform vec3 flushColor;\nuniform vec3 browColor;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 mk = texture2D(maskMap, vSkinUv).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (flushColor / max(diffuseColor.rgb, vec3(0.05))) * 0.5 + diffuseColor.rgb * 0.5, mk.b * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, lipColor * vColor.rgb, smoothstep(0.05, 0.75, mk.g) * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, browColor * vColor.rgb, smoothstep(0.1, 0.9, mk.r) * 0.9);`
        );
    };
    m.customProgramCacheKey = () => 'fitora-skin';
  }
  m.userData.sharedMaterial = true;
  matCache.set(ck, m);
  return m;
}

let lashTex = null;
function getLashMaterial(hairHex) {
  const ck = `lash|${hairHex}`;
  if (matCache.has(ck)) return matCache.get(ck);
  if (!lashTex && hasDOM) {
    // strands along u, root at v = 0: alpha fades towards the tips
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    for (let i = 0; i < 90; i++) {
      const x = (i / 90) * 256 + hash(i, 3) * 3;
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2 + hash(i, 9);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + 3, 30, x + 6 * (hash(i, 5) - 0.3), 64);
      ctx.stroke();
    }
    lashTex = new THREE.CanvasTexture(c);
    lashTex.colorSpace = THREE.NoColorSpace;
  }
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hairHex).multiplyScalar(0.35),
    roughness: 0.6,
    side: THREE.DoubleSide,
    alphaMap: lashTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.95,
  });
  m.userData.sharedMaterial = true;
  matCache.set(ck, m);
  return m;
}

// ------------------------------------------------------------------ eyes
const IRIS = { brown: ['#5a3a22', '#2e1d10'], hazel: ['#7a6236', '#3f3320'], green: ['#4f7a52', '#23402a'], blue: ['#5d86b5', '#24405f'], grey: ['#8a949c', '#4b5258'], dark: ['#2a1a10', '#140c07'] };
export const EYE_COLORS = Object.keys(IRIS);
const eyeTexCache = new Map();
function eyeTexture(color) {
  if (!hasDOM) return null;
  if (eyeTexCache.has(color)) return eyeTexCache.get(color);
  const [c0, c1] = IRIS[color] || IRIS.brown;
  const n = 512;
  const c = document.createElement('canvas');
  c.width = n * 2;
  c.height = n;
  const ctx = c.getContext('2d');
  // equirectangular map: the iris sits at u = 0.25 (front of a sphere looking down −z in three's sphere UVs → rotated in place)
  ctx.fillStyle = '#e4dbd2';
  ctx.fillRect(0, 0, n * 2, n);
  // faint veins and darker sclera rim towards the back
  const cx = n * 0.5, cy = n * 0.5;
  const g0 = ctx.createRadialGradient(cx, cy, n * 0.1, cx, cy, n * 0.7);
  g0.addColorStop(0, 'rgba(255,255,255,0)');
  g0.addColorStop(1, 'rgba(190,150,140,0.55)');
  ctx.fillStyle = g0;
  ctx.fillRect(0, 0, n * 2, n);
  ctx.strokeStyle = 'rgba(190,60,60,0.25)';
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 1) * Math.PI * 2;
    ctx.lineWidth = 0.6 + hash(i, 2);
    ctx.beginPath();
    let x = cx + Math.cos(a) * n * 0.45, y = cy + Math.sin(a) * n * 0.28;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x -= Math.cos(a) * n * 0.04 + (hash(i, k) - 0.5) * 8;
      y -= Math.sin(a) * n * 0.025 + (hash(k, i) - 0.5) * 8;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // iris (the map is squeezed 2:1 horizontally on the sphere, so draw an ellipse)
  const rI = n * 0.165;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.5, 1);
  const gi = ctx.createRadialGradient(0, 0, rI * 0.3, 0, 0, rI);
  gi.addColorStop(0, c0);
  gi.addColorStop(0.75, c1);
  gi.addColorStop(1, '#0d0907');
  ctx.fillStyle = gi;
  ctx.beginPath();
  ctx.arc(0, 0, rI, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 140; i++) {
    const a = (i / 140) * Math.PI * 2;
    ctx.strokeStyle = `rgba(255,240,210,${0.05 + hash(i, 4) * 0.12})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rI * 0.38, Math.sin(a) * rI * 0.38);
    ctx.lineTo(Math.cos(a + 0.05) * rI * 0.92, Math.sin(a + 0.05) * rI * 0.92);
    ctx.stroke();
  }
  ctx.fillStyle = '#070505';
  ctx.beginPath();
  ctx.arc(0, 0, rI * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  eyeTexCache.set(color, t);
  return t;
}

function buildEyes(model, eyeColor) {
  const group = new THREE.Group();
  group.name = 'eyes';
  const eyes = model.eyes;
  if (!eyes) return group;
  const tr = calibrationTransform(model.H, model.s, model.ws);
  const mat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(eyeColor), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.5 });
  for (const side of ['L', 'R']) {
    const e = eyes[side];
    const r = e.r * model.ws * 0.97;
    const geo = new THREE.SphereGeometry(r, 40, 24);
    // three's sphere UVs put u = 0.25 on +z, which is where the iris is drawn
    const m = new THREE.Mesh(geo, mat);
    m.position.set(tr.X(e.c[0]), tr.Y(e.c[1]), tr.Z(e.c[2]) - r * 0.08);
    // eyes look straight ahead, slightly converged
    m.rotation.y = side === 'L' ? -0.04 : 0.04;
    m.name = `eye${side}`;
    group.add(m);
  }
  return group;
}

/** Skin mesh + eyes + lashes for the realistic avatar. Returns null if the assets are not loaded. */
export function buildRealBody(model, { skinHex, hairHex, eyeColor = 'brown' }) {
  const geo = realBodyGeometry(model);
  if (!geo) return null;
  const group = new THREE.Group();
  group.name = 'realBody';
  const body = new THREE.Mesh(geo, getRealSkinMaterial(skinHex, hairHex));
  body.name = 'skin';
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const lg = SHOW_LASH_GEOMETRY ? lashGeometry(model) : null;
  if (lg) {
    const lashes = new THREE.Mesh(lg, getLashMaterial(hairHex));
    lashes.name = 'lashes';
    lashes.renderOrder = 2;
    group.add(lashes);
  }
  group.add(buildEyes(model, eyeColor));
  return { group, body };
}

// ------------------------------------------------------------------ fitting passes
const _ray = new THREE.Ray();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

function mergedBVH(meshes) {
  const parts = [];
  for (const m of meshes) {
    const g = m.geometry;
    const pos = g.getAttribute('position');
    const idx = g.getIndex();
    parts.push({ p: pos.array, i: idx ? idx.array : null, n: pos.count, mw: m.matrix });
  }
  let vc = 0, ic = 0;
  parts.forEach((q) => {
    vc += q.n;
    ic += q.i ? q.i.length : q.n;
  });
  if (!vc) return null;
  const P = new Float32Array(vc * 3);
  const I = new Uint32Array(ic);
  let vo = 0, io = 0;
  parts.forEach((q) => {
    P.set(q.p, vo * 3);
    if (q.i) for (let k = 0; k < q.i.length; k++) I[io + k] = q.i[k] + vo;
    else for (let k = 0; k < q.n; k++) I[io + k] = k + vo;
    io += q.i ? q.i.length : q.n;
    vo += q.n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return { bvh: new MeshBVH(g), geometry: g };
}

/**
 * Pulls skin inside the garments: for each skin vertex a ray starts slightly *inside* the body and travels outward along
 * the normal; if the first fabric surface it meets is closer than (depth + gap) the skin there would show through, so the
 * vertex is moved just behind that fabric. Hands, head and feet outside garments are never touched (no fabric is hit).
 */
function fabricMeshes(outfitGroup) {
  const meshes = [];
  outfitGroup.updateMatrixWorld(true);
  outfitGroup.traverse((o) => {
    if (!o.isMesh || !o.geometry.getIndex()) return;
    const role = o.userData.slotRole;
    const slot = o.userData.slot;
    if (!slot || ['headwear', 'eyewear', 'wrist', 'bag'].includes(slot)) return;
    if (role && !['main', 'rib', 'brim', 'upper', 'toe', 'heel', 'tongue', 'midsole', 'fur', 'trim'].includes(role)) return;
    meshes.push(o);
  });
  return meshes;
}

/** BVH over the fabric of an outfit (for hair that has to lie on top of the clothes). Caller disposes `geometry`. */
export function outfitBVH(outfitGroup) {
  return mergedBVH(fabricMeshes(outfitGroup));
}

export function shrinkBodyUnderOutfit(body, outfitGroup, { gap = 0.0035, depth = 0.014 } = {}) {
  const built = mergedBVH(fabricMeshes(outfitGroup));
  if (!built) return 0;
  const { bvh } = built;
  const g = body.geometry;
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const weld = g.getAttribute('_weld');
  const col = g.getAttribute('color');
  const p = pos.array;
  const done = new Map();
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    const w = weld ? weld.array[i] : i;
    if (done.has(w)) {
      const d = done.get(w);
      if (d) {
        p[i * 3] = d[0];
        p[i * 3 + 1] = d[1];
        p[i * 3 + 2] = d[2];
      }
      continue;
    }
    _n.set(nrm.array[i * 3], nrm.array[i * 3 + 1], nrm.array[i * 3 + 2]);
    _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    // start inside the body by up to 45 % of its local thickness (baked per vertex), so thin limbs are never crossed
    const dep = col && col.itemSize === 4 ? Math.min(0.06, Math.max(0.006, (col.array[i * 4 + 3] / 255) * 0.2 * 0.45)) : depth;
    _ray.origin.copy(_v).addScaledVector(_n, -dep);
    _ray.direction.copy(_n);
    const hit = bvh.raycastFirst(_ray, THREE.DoubleSide);
    if (hit && hit.distance < dep + gap) {
      const t = Math.max(0, hit.distance - gap);
      const q = [_ray.origin.x + _n.x * t, _ray.origin.y + _n.y * t, _ray.origin.z + _n.z * t];
      p[i * 3] = q[0];
      p[i * 3 + 1] = q[1];
      p[i * 3 + 2] = q[2];
      done.set(w, q);
      moved++;
    } else done.set(w, null);
  }
  pos.needsUpdate = true;
  built.geometry.dispose();
  return moved;
}

/** Pushes the vertices of `mesh` out of `body` so they stay at least `gap` above the skin (used for hair). */
export function conformOutside(mesh, body, { gap = 0.002, maxPush = 0.04 } = {}) {
  const bg = body.geometry;
  if (!bg.boundsTree) bg.boundsTree = new MeshBVH(bg);
  const bvh = bg.boundsTree;
  const pos = mesh.geometry.getAttribute('position');
  const target = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  const idx = bg.getIndex().array;
  const bp = bg.getAttribute('position');
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    if (!bvh.closestPointToPoint(_v, target, 0, maxPush)) continue;
    const f = target.faceIndex * 3;
    a.fromBufferAttribute(bp, idx[f]);
    b.fromBufferAttribute(bp, idx[f + 1]);
    c.fromBufferAttribute(bp, idx[f + 2]);
    fn.subVectors(b, a).cross(c.sub(a)).normalize();
    const d = _n.subVectors(_v, target.point).dot(fn);
    if (d < gap) {
      _v.copy(target.point).addScaledVector(fn, gap);
      pos.setXYZ(i, _v.x, _v.y, _v.z);
      moved++;
    }
  }
  if (moved) {
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
  return moved;
}

/**
 * Feet inside closed shoes: narrow and lower the foot (below the ankle) a little so tapered lasts (dress shoes) never
 * show a toe through the leather. Only used while shoes are worn; the skin is invisible there anyway.
 */
export function tuckFeetIntoShoes(body, model, { width = 0.8, height = 0.85 } = {}) {
  if (!model.footSamples || !model.y || model.y.ankle == null) return;
  const pos = body.geometry.getAttribute('position');
  const yTop = model.y.ankle - 0.005;
  const S = { '-1': model.footSamples(-1, 32).samples, '1': model.footSamples(1, 32).samples };
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > yTop) continue;
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const sm = S[x < 0 ? '-1' : '1'];
    let best = sm[0];
    let bd = Infinity;
    for (const q of sm) {
      const d = Math.abs(q.c[2] - z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    const k = smoothstep(yTop, yTop - 0.03, y);
    const wx = lerp(1, width, k);
    const hy = lerp(1, height, k);
    pos.setXYZ(i, best.c[0] + (x - best.c[0]) * wx, model.ft + (y - model.ft) * hy, z);
  }
  pos.needsUpdate = true;
}
