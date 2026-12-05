// Garment construction kit: shells grown from the body model, plus the detail builders
// (seams, zippers, buttons, pockets, collars, hoods).  Every garment surface is an *offset* of the body
// surface (never below body + fabric thickness) and respects the layers underneath, which is how the
// fitting system guarantees no clipping through the body or lower layers.
import * as THREE from 'three';
import { shellGeometry, tubeGeometry, tubeRows, mergeGeometries, buildGrid, gridToGeometry } from '../HumanGeometry/mesh.js';
import { clamp, lerp, smoothstep, TAU } from '../../utils/math.js';

export const sp = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);
export const SIZE_MUL = { XS: 0.6, S: 0.82, M: 1, L: 1.22, XL: 1.45, XXL: 1.7 };
export const SIZES = Object.keys(SIZE_MUL);
export const MIN_GAP = 0.0018; // minimum air between inner fabric face and the surface below
const EXP = 2 / 2.15;

function ellipsePerimeter(a, b) {
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}

/** Parametric outer surface of a torso garment. offset(y, th) -> [dx, dz] metres beyond the body ellipse. */
export function createTorsoSurface(model, offset) {
  const H = model.H;
  const clampY = (y) => clamp(y, 0.385 * H, 0.86 * H);
  const radii = (th, y, extra = 0) => {
    const t = model.torsoAt(clampY(y));
    const [dx, dz] = offset(y, th);
    return { t, rx: t.rx + dx + extra, rz: t.rz + dz + extra };
  };
  // calibrated (realistic) bodies describe each level by a polar envelope: the garment follows the real contour
  const posPolar = (th, y, extra = 0) => {
    const t = model.torsoAt(clampY(y));
    const [dx, dz] = offset(y, th);
    const c = Math.cos(th);
    const s = Math.sin(th);
    const R = t.polar(th) + dx * c * c + dz * s * s + extra;
    return [t.cx + R * c, y, t.cz + R * s];
  };
  const pos = (th, y, extra = 0) => {
    if (model.calibrated) return posPolar(th, y, extra);
    const { t, rx, rz } = radii(th, y, extra);
    return [t.cx + rx * sp(Math.cos(th), EXP), y, t.cz + rz * sp(Math.sin(th), EXP)];
  };
  const normal = (th, y) => {
    if (model.calibrated) {
      const e = 0.01;
      const a = posPolar(th + e, y);
      const b = posPolar(th - e, y);
      const n = new THREE.Vector3(a[2] - b[2], 0, -(a[0] - b[0])).normalize();
      return [n.x, n.y, n.z];
    }
    const { rx, rz } = radii(th, y);
    const n = new THREE.Vector3(Math.cos(th) / rx, 0, Math.sin(th) / rz).normalize();
    return [n.x, n.y, n.z];
  };
  const outward = (p) => {
    const t = model.torsoAt(clampY(p[1]));
    return [p[0] - t.cx, 0, p[2] - t.cz];
  };
  return { pos, normal, outward, radii };
}

export function rowsFromSurface(surf, radial, nv, hem, top) {
  const rows = [];
  for (let i = 0; i <= nv; i++) {
    const v = i / nv;
    const row = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      row.push(surf.pos(th, lerp(hem(th), top(th), v)));
    }
    rows.push(row);
  }
  return rows;
}

export function fabricUV(model, tile, perimeter) {
  return { uRepeat: Math.max(2, Math.round(perimeter / tile)), vScale: 1 / tile };
}

/** Thick torso shell between hem(θ) and top(θ). */
export function buildTorsoShell(model, o) {
  const { surf, hem, top, thick, tile, radial, nv } = o;
  const rows = rowsFromSurface(surf, radial, nv, hem, top);
  const mid = (o.midY ?? model.y.waist);
  const r = surf.radii(Math.PI / 2, mid);
  const uv = fabricUV(model, tile, ellipsePerimeter(r.rx, r.rz));
  return shellGeometry(rows, { thickness: thick, wrapU: true, openStart: o.openBottom !== false, openEnd: o.openTop !== false, ...uv, outward: surf.outward });
}

/** Sleeve / pant-leg style tube along a limb. samplesFn gives ring samples; end cap optional. */
export function buildLimbShell(samples, o) {
  const { thick, tile, radial, capStart = 'round', capDepthStart, ref = [0, 0, 1], mod = null } = o;
  const rows = tubeRows(samples, { radial, ref, capStart, capEnd: 'none', capDepthStart, capSteps: 5, mod });
  const mid = samples[Math.floor(samples.length / 2)];
  const uv = fabricUV(null, tile, ellipsePerimeter(mid.a, mid.b));
  return shellGeometry(rows, { thickness: thick, wrapU: true, openStart: capStart === 'none', openEnd: true, ...uv });
}

