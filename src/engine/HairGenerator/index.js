// Hair is a parametric shell grown from the real head surface (never intersecting it) with a smooth hairline,
// plus optional hanging curtain / ponytail / bun pieces.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildGrid, gridToGeometry, shellGeometry, tubeGeometry, tubeRows } from '../HumanGeometry/mesh.js';
import { headMod } from '../HumanGeometry/bodyGeometry.js';
import { getHairMaterial, getPlainMaterial } from '../FabricMaterials/index.js';
import { lerp, smoothstep, TAU, clamp } from '../../utils/math.js';

// front/side/back: hairline on the parametric head (u fractions); scalp: hairline elevations (radians above eye level,
// measured from the skull centre) for the realistic head, plus sideburn depth.
export const HAIR_STYLES = {
  buzz: { label: 'Buzz', thick: 0.0035, front: 0.77, side: 0.63, back: 0.4, scalp: { f: 0.56, s: 0.34, b: -0.42, burn: 0.3 } },
  short: { label: 'Short', thick: 0.011, front: 0.8, side: 0.6, back: 0.3, top: 0.008, scalp: { f: 0.5, s: 0.32, b: -0.46, burn: 0.35 } },
  quiff: { label: 'Quiff', thick: 0.011, front: 0.82, side: 0.63, back: 0.34, quiff: 0.03, scalp: { f: 0.5, s: 0.34, b: -0.44, burn: 0.32 } },
  curly: { label: 'Curly', thick: 0.026, front: 0.79, side: 0.5, back: 0.2, curl: 0.007, scalp: { f: 0.46, s: 0.28, b: -0.5, burn: 0.25 } },
  long: { label: 'Long', thick: 0.011, front: 0.8, side: 0.52, back: 0.3, curtain: { end: 0.725, alpha: 1.35, flare: 0.012 }, scalp: { f: 0.48, s: 0.2, b: -0.55, burn: 0.15, part: true } },
  bob: { label: 'Bob', thick: 0.011, front: 0.8, side: 0.5, back: 0.3, curtain: { end: -1, alpha: 1.75, flare: 0.022 }, scalp: { f: 0.48, s: 0.2, b: -0.55, burn: 0.15, part: true } },
  ponytail: { label: 'Ponytail', thick: 0.01, front: 0.8, side: 0.55, back: 0.42, tail: true, scalp: { f: 0.52, s: 0.3, b: -0.42, burn: 0.12, sleek: true } },
  bun: { label: 'Bun', thick: 0.01, front: 0.8, side: 0.55, back: 0.45, bun: true, scalp: { f: 0.52, s: 0.3, b: -0.42, burn: 0.12, sleek: true } },
};
export const HAIR_STYLE_KEYS = Object.keys(HAIR_STYLES);

const sp = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);

function makeHead(model) {
  const { head, y, hsc, headZ } = model;
  const y0 = y.chin + 0.012 * hsc;
  const y1 = y.crown - 0.012 * hsc;
  const mod = headMod(model);
  const e = 2 / 2.1;
  const point = (u, th) => {
    const m = mod(clamp(u, 0, 1), th);
    return [head.rx(u) * m * sp(Math.cos(th), e), lerp(y0, y1, u), headZ + head.cz(u) + head.rz(u) * m * sp(Math.sin(th), e)];
  };
  const normal = (u, th) => {
    const du = 0.01;
    const dt = 0.01;
    const a = point(Math.min(1, u + du), th);
    const b = point(Math.max(0, u - du), th);
    const c = point(u, th + dt);
    const d = point(u, th - dt);
    const tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const tv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    // outward: tv x tu points outward for θ increasing counter-clockwise seen from above with y up
    const n = [tv[1] * tu[2] - tv[2] * tu[1], tv[2] * tu[0] - tv[0] * tu[2], tv[0] * tu[1] - tv[1] * tu[0]];
    const l = Math.hypot(...n) || 1;
    return [-n[0] / l, -n[1] / l, -n[2] / l];
  };
  return { point, normal, y0, y1 };
}

