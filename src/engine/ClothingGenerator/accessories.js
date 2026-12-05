// Accessories: cap, beanie, sunglasses, watch, backpack, crossbody, messenger bag.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../utils/math.js';
import { shellGeometry, tubeGeometry, tubeRows, buildGrid, gridToGeometry } from '../HumanGeometry/mesh.js';
import { headMod } from '../HumanGeometry/bodyGeometry.js';
import { mergeFromThree, closedTube } from './kit.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const ACCESSORY_SPECS = {
  cap: { label: 'Baseball Cap', slot: 'headwear', family: 'Headwear', fabric: 'cotton' },
  beanie: { label: 'Beanie', slot: 'headwear', family: 'Headwear', fabric: 'wool' },
  sunglasses: { label: 'Sunglasses', slot: 'eyewear', family: 'Eyewear', fabric: 'glossy' },
  watch: { label: 'Watch', slot: 'wrist', family: 'Wrist', fabric: 'nylon' },
  backpack: { label: 'Backpack', slot: 'bag', family: 'Bags', fabric: 'nylon' },
  crossbody: { label: 'Crossbody Bag', slot: 'bag', family: 'Bags', fabric: 'leather' },
  messenger: { label: 'Messenger Bag', slot: 'bag', family: 'Bags', fabric: 'polyester' },
};
/** Sub-group of an accessory (used for the Hats / Bags / Watches / Glasses tabs). */
export const ACCESSORY_SUB = { headwear: 'hats', bag: 'bags', wrist: 'watches', eyewear: 'glasses' };
export const ACCESSORY_KEYS = Object.keys(ACCESSORY_SPECS);

const sp = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);

function headPointFn(model) {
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
    const a = point(Math.min(1, u + 0.01), th);
    const b = point(Math.max(0, u - 0.01), th);
    const c = point(u, th + 0.01);
    const d = point(u, th - 0.01);
    const tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const tv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    const n = [tv[1] * tu[2] - tv[2] * tu[1], tv[2] * tu[0] - tv[0] * tu[2], tv[0] * tu[1] - tv[1] * tu[0]];
    const l = Math.hypot(...n) || 1;
    return [-n[0] / l, -n[1] / l, -n[2] / l];
  };
  return { point, normal, y0, y1 };
}

function domeRows(model, hp, edgeU, off, radial, rowsN, capLift) {
  const rows = [];
  for (let i = 0; i < rowsN; i++) {
    const v = i / (rowsN - 1);
    const row = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      const u = lerp(edgeU(th), 0.965, Math.pow(v, 0.95));
      const p = hp.point(u, th);
      const n = hp.normal(u, th);
      const k = off * (0.9 + 0.1 * smoothstep(0, 0.2, v));
      row.push([p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k]);
    }
    rows.push(row);
  }
  const last = rows[rows.length - 1];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let j = 0; j < radial; j++) {
    cx += last[j][0];
    cy += last[j][1];
    cz += last[j][2];
  }
  cx /= radial;
  cy /= radial;
  cz /= radial;
  let rr = 0;
  for (let j = 0; j < radial; j++) rr += Math.hypot(last[j][0] - cx, last[j][2] - cz);
  rr /= radial;
  for (let k = 1; k <= 5; k++) {
    const phi = (Math.PI / 2) * (k / 5);
    const sc = Math.max(Math.cos(phi), 1e-4);
    rows.push(last.map((p) => [cx + (p[0] - cx) * sc, p[1] + Math.sin(phi) * (0.45 * rr + 0.004), cz + (p[2] - cz) * sc]));
  }
  return rows;
}