/** Patch on a torso surface between (th0..th1, y0..y1), raised by `off`, with thickness. */
export function buildPatch(surf, th0, th1, y0, y1, off, thick, nu = 10, nv = 10) {
  const rows = [];
  for (let i = 0; i <= nv; i++) {
    const y = lerp(y0, y1, i / nv);
    const row = [];
    for (let j = 0; j <= nu; j++) row.push(surf.pos(lerp(th0, th1, j / nu), y, off));
    rows.push(row);
  }
  return shellGeometry(rows, { thickness: thick, wrapU: false, openStart: true, openEnd: true, outward: surf.outward, uvFn: (i, j) => [j / nu, i / nv] });
}

/** Thin tube following surface points [(th,y), …]. */
export function lineOnSurface(surf, pts, radius, off = 0.0015, closed = false) {
  const samples = pts.map(([th, y]) => ({ c: surf.pos(th, y, off), a: radius, b: radius }));
  if (closed) samples.push(samples[0]);
  return tubeGeometry(samples, { radial: 6, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capSteps: 2, capDepthStart: radius, capDepthEnd: radius });
}

export function rectStitch(surf, th0, th1, y0, y1, off, radius = 0.0012, n = 6) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([lerp(th0, th1, i / n), y0]);
  for (let i = 1; i <= n; i++) pts.push([th1, lerp(y0, y1, i / n)]);
  for (let i = 1; i <= n; i++) pts.push([lerp(th1, th0, i / n), y1]);
  for (let i = 1; i < n; i++) pts.push([th0, lerp(y1, y0, i / n)]);
  return lineOnSurface(surf, pts, radius, off);
}

export function ringOnSurface(surf, y, radius, off = 0.001, radial = 6) {
  const samples = [];
  const N = 96;
  for (let i = 0; i <= N; i++) samples.push({ c: surf.pos((i % N) * (TAU / N), y, off), a: radius, b: radius });
  const rows = tubeRowsClosed(samples, radial);
  return rows;
}

function tubeRowsClosed(samples, radial) {
  // closed loop tube (torus-like) with seamless normals
  const N = samples.length - 1;
  const rows = [];
  const mkRing = (i) => {
    const p = samples[i].c;
    const q = samples[(i + 1) % N].c;
    const o = samples[(i - 1 + N) % N].c;
    const t = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(t, up).normalize();
    const u2 = new THREE.Vector3().crossVectors(right, t).normalize();
    const ring = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      const x = Math.cos(th) * samples[i].a;
      const y = Math.sin(th) * samples[i].b;
      ring.push([p[0] + right.x * x + u2.x * y, p[1] + right.y * x + u2.y * y, p[2] + right.z * x + u2.z * y]);
    }
    return ring;
  };
  for (let i = 0; i < N; i++) rows.push(mkRing(i));
  rows.push(rows[0].map((p) => p.slice()));
  return rows;
}

export function closedTube(samples, radial = 8, outward = null) {
  const rows = tubeRowsClosed(samples, radial);
  const g = buildGrid(rows, { wrapU: true, wrapV: true, outward });
  return gridToGeometry(g);
}

export function ringTubeGeometry(surf, y, radius, off, radial = 8) {
  const samples = [];
  const N = 96;
  for (let i = 0; i <= N; i++) samples.push({ c: surf.pos((i % N) * (TAU / N), y, off), a: radius, b: radius });
  return closedTube(samples, radial, (p) => {
    const t = surf.outward(p);
    return t;
  });
}

export function buttonsGeometry(surf, th, ys, radius = 0.0065, off = 0.0035) {
  const parts = [];
  ys.forEach((y) => {
    const c = surf.pos(th, y, off);
    const g = new THREE.CylinderGeometry(radius, radius, 0.0034, 14, 1);
    g.rotateX(Math.PI / 2);
    g.translate(c[0], c[1], c[2]);
    g.deleteAttribute('uv');
    parts.push(g);
  });
  const merged = mergeFromThree(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

export function mergeFromThree(list) {
  const prepared = list.map((g) => {
    const gg = g.index ? g : g;
    if (!gg.getAttribute('uv')) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.getAttribute('position').count * 2), 2));
    return gg;
  });
  return mergeGeometries(prepared);
}

export function boxGeometry(center, size, rotY = 0, rotX = 0) {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2], 2, 2, 2);
  g.rotateX(rotX);
  g.rotateY(rotY);
  g.translate(center[0], center[1], center[2]);
  return g;
}