export function buildHair(model, styleKey, colorHex, opts = {}) {
  const { flat = false, maxDrop = null, quality = 1, body = null } = opts;
  const style = HAIR_STYLES[styleKey] || HAIR_STYLES.short;
  const group = new THREE.Group();
  group.name = 'hair';
  const mat = body ? getStrandHairMaterial(colorHex, true) : getHairMaterial(colorHex);
  const head = makeHead(model);
  if (body) {
    // realistic head: the hair cap is grown from the real scalp surface
    const cap = buildScalpHair(model, body, style, getStrandHairMaterial(colorHex), { flat, quality });
    if (cap) group.add(cap);
  }
  const hsc = model.hsc;
  const thick = flat ? Math.min(style.thick, 0.006) : style.thick;
  const radial = Math.max(24, Math.round(72 * quality));
  const rowsN = 26;

  const hairline = (th) => {
    const s = Math.sin(th);
    if (s >= 0) return lerp(style.side, style.front, Math.pow(s, 1.4));
    return lerp(style.side, style.back, Math.pow(-s, 0.9));
  };

  const rows = [];
  for (let i = 0; i < (body ? 0 : rowsN); i++) {
    const v = i / (rowsN - 1);
    const row = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      const uh = hairline(th);
      const u = lerp(uh, 0.965, Math.pow(v, 0.9));
      let off = thick * (0.12 + 0.88 * smoothstep(0, 0.18, v)) + 0.0012;
      if (!flat) {
        if (style.top) off += style.top * smoothstep(0.8, 0.97, u) * (0.5 + 0.5 * Math.max(0, Math.sin(th)));
        if (style.quiff) off += style.quiff * Math.exp(-Math.pow((u - 0.9) / 0.075, 2)) * Math.pow(Math.max(0, Math.sin(th)), 2.2);
        if (style.curl) off += style.curl * Math.sin(9 * th + 3 * u) * Math.sin(16 * u + 2 * th) * smoothstep(0, 0.3, v);
      }
      const p = head.point(u, th);
      const n = head.normal(u, th);
      row.push([p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off]);
    }
    rows.push(row);
  }
  // close the crown
  if (!body) {
  const last = rows[rows.length - 1];
  const JU = radial;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let j = 0; j < JU; j++) {
    cx += last[j][0];
    cy += last[j][1];
    cz += last[j][2];
  }
  cx /= JU;
  cy /= JU;
  cz /= JU;
  let rr = 0;
  for (let j = 0; j < JU; j++) rr += Math.hypot(last[j][0] - cx, last[j][2] - cz);
  rr /= JU;
  const lift = 0.45 * rr + 0.004;
  for (let k = 1; k <= 5; k++) {
    const phi = (Math.PI / 2) * (k / 5);
    const sc = Math.max(Math.cos(phi), 1e-4);
    rows.push(last.map((p) => [cx + (p[0] - cx) * sc, p[1] + Math.sin(phi) * lift, cz + (p[2] - cz) * sc]));
  }
  const gridG = gridToGeometry(buildGrid(rows, { wrapU: true, uRepeat: 4, vScale: 1 / 0.2 }));
  const cap = new THREE.Mesh(gridG, mat);
  cap.name = 'hair-cap';
  group.add(cap);
  }

  // ---- hanging curtain (long / bob)
  if (style.curtain && body) {
    group.add(buildRealCurtain(model, style, mat, opts));
  } else if (style.curtain) {
    const c = style.curtain;
    const gap = opts.torsoGap ?? 0.02;
    const yTop = head.y0 + 0.45 * (head.y1 - head.y0);
    let yEnd = c.end < 0 ? model.y.chin + 0.005 : c.end * model.H;
    if (maxDrop != null) yEnd = Math.max(yEnd, yTop - maxDrop);
    const NR = 30;
    const NC = 33;
    const H = model.H;
    const crows = [];
    for (let i = 0; i < NR; i++) {
      const f = i / (NR - 1);
      const yy = lerp(yTop, yEnd, f);
      const uh = (yy - head.y0) / (head.y1 - head.y0);
      const uu = clamp(uh, 0.12, 0.98);
      const earW = opts.earHalfWidth || 0;
      const earBand = earW ? Math.exp(-Math.pow((yy - opts.earY) / 0.05, 2)) : 0;
      const rx = Math.max(model.head.rx(uu), lerp(model.head.rx(uu), earW + 0.006, earBand));
      const rz = model.head.rz(uu);
      const cz = model.headZ + model.head.cz(uu);
      const off = 0.007 + 0.006 * f;
      const wEnd = c.end < 0 ? rx + c.flare : Math.max(rx + 0.012, (0.074 + c.flare) * model.ws);
      const w = lerp(rx + 0.006, wEnd, smoothstep(0.05, 1, f));
      const row = [];
      for (let j = 0; j < NC; j++) {
        const t = lerp(-1, 1, j / (NC - 1));
        const x = w * t;
        const ex = Math.min(1, Math.abs(x) / (rx + off * 0.5));
        let z = cz - (rz + off) * Math.sqrt(Math.max(0, 1 - ex * ex));
        z += (c.end < 0 ? 0.06 : 0.03) * clamp((Math.abs(x) - rx) / Math.max(1e-4, w - rx), 0, 1);
        if (yy < 0.845 * H) {
          const tz = model.torsoAt(clamp(yy, 0.4 * H, 0.845 * H));
          const e2 = Math.min(1, Math.abs(x) / tz.rx);
          z = Math.min(z, tz.cz - tz.rz * Math.sqrt(1 - e2 * e2) - gap);
        }
        row.push([x, yy, z]);
      }
      crows.push(row);
    }
    const g = shellGeometry(crows, { thickness: 0.006, wrapU: false, openStart: false, openEnd: true, orient: 0, uvFn: (i, j) => [(j / (NC - 1)) * 4, (i / (NR - 1)) * 1.2] });
    const curtain = new THREE.Mesh(g, mat);
    curtain.name = 'hair-curtain';
    group.add(curtain);
  }

  if (style.tail && !flat) {
    const base = head.point(0.74, -Math.PI / 2);
    const n = head.normal(0.74, -Math.PI / 2);
    const b0 = new THREE.Vector3(base[0] + n[0] * 0.012, base[1], base[2] + n[2] * 0.012);
    const pts = [b0, b0.clone().add(new THREE.Vector3(0, 0.012, -0.045)), b0.clone().add(new THREE.Vector3(0, -0.03, -0.085)), b0.clone().add(new THREE.Vector3(0, -0.12, -0.095)), b0.clone().add(new THREE.Vector3(0, -0.23, -0.08))];
    const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const sm = [];
    for (let i = 0; i < 16; i++) {
      const f = i / 15;
      const p = cv.getPointAt(f);
      const r = (0.026 * Math.pow(1 - f, 0.6) + 0.012) * hsc;
      sm.push({ c: [p.x, p.y, p.z], a: r, b: r * 0.8 });
    }
    group.add(new THREE.Mesh(tubeGeometry(sm, { radial: 20, ref: [1, 0, 0], capSteps: 4 }), mat));
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.02 * hsc, 0.005, 10, 24), getPlainMaterial('#2b2b30', { roughness: 0.6 }));
    const tp = cv.getPointAt(0.1);
    tie.position.copy(tp);
    tie.rotation.x = Math.PI / 2.6;
    group.add(tie);
  }
  if (style.bun && !flat) {
    const base = head.point(0.93, -Math.PI / 2 + 0.2);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.046 * hsc, 28, 20), mat);
    bun.position.set(0, base[1] + 0.034 * hsc, base[2] - 0.03 * hsc);
    bun.scale.set(1, 0.85, 1);
    group.add(bun);
  }
  return group;
}

