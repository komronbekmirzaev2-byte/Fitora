// Core surface builders for the FITORA engine.
//
// Everything (body, garments, shoes) is generated from the same two primitives:
//   gridGeometry  – a wrapped / unwrapped parametric grid with seamless analytic normals
//   shellGeometry – the same grid thickened into a closed fabric shell with rims
//
// Normals are computed from central differences on the grid *with wrap-around*, so the
// ring seam never shows a shading line (the classic "black line on the jacket" artefact).
import * as THREE from 'three';
import { TAU } from '../../utils/math.js';

const EPS = 1e-9;

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l < EPS ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l];
}

/**
 * rows: Array<I> of Array<J(+1 when wrapU)> of [x,y,z]. When wrapU the last column must
 * duplicate the first one (so UVs can wrap seamlessly).
 * Returns { P, N, UV, index, I, J, JU } where JU is the number of unique columns.
 */
export function buildGrid(rows, opts = {}) {
  const { wrapU = true, wrapV = false, orient = 0, uRepeat = 1, vScale = 1, uvFn = null, fallbackNormal = [0, 1, 0], outward = null } = opts;
  const I = rows.length;
  const J = rows[0].length;
  const JU = wrapU ? J - 1 : J;
  const P = new Float32Array(I * J * 3);
  for (let i = 0; i < I; i++) {
    for (let j = 0; j < J; j++) {
      const p = rows[i][j];
      const o = (i * J + j) * 3;
      P[o] = p[0];
      P[o + 1] = p[1];
      P[o + 2] = p[2];
    }
  }
  const at = (i, j) => rows[i][((j % JU) + JU) % JU + 0];
  // raw normals
  const raw = new Array(I * J);
  for (let i = 0; i < I; i++) {
    for (let j = 0; j < JU; j++) {
      const ip = wrapV ? (i === I - 1 ? 1 : i + 1) : Math.min(i + 1, I - 1);
      const im = wrapV ? (i === 0 ? I - 2 : i - 1) : Math.max(i - 1, 0);
      const du = sub(at(ip, j), at(im, j));
      const jp = wrapU ? j + 1 : Math.min(j + 1, JU - 1);
      const jm = wrapU ? j - 1 : Math.max(j - 1, 0);
      const dv = sub(at(i, jp), at(i, jm));
      let n = norm(cross(dv, du));
      if (n[0] === 0 && n[1] === 0 && n[2] === 0) {
        // degenerate (pole) – use the along-path direction
        n = norm(du);
        if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = fallbackNormal;
      }
      raw[i * J + j] = n;
    }
    if (wrapU) raw[i * J + JU] = raw[i * J];
  }
  // orientation: orient>0 keep, <0 flip, 0 => auto (normals should point away from the row centroid)
  let sign = orient || 0;
  if (!sign && outward) {
    let score = 0;
    for (let i = 0; i < I; i += Math.max(1, I >> 3)) {
      for (let j = 0; j < JU; j += Math.max(1, JU >> 3)) score += dot(raw[i * J + j], outward(rows[i][j]));
    }
    sign = score >= 0 ? 1 : -1;
  }
  if (!sign) {
    let score = 0;
    for (let i = 1; i < I - 1; i++) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let j = 0; j < JU; j++) {
        cx += rows[i][j][0];
        cy += rows[i][j][1];
        cz += rows[i][j][2];
      }
      cx /= JU;
      cy /= JU;
      cz /= JU;
      for (let j = 0; j < JU; j += Math.max(1, JU >> 3)) {
        const out = [rows[i][j][0] - cx, rows[i][j][1] - cy, rows[i][j][2] - cz];
        // remove along-path component so a leaning ring still classifies correctly
        score += dot(raw[i * J + j], out);
      }
    }
    sign = score >= 0 ? 1 : -1;
  }
  const N = new Float32Array(I * J * 3);
  for (let k = 0; k < I * J; k++) {
    N[k * 3] = raw[k][0] * sign;
    N[k * 3 + 1] = raw[k][1] * sign;
    N[k * 3 + 2] = raw[k][2] * sign;
  }
  // UVs: u around (integer repeats => seamless), v by arc length along the surface
  const UV = new Float32Array(I * J * 2);
  const arc = new Array(I).fill(0);
  for (let i = 1; i < I; i++) {
    let s = 0;
    for (let j = 0; j < JU; j++) s += Math.hypot(...sub(rows[i][j], rows[i - 1][j]));
    arc[i] = arc[i - 1] + s / JU;
  }
  for (let i = 0; i < I; i++) {
    for (let j = 0; j < J; j++) {
      const k = (i * J + j) * 2;
      if (uvFn) {
        const uv = uvFn(i, j, rows[i][j], arc[i]);
        UV[k] = uv[0];
        UV[k + 1] = uv[1];
      } else {
        UV[k] = (j / JU) * uRepeat;
        UV[k + 1] = arc[i] * vScale;
      }
    }
  }
  const index = [];
  const quadsU = J - 1;
  for (let i = 0; i < I - 1; i++) {
    for (let j = 0; j < quadsU; j++) {
      const a = i * J + j;
      const b = a + 1;
      const c = a + J;
      const d = c + 1;
      if (sign > 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }
  return { P, N, UV, index, I, J, JU, sign, rows, wrapU };
}

function geometryFromGrids(parts) {
  let vCount = 0;
  let iCount = 0;
  parts.forEach((p) => {
    vCount += p.P.length / 3;
    iCount += p.index.length;
  });
  const P = new Float32Array(vCount * 3);
  const N = new Float32Array(vCount * 3);
  const UV = new Float32Array(vCount * 2);
  const index = new Uint32Array(iCount);
  let vo = 0;
  let io = 0;
  parts.forEach((p) => {
    P.set(p.P, vo * 3);
    N.set(p.N, vo * 3);
    UV.set(p.UV, vo * 2);
    for (let k = 0; k < p.index.length; k++) index[io + k] = p.index[k] + vo;
    vo += p.P.length / 3;
    io += p.index.length;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setIndex(new THREE.BufferAttribute(vCount > 65535 ? index : new Uint16Array(index), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export function gridToGeometry(grid) {
  return geometryFromGrids([grid]);
}

function stripBetween(rowA, rowB, nA, nB, flip, uvOf) {
  // quad strip joining two polylines (used for rims); rowA/rowB: arrays of [x,y,z]
  const J = rowA.length;
  const P = new Float32Array(J * 2 * 3);
  const N = new Float32Array(J * 2 * 3);
  const UV = new Float32Array(J * 2 * 2);
  for (let j = 0; j < J; j++) {
    P.set(rowA[j], j * 3);
    P.set(rowB[j], (J + j) * 3);
    N.set(nA[j], j * 3);
    N.set(nB[j], (J + j) * 3);
    UV[j * 2] = uvOf(j, 0)[0];
    UV[j * 2 + 1] = uvOf(j, 0)[1];
    UV[(J + j) * 2] = uvOf(j, 1)[0];
    UV[(J + j) * 2 + 1] = uvOf(j, 1)[1];
  }
  const index = [];
  for (let j = 0; j < J - 1; j++) {
    const a = j;
    const b = j + 1;
    const c = J + j;
    const d = J + j + 1;
    if (!flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  }
  return { P, N, UV, index };
}

/**
 * Thicken a grid into a closed shell: outer surface at the grid, inner surface offset inward by
 * `thickness`, rims joining both wherever the surface is open. This gives real fabric thickness.
 */
export function shellGeometry(rows, opts = {}) {
  const { thickness = 0.004, openStart = true, openEnd = true, wrapU = true, wrapV = false, orient = 0, uRepeat = 1, vScale = 1, uvFn = null, outward = null } = opts;
  const outer = buildGrid(rows, { wrapU, wrapV, orient, uRepeat, vScale, uvFn, outward });
  const { I, J, JU } = outer;
  const innerRows = rows.map((row, i) =>
    row.map((p, j) => {
      const o = (i * J + j) * 3;
      return [p[0] - outer.N[o] * thickness, p[1] - outer.N[o + 1] * thickness, p[2] - outer.N[o + 2] * thickness];
    })
  );
  const inner = buildGrid(innerRows, { wrapU, wrapV, orient: -outer.sign, uRepeat, vScale, uvFn: uvFn || null });
  // inner normals face inward (towards the body) – replace with negated outer normals for seamless look
  for (let k = 0; k < inner.N.length; k++) inner.N[k] = -outer.N[k];
  // keep UVs identical to outer
  inner.UV.set(outer.UV);
  const parts = [outer, inner];
  const uvOf = (j, side) => [(j / Math.max(1, J - 1)) * uRepeat, side * 0.02];
  const tangentRow = (i, dir) => {
    // rim normal: points out of the open end (along the path)
    const ni = i + dir;
    const out = [];
    for (let j = 0; j < J; j++) {
      const a = rows[i][j];
      const b = rows[Math.max(0, Math.min(I - 1, ni))][j];
      out.push(norm(sub(a, b)));
    }
    return out;
  };
  if (openStart && !wrapV) {
    const nrm = tangentRow(0, 1);
    parts.push(stripBetween(rows[0], innerRows[0], nrm, nrm, outer.sign < 0, uvOf));
  }
  if (openEnd && !wrapV) {
    const nrm = tangentRow(I - 1, -1);
    parts.push(stripBetween(rows[I - 1], innerRows[I - 1], nrm, nrm, outer.sign > 0, uvOf));
  }
  if (!wrapU) {
    // side rims for patches
    for (const [col, flipSide] of [[0, true], [J - 1, false]]) {
      const a = rows.map((r) => r[col]);
      const b = innerRows.map((r) => r[col]);
      const nrm = a.map((p, i) => {
        const nc = col === 0 ? Math.min(1, J - 1) : Math.max(0, J - 2);
        return norm(sub(p, rows[i][nc]));
      });
      parts.push(stripBetween(a, b, nrm, nrm, flipSide === (outer.sign > 0), (i, s) => [i / Math.max(1, I - 1), s * 0.02]));
    }
  }
  const g = geometryFromGrids(parts);
  g.userData.grid = { I, J, JU };
  return g;
}

/**
 * Ring-based tube/loft.
 * samples: [{ c:[x,y,z], a, b, n? }]  (a: half extent along the frame's right axis, b: along up axis)
 * ref: reference vector used to build a stable frame, mod(i/(N-1), θ)→radius multiplier.
 */
export function tubeRows(samples, opts = {}) {
  const {
    radial = 24,
    ref = [0, 0, 1],
    capStart = 'round',
    capEnd = 'round',
    capDepthStart = null,
    capDepthEnd = null,
    capSteps = 5,
    mod = null,
    superN = null,
  } = opts;
  const S = samples.length;
  const tangents = samples.map((s, i) => {
    const p = samples[Math.max(0, i - 1)].c;
    const q = samples[Math.min(S - 1, i + 1)].c;
    return norm(sub(q, p));
  });
  const frame = (t) => {
    let right = norm(cross(t, ref));
    if (right[0] === 0 && right[1] === 0 && right[2] === 0) right = norm(cross(t, [1, 0, 0]));
    const up = norm(cross(right, t));
    return { right, up };
  };
  const ringAt = (s, t, scale, shift, k01) => {
    const { right, up } = frame(t);
    const ring = [];
    const n = s.n || superN || 2;
    const e = 2 / n;
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      const co = Math.cos(th);
      const si = Math.sin(th);
      const m = mod ? mod(k01, th) : 1;
      const x = s.a * scale * m * Math.sign(co) * Math.pow(Math.abs(co), e);
      const y = s.b * scale * m * Math.sign(si) * Math.pow(Math.abs(si), e);
      ring.push([
        s.c[0] + right[0] * x + up[0] * y + t[0] * shift,
        s.c[1] + right[1] * x + up[1] * y + t[1] * shift,
        s.c[2] + right[2] * x + up[2] * y + t[2] * shift,
      ]);
    }
    return ring;
  };
  const rows = [];
  if (capStart === 'round') {
    const d = capDepthStart ?? Math.min(samples[0].a, samples[0].b) * 0.9;
    for (let k = capSteps; k >= 1; k--) {
      const phi = (Math.PI / 2) * (k / capSteps);
      rows.push(ringAt(samples[0], tangents[0], Math.max(Math.cos(phi), 1e-4), -d * Math.sin(phi), 0));
    }
  }
  for (let i = 0; i < S; i++) rows.push(ringAt(samples[i], tangents[i], 1, 0, i / (S - 1)));
  if (capEnd === 'round') {
    const d = capDepthEnd ?? Math.min(samples[S - 1].a, samples[S - 1].b) * 0.9;
    for (let k = 1; k <= capSteps; k++) {
      const phi = (Math.PI / 2) * (k / capSteps);
      rows.push(ringAt(samples[S - 1], tangents[S - 1], Math.max(Math.cos(phi), 1e-4), d * Math.sin(phi), 1));
    }
  }
  return rows;
}

export function tubeGeometry(samples, opts = {}) {
  const rows = tubeRows(samples, opts);
  const grid = buildGrid(rows, { wrapU: true, uRepeat: opts.uRepeat || 1, vScale: opts.vScale || 1, orient: opts.orient || 0, fallbackNormal: opts.fallbackNormal });
  const g = gridToGeometry(grid);
  g.userData.grid = { I: grid.I, J: grid.J, JU: grid.JU };
  return g;
}

export function mergeGeometries(list) {
  const parts = list.map((g) => {
    const index = g.getIndex() ? Array.from(g.getIndex().array) : Array.from({ length: g.getAttribute('position').count }, (_, i) => i);
    return { P: g.getAttribute('position').array, N: g.getAttribute('normal').array, UV: g.getAttribute('uv') ? g.getAttribute('uv').array : new Float32Array((g.getAttribute('position').count) * 2), index };
  });
  return geometryFromGrids(parts);
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m.userData && m.userData.sharedMaterial) return;
        m.dispose();
      });
    }
  });
}