export function buildAccessory(model, key, o = {}) {
  const q = o.quality ?? 1;
  const hp = headPointFn(model);
  const parts = [];
  const add = (name, role, geometry) => parts.push({ name, role, geometry });
  const hsc = model.hsc;
  const radial = Math.max(32, Math.round(72 * q));
  if (key === 'cap') {
    const off = 0.0165;
    const rows = domeRows(model, hp, (th) => (Math.sin(th) > 0 ? 0.6 : lerp(0.56, 0.5, Math.min(1, -Math.sin(th)))), off, radial, 22);
    add('crown', 'main', shellGeometry(rows, { thickness: 0.0035, wrapU: true, openStart: true, openEnd: false, uRepeat: 6, vScale: 1 / 0.1, outward: (p) => [p[0], p[1] - model.y.chin - 0.05, p[2] - model.headZ] }));
    // brim
    const brim = [];
    const first = rows[0];
    const N = 8;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const row = [];
      for (let j = 0; j <= 28; j++) {
        const f = j / 28;
        const th = Math.PI / 2 + lerp(-1.15, 1.15, f);
        const idx = Math.round(((th % TAU + TAU) % TAU / TAU) * radial) % radial;
        const p = first[idx];
        const len = 0.082 * Math.pow(Math.max(0.0, Math.cos(lerp(-1.15, 1.15, f) * 0.75)), 0.6);
        const dir = [Math.cos(th) * 0.35, 0, Math.sin(th)];
        const dl = Math.hypot(dir[0], dir[2]);
        row.push([p[0] + (dir[0] / dl) * len * t, p[1] - 0.004 - 0.016 * t * t + 0.004 * t, p[2] + (dir[2] / dl) * len * t]);
      }
      brim.push(row);
    }
    add('brim', 'brim', shellGeometry(brim, { thickness: 0.004, wrapU: false, openStart: true, openEnd: true, orient: 1, uvFn: (i, j) => [j / 28, i / N] }));
    const top = new THREE.SphereGeometry(0.0085 * hsc, 14, 10);
    const tp = rows[rows.length - 1][0];
    top.translate(tp[0], tp[1] + 0.002, tp[2]);
    add('button', 'main', mergeFromThree([top]));
  } else if (key === 'beanie') {
    const off = 0.0155;
    const rows = domeRows(model, hp, (th) => lerp(0.5, 0.57, smoothstep(-1, 1, Math.sin(th))), off, radial, 24);
    add('crown', 'main', shellGeometry(rows, { thickness: 0.0055, wrapU: true, openStart: true, openEnd: false, uRepeat: 12, vScale: 1 / 0.1, outward: (p) => [p[0], p[1] - model.y.chin - 0.05, p[2] - model.headZ] }));
    // folded cuff
    const cuffRows = [];
    for (let i = 0; i <= 5; i++) {
      const row = [];
      for (let j = 0; j <= radial; j++) {
        const p = rows[0][j];
        const nrm = hp.normal(0.55, (j % radial) * (TAU / radial));
        const dy = lerp(-0.008, 0.045, i / 5);
        row.push([p[0] + nrm[0] * 0.0045, p[1] + dy, p[2] + nrm[2] * 0.0045]);
      }
      cuffRows.push(row);
    }
    add('cuff', 'rib', shellGeometry(cuffRows, { thickness: 0.004, wrapU: true, openStart: true, openEnd: true, uRepeat: 14, vScale: 1 / 0.05, outward: (p) => [p[0], 0, p[2] - model.headZ] }));
  } else if (key === 'sunglasses') {
    const eyeY = model.y.chin + 0.5 * model.headH;
    const spacing = 0.031 * hsc;
    const zAt = (x, y) => {
      const u = clamp((y - hp.y0) / (hp.y1 - hp.y0), 0, 1);
      const rx = model.head.rx(u);
      const rz = model.head.rz(u);
      const e = Math.min(0.999, Math.abs(x) / rx);
      return model.headZ + model.head.cz(u) + rz * Math.pow(1 - Math.pow(e, 2.1), 1 / 2.1);
    };
    const lensW = 0.0255 * hsc;
    const lensH = 0.0205 * hsc;
    const zFront = zAt(spacing, eyeY) + 0.0155;
    for (const sx of [-1, 1]) {
      const lens = new THREE.SphereGeometry(1, 28, 18);
      lens.scale(lensW, lensH, 0.0016);
      lens.translate(sx * spacing, eyeY - 0.002, zFront);
      add('lens', 'lens', mergeFromThree([lens]));
      const ring = [];
      const N = 48;
      for (let i = 0; i <= N; i++) {
        const th = (i % N) * (TAU / N);
        ring.push({ c: [sx * spacing + lensW * 1.03 * Math.cos(th), eyeY - 0.002 + lensH * 1.05 * Math.sin(th), zFront], a: 0.0028, b: 0.0028 });
      }
      add('frame', 'frame', closedTube(ring, 8, (p) => [p[0] - sx * spacing, p[1] - eyeY, 0]));
      // temple arm hugging the head
      const pts = [];
      const M = 12;
      for (let i = 0; i < M; i++) {
        const f = i / (M - 1);
        const x = sx * lerp(spacing + lensW * 1.03, model.head.rx(0.5) * 1.0 + 0.004, Math.pow(f, 0.6));
        const y = eyeY + lerp(0.003, 0.004, f);
        const z = lerp(zFront, model.headZ - 0.01, f);
        const hz = zAt(x, y);
        pts.push({ c: [x, y, Math.min(z, hz - 0.0 + (1 - f) * 0.02)], a: 0.0022, b: 0.0032 });
      }
      add('temple', 'frame', tubeGeometry(pts, { radial: 8, ref: [0, 1, 0], capSteps: 2, capDepthStart: 0.003, capDepthEnd: 0.003 }));
    }
    const bridge = [];
    for (let i = 0; i < 8; i++) {
      const f = i / 7;
      bridge.push({ c: [lerp(-spacing + lensW * 1.03, spacing - lensW * 1.03, f), eyeY + 0.006 + 0.003 * Math.sin(f * Math.PI), zFront + 0.001], a: 0.0025, b: 0.0025 });
    }
    add('bridge', 'frame', tubeGeometry(bridge, { radial: 8, ref: [0, 1, 0], capSteps: 2, capDepthStart: 0.003, capDepthEnd: 0.003 }));
  } else if (key === 'watch') {
    const side = -1;
    const sn0 = 0.9;
    const sn1 = 0.985;
    const grow = (sn) => (o.armOff ? Math.max(0, o.armOff(sn)) : 0) + 0.0035;
    const samples = model.armSamples(side, 6, sn0, sn1, grow);
    const rows = tubeRows(samples, { radial: 28, ref: [0, 0, 1], capStart: 'none', capEnd: 'none' });
    add('band', 'strap', shellGeometry(rows, { thickness: 0.003, openStart: true, openEnd: true, uRepeat: 6, vScale: 1 / 0.05 }));
    const mid = samples[3];
    const face = new THREE.CylinderGeometry(0.0205, 0.0205, 0.009, 36);
    face.rotateZ(Math.PI / 2);
    face.translate(mid.c[0] - (mid.a + 0.0075), mid.c[1], mid.c[2]);
    add('case', 'frame', mergeFromThree([face]));
    const glass = new THREE.CylinderGeometry(0.0178, 0.0178, 0.0018, 36);
    glass.rotateZ(Math.PI / 2);
    glass.translate(mid.c[0] - (mid.a + 0.0125), mid.c[1], mid.c[2]);
    add('dial', 'dial', mergeFromThree([glass]));
  } else if (key === 'backpack' || key === 'crossbody' || key === 'messenger') {
    buildBag(model, key, add);
  }
  return parts;
}