// ====================================================================================================
// Realistic hair cap: the skin of the scalp, offset along its normals with a style-dependent thickness that fades to
// nothing at a soft hairline (dithered alpha), with strand-aligned UVs for an anisotropic strand material.
// ====================================================================================================
function scalpFrame(model) {
  const e = model.eyes;
  const tr = { X: (x) => x * model.ws, Y: (y) => model.ft + y * model.sY, Z: (z) => z * model.ws };
  const ey = tr.Y((e.L.c[1] + e.R.c[1]) / 2);
  const ez = tr.Z((e.L.c[2] + e.R.c[2]) / 2);
  return new THREE.Vector3(0, ey + 0.012 * model.ws, ez - 0.085 * model.ws);
}

export function buildScalpHair(model, body, style, mat, { flat = false } = {}) {
  if (!model.eyes) return null;
  const sc = style.scalp || { f: 0.62, s: 0.32, b: -0.45, burn: 0.3 };
  const C = scalpFrame(model);
  const g = body.geometry;
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const idx = g.getIndex().array;
  const N = pos.count;
  const cov = new Float32Array(N);
  const az = new Float32Array(N);
  const el = new Float32Array(N);
  const inHead = new Uint8Array(N);
  const yMin = model.y.chin + 0.25 * model.headH;
  const v = new THREE.Vector3();
  const hairline = (a) => {
    const aa = Math.abs(a);
    // front → side → back, smoothly
    const t = aa / Math.PI;
    let h = t < 0.5 ? lerp(sc.f, sc.s, smoothstep(0.08, 0.5, t)) : lerp(sc.s, sc.b, smoothstep(0.5, 0.95, t));
    // temples recede a little, sideburns drop in front of the ears
    h += 0.06 * Math.exp(-Math.pow((aa - 0.75) / 0.18, 2));
    h -= sc.burn * Math.exp(-Math.pow((aa - 1.3) / 0.1, 2));
    return h;
  };
  for (let i = 0; i < N; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y < yMin) continue;
    const d = v.clone().sub(C);
    const r = d.length();
    if (r > 0.17 * model.ws) continue;
    inHead[i] = 1;
    d.normalize();
    const a = Math.atan2(d.x, d.z);
    const e = Math.asin(clamp(d.y, -1, 1));
    az[i] = a;
    el[i] = e;
    // ears stay uncovered: they stick out sideways around eye level, slightly behind the skull centre
    const aa = Math.abs(a);
    const ear = aa > 1.38 && aa < 2.1 && e < sc.s + 0.04 && e > -0.55 ? 1 : 0;
    const h = hairline(a);
    cov[i] = ear ? 0 : smoothstep(h - 0.012, h + 0.03, e);
  }
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (!inHead[a] || !inHead[b] || !inHead[c]) continue;
    if (cov[a] + cov[b] + cov[c] < 0.02) continue;
    tris.push(a, b, c);
  }
  if (!tris.length) return null;
  const used = new Map();
  const P = [];
  const Nn = [];
  const UV = [];
  const COL = [];
  const thickBase = flat ? Math.min(style.thick, 0.005) : style.thick;
  const remap = (i) => {
    if (used.has(i)) return used.get(i);
    const k = used.size;
    used.set(i, k);
    const c = cov[i];
    const a = az[i];
    const e = el[i];
    let off = thickBase * Math.pow(c, 0.6);
    if (!flat) {
      if (style.top) off += style.top * smoothstep(0.75, 1.3, e) * c;
      if (style.quiff) off += style.quiff * Math.exp(-Math.pow((e - 0.95) / 0.22, 2)) * Math.pow(Math.max(0, Math.cos(a)), 2.5) * c;
      if (style.curl) off += style.curl * (0.5 + 0.5 * Math.sin(a * 23 + e * 9) * Math.sin(e * 31 - a * 7)) * c;
      if (sc.sleek) off *= 0.7;
    }
    off += 0.0009;
    P.push(pos.getX(i) + nrm.getX(i) * off, pos.getY(i) + nrm.getY(i) * off, pos.getZ(i) + nrm.getZ(i) * off);
    Nn.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    // strands run from the crown down along meridians: lines of constant u
    const part = sc.part ? Math.sign(a) * 0.15 : 0;
    UV.push(((a + Math.PI) / (Math.PI * 2)) * 14 + part, (1.6 - e) * 2.2);
    COL.push(1, 1, 1, Math.min(1, Math.pow(c, 0.35) * 1.25));
    return k;
  };
  let I = tris.map(remap);
  // one level of midpoint subdivision + Laplacian smoothing: the scalp is coarse, hair must read as a smooth mass
  const sub = subdivideSmooth(P, UV, COL, I, 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sub.P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(sub.UV, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(sub.COL, 4));
  geo.setIndex(sub.I);
  geo.computeVertexNormals();
  void Nn;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'hair-cap';
  mesh.renderOrder = 1;
  return mesh;
}