/** Neck ring (crew rib / turtle / stand collar). */
export function buildNeckRing(model, o) {
  const { y0, y1, extra, flare = 0, thick, tile, radial = 40, roll = 0 } = o;
  const N = 10;
  const samples = [];
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1);
    const y = lerp(y0, y1, f);
    const n = model.neckAt(y);
    const e = extra + flare * f * f;
    samples.push({ c: [0, y, n.cz], a: n.a + e, b: n.b + e });
  }
  const rows = tubeRows(samples, { radial, ref: [0, 0, 1], capStart: 'none', capEnd: 'none' });
  const uv = fabricUV(null, tile, ellipsePerimeter(samples[N - 1].a, samples[N - 1].b));
  const g = shellGeometry(rows, { thickness: thick, wrapU: true, openStart: true, openEnd: true, ...uv });
  return g;
}

/** Torus-like rolled edge following a neck ring top. */
export function neckRollGeometry(model, y, extra, radius) {
  const n = model.neckAt(y);
  const samples = [];
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const th = (i % N) * (TAU / N);
    samples.push({ c: [(n.a + extra) * Math.cos(th), y, n.cz + (n.b + extra) * Math.sin(th)], a: radius, b: radius });
  }
  return closedTube(samples, 8, (p) => [p[0], 0, p[2] - n.cz]);
}

export function fabricOffsetFloor(thick) {
  return thick + MIN_GAP;
}

export { smoothstep, lerp, clamp, TAU };

/**
 * Surface of a limb garment described by dense ring samples (same frame maths as tubeRows).
 * pos(f, th, extra): f in [0, 1] along the samples, th around the ring.
 */
export function limbSurface(samples, ref = [0, 0, 1]) {
  const S = samples.length;
  const frames = samples.map((s, i) => {
    const p = samples[Math.max(0, i - 1)].c;
    const q = samples[Math.min(S - 1, i + 1)].c;
    const t = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    let right = new THREE.Vector3().crossVectors(t, new THREE.Vector3(...ref)).normalize();
    const up = new THREE.Vector3().crossVectors(right, t).normalize();
    return { t, right, up };
  });
  const pos = (f, th, extra = 0) => {
    const x = clamp(f, 0, 1) * (S - 1);
    const i0 = Math.min(S - 2, Math.floor(x));
    const k = x - i0;
    const A = samples[i0];
    const B = samples[i0 + 1];
    const fa = frames[i0];
    const fb = frames[i0 + 1];
    const a = lerp(A.a, B.a, k) + extra;
    const b = lerp(A.b, B.b, k) + extra;
    const c = [lerp(A.c[0], B.c[0], k), lerp(A.c[1], B.c[1], k), lerp(A.c[2], B.c[2], k)];
    const right = fa.right.clone().lerp(fb.right, k).normalize();
    const up = fa.up.clone().lerp(fb.up, k).normalize();
    const cx = Math.cos(th);
    const sx = Math.sin(th);
    return [c[0] + right.x * a * cx + up.x * b * sx, c[1] + right.y * a * cx + up.y * b * sx, c[2] + right.z * a * cx + up.z * b * sx];
  };
  const center = (f) => {
    const x = clamp(f, 0, 1) * (S - 1);
    const i0 = Math.min(S - 2, Math.floor(x));
    const k = x - i0;
    return [lerp(samples[i0].c[0], samples[i0 + 1].c[0], k), lerp(samples[i0].c[1], samples[i0 + 1].c[1], k), lerp(samples[i0].c[2], samples[i0 + 1].c[2], k)];
  };
  const outward = (p) => {
    // nearest sample centre in y
    let best = 0;
    let bd = 1e9;
    for (let i = 0; i < S; i++) {
      const d = Math.abs(samples[i].c[1] - p[1]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const c = samples[best].c;
    return [p[0] - c[0], 0, p[2] - c[2]];
  };
  return { pos, center, outward };
}

export function limbPatch(ls, th0, th1, f0, f1, off, thick, nu = 8, nv = 8) {
  const rows = [];
  for (let i = 0; i <= nv; i++) {
    const f = lerp(f0, f1, i / nv);
    const row = [];
    for (let j = 0; j <= nu; j++) row.push(ls.pos(f, lerp(th0, th1, j / nu), off));
    rows.push(row);
  }
  return shellGeometry(rows, { thickness: thick, wrapU: false, openStart: true, openEnd: true, outward: ls.outward, uvFn: (i, j) => [j / nu, i / nv] });
}

export function limbLine(ls, pts, radius, off = 0.0012) {
  const samples = pts.map(([th, f]) => ({ c: ls.pos(f, th, off), a: radius, b: radius }));
  return tubeGeometry(samples, { radial: 6, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capSteps: 2, capDepthStart: radius, capDepthEnd: radius });
}