const rbox = (w, h, d, r, cx, cy, cz, rotX = 0, rotZ = 0) => {
  const g = new RoundedBoxGeometry(w, h, d, 3, r);
  g.rotateX(rotX);
  g.rotateZ(rotZ);
  g.translate(cx, cy, cz);
  return g;
};

/** Bags hang from straps that clear the thickest garments (parametric, no cloth simulation). */
function buildBag(model, key, add) {
  const H = model.H;
  const ws = model.ws;
  const M = 0.062; // clearance over the body for thick outerwear
  const strapRows = (pts, w, t) => tubeGeometry(pts.map((c) => ({ c, a: w, b: t })), { radial: 8, ref: [0, 0, 1], capSteps: 2, capDepthStart: 0.003, capDepthEnd: 0.003 });
  const ts = (y) => model.torsoAt(y);
  if (key === 'backpack') {
    const yc = 0.655 * H;
    const t = ts(yc);
    const w = 0.3 * ws;
    const h = 0.4 * ws;
    const d = 0.15 * ws;
    const zc = t.cz - t.rz - 0.034 - d / 2;
    add('body', 'main', mergeFromThree([rbox(w, h, d, 0.04 * ws, 0, yc, zc)]));
    add('pocket', 'trim', mergeFromThree([rbox(w * 0.7, h * 0.38, 0.04 * ws, 0.016 * ws, 0, yc - h * 0.22, zc - d / 2 - 0.012 * ws)]));
    add('flap', 'main', mergeFromThree([rbox(w * 1.02, h * 0.3, d * 1.04, 0.035 * ws, 0, yc + h * 0.37, zc)]));
    add('zip', 'hardware', mergeFromThree([rbox(w * 0.35, 0.012 * ws, 0.012 * ws, 0.004, 0, yc + h * 0.2, zc - d / 2 - 0.014 * ws)]));
    for (const sx of [-1, 1]) {
      const sh = ts(0.795 * H);
      const xs = sx * Math.min(sh.rx * 0.62, 0.085 * ws + 0.03);
      const yTop = yc + h * 0.42;
      const yS = 0.82 * H + 0.012;
      const yFront = 0.66 * H;
      const zB = zc - d / 2;
      const zSh = sh.cz;
      const tf = ts(yFront);
      const pts = [
        [xs, yTop, zB + 0.01],
        [xs, lerp(yTop, yS, 0.45), zB + 0.02],
        [xs, yS - 0.02, lerp(zB, zSh, 0.55) - 0.01],
        [xs, yS, zSh - 0.005],
        [xs * 0.96, yS - 0.025, zSh + sh.rz * 0.55 + 0.012],
        [xs * 0.93, lerp(yS, yFront, 0.55), tf.cz + tf.rz + 0.058],
        [xs * 1.02, yFront - 0.03, tf.cz + tf.rz * 0.8 + 0.055],
        [xs * 1.55, yFront - 0.09, 0.0],
        [xs * 1.55, yc - h * 0.4, zB + 0.02],
      ];
      add('strap', 'strap', strapRows(pts, 0.012, 0.0045));
    }
  } else {
    const messenger = key === 'messenger';
    const yb = 0.5 * H;
    const hip = ts(yb);
    const w = (messenger ? 0.32 : 0.23) * ws;
    const h = (messenger ? 0.24 : 0.17) * ws;
    const d = (messenger ? 0.09 : 0.065) * ws;
    const side = 1; // bag on the avatar's left hip (+x), strap crosses the chest to the right shoulder
    const bx = side * (hip.rx + M * 0.55 + d * 0.55);
    const bz = hip.cz - 0.01;
    // body of the bag stands on its narrow side against the hip
    add('body', 'main', mergeFromThree([rbox(d, h, w, 0.022 * ws, bx, yb - 0.02, bz)]));
    add('flap', messenger ? 'main' : 'trim', mergeFromThree([rbox(d * 1.12, h * 0.45, w * 1.03, 0.02 * ws, bx + side * 0.004, yb - 0.02 + h * 0.3, bz)]));
    add('clasp', 'hardware', mergeFromThree([rbox(d * 0.4, 0.02 * ws, 0.028 * ws, 0.006, bx + side * d * 0.58, yb - 0.02 + h * 0.12, bz)]));
    const sh = ts(0.795 * H);
    const xSh = -side * Math.min(sh.rx * 0.6, 0.09 * ws + 0.03);
    const yS = 0.82 * H + 0.012;
    const yc = 0.66 * H;
    const tc = ts(yc);
    const frontPts = [
      [bx, yb - 0.02 + h * 0.5, bz + w * 0.4],
      [bx * 0.86, lerp(yb, yc, 0.35), hip.cz + hip.rz + 0.058],
      [lerp(bx, xSh, 0.55), lerp(yb, yc, 0.8), tc.cz + tc.rz + 0.062],
      [xSh * 1.02, yS - 0.05, sh.cz + sh.rz * 0.75 + 0.018],
      [xSh, yS, sh.cz - 0.002],
    ];
    const backPts = [
      [xSh, yS, sh.cz - 0.002],
      [xSh * 1.03, yS - 0.05, sh.cz - sh.rz * 0.75 - 0.02],
      [lerp(xSh, bx, 0.5), lerp(yc, yb, 0.5), tc.cz - tc.rz - 0.062],
      [bx * 0.9, yb + 0.02, hip.cz - hip.rz - 0.058],
      [bx, yb - 0.02 + h * 0.5, bz - w * 0.4],
    ];
    add('strap', 'strap', strapRows(frontPts, 0.011, 0.0042));
    add('strap', 'strap', strapRows(backPts, 0.011, 0.0042));
  }
}