function subdivideSmooth(P, UV, COL, I, smoothIters = 2) {
  P = P.slice();
  UV = UV.slice();
  COL = COL.slice();
  const mid = new Map();
  const midpoint = (a, b) => {
    const k = a < b ? a * 1e6 + b : b * 1e6 + a;
    if (mid.has(k)) return mid.get(k);
    const n = P.length / 3;
    for (let d = 0; d < 3; d++) P.push((P[a * 3 + d] + P[b * 3 + d]) / 2);
    for (let d = 0; d < 2; d++) UV.push((UV[a * 2 + d] + UV[b * 2 + d]) / 2);
    for (let d = 0; d < 4; d++) COL.push((COL[a * 4 + d] + COL[b * 4 + d]) / 2);
    mid.set(k, n);
    return n;
  };
  const out = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  // Laplacian smoothing (keeps boundary vertices fixed)
  const n = P.length / 3;
  const nb = Array.from({ length: n }, () => new Set());
  const edgeCount = new Map();
  for (let t = 0; t < out.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = out[t + k], b = out[t + ((k + 1) % 3)];
      nb[a].add(b);
      nb[b].add(a);
      const key = a < b ? a * 1e7 + b : b * 1e7 + a;
      edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
    }
  }
  const boundary = new Uint8Array(n);
  edgeCount.forEach((c, key) => {
    if (c === 1) {
      boundary[Math.floor(key / 1e7)] = 1;
      boundary[key % 1e7] = 1;
    }
  });
  for (let it = 0; it < smoothIters; it++) {
    const Q = P.slice();
    for (let i = 0; i < n; i++) {
      if (boundary[i] || !nb[i].size) continue;
      let x = 0, y = 0, z = 0;
      nb[i].forEach((j) => {
        x += P[j * 3];
        y += P[j * 3 + 1];
        z += P[j * 3 + 2];
      });
      const m = nb[i].size;
      Q[i * 3] = P[i * 3] * 0.5 + (x / m) * 0.5;
      Q[i * 3 + 1] = P[i * 3 + 1] * 0.5 + (y / m) * 0.5;
      Q[i * 3 + 2] = P[i * 3 + 2] * 0.5 + (z / m) * 0.5;
    }
    P = Q;
  }
  return { P, UV, COL, I: out };
}

/**
 * Long hair for the realistic head: a draped sheet parametrised by azimuth around the skull (it wraps the back and sides
 * like real hair), starting above the ears, clearing the ears, falling outside the neck and behind the shoulders.
 */
const _cRay = new THREE.Ray();
/** z of the first surface (skin or clothes) met by a ray from behind the figure at (x, y); null if none. */
function backSurfaceZ(x, y, bvhs) {
  _cRay.origin.set(x, y, -0.8);
  _cRay.direction.set(0, 0, 1);
  let best = Infinity;
  for (const b of bvhs) {
    const h = b.raycastFirst(_cRay, THREE.DoubleSide);
    if (h && h.distance < best) best = h.distance;
  }
  return best < Infinity ? -0.8 + best : null;
}

function buildRealCurtain(model, style, mat, opts) {
  const c = style.curtain;
  const H = model.H;
  const C = scalpFrame(model);
  const yTop = C.y + 0.035 * model.ws;
  let yEnd = c.end < 0 ? model.y.chin - 0.005 : c.end * H;
  if (opts.maxDrop != null) yEnd = Math.max(yEnd, yTop - opts.maxDrop);
  const earW = opts.earHalfWidth || 0.08 * model.ws;
  const headU = (y) => clamp((y - model.y.chin) / model.headH, 0, 1);
  const bvhs = [];
  if (opts.body) {
    const bg = opts.body.geometry;
    if (!bg.boundsTree) bg.boundsTree = new MeshBVH(bg);
    bvhs.push(bg.boundsTree);
  }
  if (opts.outfitBVH) bvhs.push(opts.outfitBVH);
  const longHair = c.end >= 0;
  const NR = longHair ? 46 : 30;
  // uneven tips: each strand column ends at its own length (deterministic), shorter towards the sides
  const colEnd = (j) => {
    const t = Math.abs(lerp(-1, 1, j / (NC - 1)));
    const r = Math.sin(j * 91.7) * 43758.5453;
    return yEnd + (0.05 * t * t + 0.018 * (r - Math.floor(r))) * H * 0.55;
  };
  const NC = 41;
  const aFront = 1.2;
  const yJaw = model.y.chin + 0.02;
  const yShoulder = model.y.shoulder != null ? model.y.shoulder : 0.82 * H;
  const gap = 0.008;
  const rows = [];
  let jawRow = null;
  const prevZ = new Array(NC).fill(Infinity);
  const prevX = new Array(NC).fill(null);
  for (let i = 0; i < NR; i++) {
    const f = i / (NR - 1);
    const y = lerp(yTop, yEnd, f);
    const row = [];
    if (y >= yJaw || !jawRow || !longHair) {
      // around the head: an ellipse that covers the back and sides, widened over the ears
      const yy = Math.max(y, yJaw);
      const u = headU(yy);
      const earBand = Math.exp(-Math.pow((yy - (opts.earY || C.y)) / 0.055, 2));
      const rx = Math.max(model.head.rx(u), lerp(model.head.rx(u), earW + 0.008, earBand));
      const rz = model.head.rz(u) * 0.95;
      const cz = model.head.cz(u) - 0.01 * model.ws;
      const off = 0.009 + 0.006 * smoothstep(yTop, yJaw, yy);
      for (let j = 0; j < NC; j++) {
        const t = lerp(-1, 1, j / (NC - 1));
        // t = 0 is the back centre (a = π)
        // long hair: by the jaw the front edge has moved behind the ear so it can fall behind the shoulders
        const aEdge = longHair ? lerp(aFront, 1.95, smoothstep(C.y, yJaw, yy)) : aFront + 0.2 * smoothstep(yTop, yJaw, yy);
        const a = (t < 0 ? -1 : 1) * lerp(Math.PI, aEdge, Math.abs(t));
        const sx = Math.sin(a);
        const cxz = Math.cos(a);
        const R = 1 / Math.sqrt((sx * sx) / ((rx + off) * (rx + off)) + (cxz * cxz) / ((rz + off) * (rz + off)));
        let x = R * sx;
        let z = cz + R * cxz;
        // the head ellipse near the jaw is centred ahead of the nape: keep behind the real neck / back surface
        if (cxz < 0.3 && bvhs.length && yy < C.y) {
          const back = backSurfaceZ(x, yy, bvhs);
          if (back != null && back < z + gap) z = Math.min(z, back - gap);
        }
        // gravity: below the widest part of the skull long hair falls straight; it never tucks in under the head
        if (longHair && yy < C.y && prevX[j] != null) {
          if (Math.abs(x) < Math.abs(prevX[j])) x = prevX[j];
          z = Math.min(z, prevZ[j]);
        }
        row.push([x, y, z]);
      }
      if (y < yJaw + 0.004 || i === NR - 1) jawRow = row.map((p) => p.slice());
    } else {
      // below the jaw the hair falls under gravity: straight down with a little flare, swinging back behind the
      // shoulders, then resting on (and hanging off) the outermost surface of the back or the clothes
      const yRow = y;
      const k = smoothstep(yJaw, yShoulder - 0.02, y);
      for (let j = 0; j < NC; j++) {
        const [x0, y0, z0] = jawRow[j];
        // per-column length: stretch this column's fall between the jaw and its own end
        const y = lerp(y0, Math.min(y0 - 0.01, colEnd(j)), (yRow - y0) / (yEnd - y0));
        const k = smoothstep(yJaw, yShoulder - 0.02, y);
        const x = x0 * (1 + 0.25 * k) + Math.sign(x0) * c.flare * k;
        const back = bvhs.length ? backSurfaceZ(x, y, bvhs) : null;
        let z = lerp(z0, Math.min(z0, (back != null ? back : z0) - gap), k);
        if (back != null) z = Math.min(z, back - gap);
        z = Math.min(z, prevZ[j] + 0.002);
        row.push([x, y, z]);
      }
    }
    row.forEach((p, j) => {
      prevZ[j] = p[2];
      prevX[j] = p[0];
    });
    rows.push(row);
  }
  if (!longHair) {
    const g = shellGeometry(rows, { thickness: 0.006, wrapU: false, openStart: true, openEnd: true, uvFn: (i, j) => [(j / (NC - 1)) * 12, (i / (NR - 1)) * 3] });
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = 'hair-curtain';
    return mesh;
  }
  // long hair: a single soft-edged sheet whose tips and side edges thin out (alpha-hashed), like real strands
  const g = gridToGeometry(buildGrid(rows, { wrapU: false, uvFn: (i, j) => [(j / (NC - 1)) * 12, (i / (NR - 1)) * 3] }));
  const uv = g.getAttribute('uv');
  const col = new Float32Array(uv.count * 4);
  for (let v = 0; v < uv.count; v++) {
    const fi = uv.getY(v) / 3;
    const tj = Math.abs(uv.getX(v) / 6 - 1);
    const r = Math.sin(Math.round(uv.getX(v) * 40) * 12.9898) * 43758.5453;
    const end = 0.9 + (r - Math.floor(r)) * 0.1;
    const a = (1 - smoothstep(end - 0.06, end, fi)) * (1 - smoothstep(0.92, 1, tj));
    const shade = 0.82 + 0.18 * (1 - fi);
    col.set([shade, shade, shade, a], v * 4);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(g, getStrandHairMaterial('#' + mat.color.getHexString()));
  mesh.name = 'hair-curtain';
  return mesh;
}

const strandCache = new Map();
let strandMaps = null;
function strandTextures() {
  if (strandMaps || typeof document === 'undefined') return strandMaps;
  const n = 256;
  const h = new Float32Array(n * n);
  // tileable strands: each column is a strand with its own brightness, slowly wandering
  const rnd = (i) => {
    const x = Math.sin(i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const wob = Math.sin((y / n) * TAU * 2 + rnd(x >> 3) * 6) * 1.5;
      const xx = (x + wob + n) % n;
      const col = Math.floor(xx);
      const f = xx - col;
      const s1 = rnd(col);
      const s2 = rnd((col + 1) % n);
      h[y * n + x] = lerp(s1, s2, f) * 0.6 + 0.4 * (0.5 + 0.5 * Math.sin((xx / n) * TAU * 32));
    }
  }
  const mk = (fn, srgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const [r, g, b] = fn(i);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  strandMaps = {
    map: mk((i) => {
      const v = Math.round((0.62 + 0.38 * h[i]) * 255);
      return [v, v, v];
    }, true),
    normalMap: mk((i) => {
      const x = i % n;
      const y = Math.floor(i / n);
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2;
      const l = Math.hypot(dx, 1);
      return [Math.round((-dx / l * 0.5 + 0.5) * 255), 128, Math.round((1 / l * 0.5 + 0.5) * 255)];
    }, false),
  };
  return strandMaps;
}

export function getStrandHairMaterial(color, solid = false) {
  const ck = `${color}|${solid ? 1 : 0}`;
  if (strandCache.has(ck)) return strandCache.get(ck);
  const maps = strandTextures();
  const base = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: base,
    roughness: 0.42,
    metalness: 0,
    vertexColors: !solid,
    alphaHash: !solid,
    sheen: 0.6,
    sheenRoughness: 0.35,
    sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    anisotropy: 0.75,
    anisotropyRotation: Math.PI / 2,
    specularIntensity: 0.6,
    envMapIntensity: 0.8,
    side: THREE.DoubleSide,
  });
  if (maps) {
    m.map = maps.map;
    m.normalMap = maps.normalMap;
    m.normalScale = new THREE.Vector2(0.6, 0.6);
  }
  m.userData.sharedMaterial = true;
  strandCache.set(ck, m);
  return m;
}
