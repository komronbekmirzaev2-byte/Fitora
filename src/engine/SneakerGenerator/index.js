// Procedural footwear. Every model is made of separate, individually colourable parts
// (upper, toe, swoosh, heel, tongue, laces, eyelets, midsole, outsole, tread) wrapped around the real foot of the body model.
import * as THREE from 'three';
import { makeProfile, clamp, lerp, smoothstep, TAU } from '../../utils/math.js';
import { shellGeometry, tubeGeometry, tubeRows, mergeGeometries, buildGrid, gridToGeometry } from '../HumanGeometry/mesh.js';
import { limbSurface, limbPatch, limbLine, mergeFromThree, closedTube, MIN_GAP } from '../ClothingGenerator/kit.js';

export const SHOE_PARTS = ['upper', 'toe', 'swoosh', 'heel', 'tongue', 'laces', 'eyelets', 'midsole', 'outsole'];
export const SHOE_PART_LABELS = { upper: 'Upper Base', toe: 'Toe Box', swoosh: 'Swoosh Side', heel: 'Heel Counter', tongue: 'Tongue', laces: 'Laces', eyelets: 'Eyelets', midsole: 'Midsole', outsole: 'Outsole' };

const S = (o) => ({ toeLen: 0.1, tongue: 0.018, edge: 0.011, topEase: 0.0075, sideEase: 0.007, out: 0.005, laceFrom: 0.115, tread: 'flat', shaftEase: 0.009, upperFabric: 'leather', ...o });
export const SHOE_SPECS = {
  'lowtop': S({ label: 'Low-top Sneakers', family: 'Sneakers', collar: 0.104, mid: 0.017, eyelets: 6, swoosh: true, toeLen: 0.1, heelCounter: true, base: 'lowtop' }),
  'hightop': S({ label: 'High-top Sneakers', family: 'Sneakers', collar: 0.185, mid: 0.02, eyelets: 9, swoosh: true, toeLen: 0.1, heelCounter: true, tongue: 0.024, shaftEase: 0.0095, patch: true, base: 'hightop' }),
  'chunky': S({ label: 'Chunky Runners', family: 'Runners', collar: 0.118, mid: 0.036, out: 0.007, eyelets: 5, swoosh: true, toeLen: 0.12, edge: 0.015, topEase: 0.011, sideEase: 0.011, tongue: 0.028, tread: 'lugs', heelCounter: true, base: 'chunky' }),
  'basketball': S({ label: 'Basketball Shoes', family: 'Sport', collar: 0.15, mid: 0.026, out: 0.006, eyelets: 7, swoosh: true, toeLen: 0.09, heelCounter: true, strap: true, tongue: 0.022, shaftEase: 0.0105, tread: 'chevron', base: 'basketball' }),
  'running': S({ label: 'Running Shoes', family: 'Runners', collar: 0.112, mid: 0.03, out: 0.005, eyelets: 6, swoosh: true, toeLen: 0.1, heelCounter: true, pull: true, spring: 1.6, tread: 'chevron', upperFabric: 'mesh', base: 'running' }),
  'casual': S({ label: 'Casual Shoes', family: 'Casual', collar: 0.1, mid: 0.012, out: 0.004, eyelets: 5, swoosh: false, toeLen: 0.1, stripe: true, tongue: 0.014, base: 'casual', upperFabric: 'cotton' }),
  'boots': S({ label: 'Boots', family: 'Boots', collar: 0.235, mid: 0.018, out: 0.012, eyelets: 9, swoosh: false, toeLen: 0.1, shaftEase: 0.0135, tread: 'lugs', hooks: true, pull: true, tongue: 0.026, heelBlock: true, base: 'boots', upperFabric: 'leather' }),
  'trail': S({ label: 'Trail Shoes', family: 'Outdoor', collar: 0.128, mid: 0.026, out: 0.009, eyelets: 6, swoosh: true, toeLen: 0.12, edge: 0.013, tread: 'lugs', bumper: true, heelCounter: true, base: 'trail', upperFabric: 'nylon', shaftEase: 0.0105 }),
  // classic / casual leather shoes and insulated winter boots
  'oxford': S({ label: 'Classic Oxford Shoes', family: 'Classic', collar: 0.088, mid: 0.008, out: 0.007, eyelets: 5, swoosh: false, toeLen: 0.125, edge: 0.006, topEase: 0.005, sideEase: 0.005, tongue: 0.01, heelBlock: true, laceFrom: 0.13, base: 'oxford', upperFabric: 'leather', toeCap: true }),
  'loafer': S({ label: 'Loafers', family: 'Classic', collar: 0.08, mid: 0.008, out: 0.006, eyelets: 0, swoosh: false, toeLen: 0.12, edge: 0.006, topEase: 0.005, sideEase: 0.005, tongue: 0, heelBlock: true, base: 'loafer', upperFabric: 'suede', apron: true }),
  'winter-boots': S({ label: 'Winter Boots', family: 'Boots', collar: 0.25, mid: 0.026, out: 0.014, eyelets: 7, swoosh: false, toeLen: 0.105, edge: 0.016, topEase: 0.011, sideEase: 0.011, shaftEase: 0.019, tread: 'lugs', hooks: true, pull: true, tongue: 0.03, heelBlock: true, bumper: true, fur: true, base: 'winter-boots', upperFabric: 'suede' }),
  'base-slipper': S({ label: 'Base soles', family: 'Base', collar: 0.07, mid: 0.012, out: 0.004, eyelets: 0, swoosh: false, base: 'slipper', tongue: 0, upperFabric: 'cotton' }),
};
export const SHOE_KEYS = Object.keys(SHOE_SPECS).filter((k) => k !== 'base-slipper');

const FZ0 = -0.06;
const FZ1 = 0.215;

export function buildShoe(model, spec, side, o = {}) {
  const q = o.quality ?? 1;
  const s = model.s;
  const ws = model.ws;
  const fs = model.fs;
  const ft = model.ft;
  const parts = [];
  const add = (name, part, geometry) => parts.push({ name, part, geometry, role: part });
  // dress shoes are built on a last that narrows and lowers towards a rounded toe instead of following the toes
  const last = spec.family === 'Classic' ? 1 : 0;
  const toeTaper = (zf) => 1 - last * 0.15 * Math.pow(smoothstep(0.1, FZ1, zf), 1.5);
  const toeLower = (zf) => 1 - last * 0.1 * smoothstep(0.12, FZ1, zf);
  const aF = (zf) => model.footProfileA(clamp(zf, FZ0, FZ1)) * ws * toeTaper(zf);
  const bF = (zf) => model.footProfileB(clamp(zf, FZ0, FZ1)) * ws * toeLower(zf);
  const spring = (zf) => 0.007 * smoothstep(0.1, 0.21, zf) * s * (spec.spring || 1);
  const footTop = (zf) => ft + 2 * bF(zf) + 0.007 * smoothstep(0.1, 0.21, zf) * s;

  const out = spec.out;
  const mid = spec.mid;
  const lug = spec.tread === 'lugs' ? 0.004 : 0.003;
  const base0 = lug; // outsole bottom
  const hs = base0 + out + mid; // sole top
  const radial = Math.max(20, Math.round(36 * q));
  const NZ = Math.max(14, Math.round(26 * q));
  const zfs = [];
  for (let i = 0; i < NZ; i++) zfs.push(lerp(-0.066, 0.208, i / (NZ - 1)));

  // ----- soles
  const soleSamples = (yBottom, h, extra) =>
    zfs.map((zf) => ({ c: [0, yBottom + h / 2 + spring(zf) * (yBottom > 0.01 ? 0.9 : 1), zf * fs], a: aF(zf) + spec.edge + extra, b: h / 2, n: 4.2 }));
  const outsole = shellGeometry(tubeRows(soleSamples(base0, out, -0.002), { radial, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capDepthStart: 0.01, capDepthEnd: 0.008, capSteps: 4 }), { thickness: 0.002, openStart: false, openEnd: false, outward: undefined });
  const midsole = shellGeometry(tubeRows(soleSamples(base0 + out, mid, 0), { radial, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capDepthStart: 0.011, capDepthEnd: 0.009, capSteps: 4 }), { thickness: 0.002, openStart: false, openEnd: false });
  add('outsole', 'outsole', outsole);
  add('midsole', 'midsole', midsole);

  // tread lugs under the outsole
  if (spec.tread !== 'flat') {
    const boxes = [];
    const step = spec.tread === 'lugs' ? 0.021 : 0.016;
    for (let zf = -0.045; zf < 0.2; zf += step) {
      const w = aF(zf) + spec.edge - 0.006;
      const n = spec.tread === 'lugs' ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const cx = ((k + 0.5) / n - 0.5) * 2 * w * 0.86;
        const g = new THREE.BoxGeometry((2 * w * 0.86) / n - 0.004, lug, step * 0.55, 1, 1, 1);
        if (spec.tread === 'chevron') g.rotateY(cx > 0 ? 0.35 : -0.35);
        g.translate(cx, lug / 2 + 0.0004, zf * fs);
        boxes.push(g);
      }
    }
    boxes.forEach((g) => g.deleteAttribute('uv'));
    add('tread', 'outsole', mergeFromThree(boxes));
    boxes.forEach((g) => g.dispose());
  }

  // ----- upper (foot section)
  const eTop = spec.topEase;
  const uSamples = zfs.map((zf) => {
    const toeBox = smoothstep(0.1, 0.19, zf);
    const eSide = spec.sideEase + 0.003 * toeBox;
    const topY = footTop(zf) + eTop;
    const botY = hs - 0.003;
    const cy = (topY + botY) / 2 + spring(zf) * 0.25;
    return { c: [0, cy, zf * fs], a: aF(zf) + eSide + (zf < -0.03 ? 0.002 : 0), b: Math.max(0.004, (topY - botY) / 2), n: 2.5 };
  });
  const upperRows = tubeRows(uSamples, { radial, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capDepthStart: 0.012, capDepthEnd: 0.011, capSteps: 5 });
  const upper = shellGeometry(upperRows, { thickness: 0.0035, openStart: false, openEnd: false, uRepeat: 6, vScale: 1 / 0.12 });
  add('upper', 'upper', upper);
  const ls = limbSurface(uSamples, [0, 1, 0]);
  const thOut = side > 0 ? Math.PI : 0; // outer side of the foot
  const fAt = (zf) => clamp((zf - zfs[0]) / (zfs[zfs.length - 1] - zfs[0]), 0, 1);

  // toe cap
  {
    const z0 = 0.2 - spec.toeLen;
    const g = limbPatch(ls, 0, TAU, fAt(z0), fAt(0.206), 0.0028, 0.0035, 28, 8);
    // wrap-around band: re-use patch rows but close the ring
    add('toe', 'toe', buildBand(uSamples, fAt(z0), fAt(0.205), 0.0025, 0.0035, radial));
    g.dispose();
  }
  // heel counter
  if (spec.heelCounter) {
    add('heel', 'heel', buildBand(uSamples, fAt(-0.066), fAt(-0.006), 0.0026, 0.0035, radial, { upperOnly: true }));
  }

  // ----- shaft (ankle collar)
  const yCol = spec.collar * Math.pow(s, 0.8);
  const nS = 12;
  const eS = spec.shaftEase;
  const shaftSamples = [];
  const y0 = hs + 0.012;
  for (let i = 0; i < nS; i++) {
    const f = i / (nS - 1);
    const y = lerp(y0, yCol, f);
    const l = model.legAtY(y);
    const e = eS + 0.0025 + 0.0035 * smoothstep(0.7, 1, f) + 0.006 * (spec.family === 'Boots' ? 0.4 * f : 0);
    shaftSamples.push({ c: [0, y, l.z], a: l.a + e, b: l.b + e + 0.002, n: 2.3 });
  }
  const shaftRows = tubeRows(shaftSamples, { radial: Math.max(24, Math.round(40 * q)), ref: [0, 0, 1], capStart: 'none', capEnd: 'none' });
  add('shaft', 'upper', shellGeometry(shaftRows, { thickness: 0.0042, openStart: true, openEnd: true, uRepeat: 6, vScale: 1 / 0.12 }));
  // padded collar roll
  {
    const last = shaftSamples[nS - 1];
    const sm = [];
    const N = 64;
    for (let i = 0; i <= N; i++) {
      const th = (i % N) * (TAU / N);
      const r = spec.fur ? 0.0105 : 0.0085;
      sm.push({ c: [(last.a - (spec.fur ? 0.002 : 0)) * Math.cos(th), last.c[1] + (spec.fur ? 0.004 : 0), last.c[2] + (last.b - (spec.fur ? 0.002 : 0)) * Math.sin(th)], a: r, b: r });
    }
    // winter boots: a shearling cuff instead of a padded roll
    if (spec.fur) parts.push({ name: 'fur-cuff', part: 'fur', geometry: closedTube(sm, 12, (p) => [p[0], 0, p[2] - last.c[2]]), role: 'fur' });
    else add('collar-roll', 'upper', closedTube(sm, 10, (p) => [p[0], 0, p[2] - last.c[2]]));
  }
  if (spec.strap) {
    const yy = yCol - 0.03;
    const l = model.legAtY(yy);
    const sm = [];
    const N = 64;
    for (let i = 0; i <= N; i++) {
      const th = (i % N) * (TAU / N);
      const e = eS + 0.0025 + 0.0035 * 0.5 + 0.0045;
      sm.push({ c: [(l.a + e) * Math.cos(th), yy, l.z + (l.b + e + 0.002) * Math.sin(th)], a: 0.011, b: 0.0042 });
    }
    // flat strap: wide in y, thin radially
    const rows = [];
    const samples = [];
    for (let i = 0; i <= N; i++) {
      const th = (i % N) * (TAU / N);
      const e = eS + 0.0025 + 0.0035 * 0.5 + 0.0055;
      samples.push({ c: [(l.a + e) * Math.cos(th), yy, l.z + (l.b + e + 0.002) * Math.sin(th)], a: 0.0042, b: 0.012 });
    }
    add('strap', 'swoosh', ringBand(model, yy, l, eS + 0.0025 + 0.0035 * 0.5 + 0.003, 0.026, 0.0045));
  }

  // ----- tongue
  if (spec.tongue > 0) {
    const pts = [];
    const N = 10;
    const zA = 0.1;
    const l1 = model.legAtY(yCol);
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const zf = lerp(zA, 0.012, Math.pow(f, 0.9));
      const y = lerp(footTop(zA) + eTop + 0.002, yCol + spec.tongue * 0.35, f);
      const zFront = lerp(zA * fs, l1.z + l1.b + eS * 0.55, Math.pow(f, 0.8)) + 0.003 * Math.sin(f * Math.PI);
      pts.push({ c: [0, y, zFront], a: lerp(0.02, 0.0265, f) * ws, b: 0.0036, n: 3.4 });
    }
    add('tongue', 'tongue', tubeGeometry(pts, { radial: 16, ref: [0, 0, 1], capStart: 'round', capEnd: 'round', capSteps: 3, capDepthStart: 0.004, capDepthEnd: 0.006 }));
  }

  // ----- lacing: eyelets + criss-cross laces along the front line
  if (spec.eyelets > 0) {
    const front = [];
    const zStart = 0.118 - 0.0;
    const zEnd = 0.03;
    for (let i = 0; i <= 14; i++) {
      const zf = lerp(zStart, zEnd, i / 14);
      const sm = uSamples[Math.round(fAt(zf) * (uSamples.length - 1))];
      front.push([0, sm.c[1] + sm.b + 0.0, zf * fs]);
    }
    const l1 = model.legAtY(yCol - 0.02);
    const nShaft = 8;
    for (let i = 1; i <= nShaft; i++) {
      const y = lerp(front[front.length - 1][1], yCol - 0.022, i / nShaft);
      const l = model.legAtY(y);
      front.push([0, y, l.z + l.b + eS + 0.0025 + 0.0035 * smoothstep(0.7, 1, (y - y0) / (yCol - y0)) + 0.0042 + 0.002]);
    }
    // arc-length parametrisation
    const lens = [0];
    for (let i = 1; i < front.length; i++) lens.push(lens[i - 1] + Math.hypot(front[i][0] - front[i - 1][0], front[i][1] - front[i - 1][1], front[i][2] - front[i - 1][2]));
    const at = (d) => {
      const dd = clamp(d, 0, lens[lens.length - 1]);
      let i = 1;
      while (i < lens.length - 1 && lens[i] < dd) i++;
      const k = (dd - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
      const a = front[i - 1];
      const b = front[i];
      const p = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      return { p, t };
    };
    const total = lens[lens.length - 1];
    const n = spec.eyelets;
    const rowsPts = [];
    const eyelets = [];
    const w = 0.0155 * ws;
    for (let i = 0; i < n; i++) {
      const { p, t } = at(lerp(0.01, total - 0.02, i / (n - 1 || 1)));
      // normal of the surface: perpendicular to tangent in the sagittal plane, pointing up/forward
      const nrm = new THREE.Vector3(0, t.z, -t.y).normalize();
      if (nrm.y + nrm.z < 0) nrm.negate();
      const pair = [];
      for (const sx of [-1, 1]) {
        const x = sx * w;
        // sink onto the curved upper: lower slightly with distance from centre line
        const pp = new THREE.Vector3(x, p[1] - 0.0021 - (i < n - 2 ? 0.0035 : 0), p[2]).addScaledVector(nrm, 0.0008);
        pair.push(pp.toArray());
        const tor = new THREE.TorusGeometry(0.0044, 0.0016, 8, 16);
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm.clone().add(new THREE.Vector3(-sx * 0.25, 0, 0)).normalize());
        tor.applyQuaternion(quat);
        tor.translate(pp.x, pp.y, pp.z);
        tor.deleteAttribute('uv');
        eyelets.push(tor);
      }
      rowsPts.push({ pair, nrm });
    }
    add('eyelets', 'eyelets', mergeFromThree(eyelets));
    eyelets.forEach((g) => g.dispose());
    // laces
    const laceGeos = [];
    const lace = (a, b, lift) => {
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      mid[1] += lift.y;
      mid[2] += lift.z;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)]);
      const sm = [];
      for (let i = 0; i < 6; i++) {
        const p = curve.getPointAt(i / 5);
        sm.push({ c: [p.x, p.y, p.z], a: 0.0021, b: 0.0016, n: 2.2 });
      }
      return tubeGeometry(sm, { radial: 6, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capSteps: 2, capDepthStart: 0.0016, capDepthEnd: 0.0016 });
    };
    for (let i = 0; i < rowsPts.length - 1; i++) {
      const A = rowsPts[i];
      const B = rowsPts[i + 1];
      const lift = { y: 0.0034 * A.nrm.y, z: 0.0034 * A.nrm.z };
      laceGeos.push(lace(A.pair[0], B.pair[1], lift), lace(A.pair[1], B.pair[0], lift));
    }
    // bow
    const top = rowsPts[rowsPts.length - 1];
    for (const sx of [-1, 1]) {
      const a = top.pair[sx < 0 ? 0 : 1];
      const b = [a[0] + sx * 0.03, a[1] - 0.012, a[2] + 0.006];
      const c = [a[0] + sx * 0.012, a[1] - 0.03, a[2] + 0.006];
      const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c), new THREE.Vector3(a[0] + sx * 0.003, a[1] - 0.008, a[2] + 0.005)], false);
      const sm = [];
      for (let i = 0; i < 10; i++) {
        const p = cv.getPointAt(i / 9);
        sm.push({ c: [p.x, p.y, p.z + 0.003], a: 0.0022, b: 0.0016, n: 2.2 });
      }
      laceGeos.push(tubeGeometry(sm, { radial: 6, ref: [0, 0, 1], capSteps: 2, capDepthStart: 0.0016, capDepthEnd: 0.0016 }));
    }
    add('laces', 'laces', mergeFromThree(laceGeos));
    laceGeos.forEach((g) => g.dispose());
  }

  // ----- side panel (swoosh)
  if (spec.swoosh) {
    const pts = [];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const zf = lerp(-0.02, 0.135, t);
      // sweeping curve: starts low near the heel, rises to the midfoot, curls toward the laces
      const phi = lerp(-0.2, 0.62, Math.pow(smoothstep(0, 1, t), 1.1)) - 0.16 * Math.sin(t * Math.PI);
      const th = side > 0 ? Math.PI - phi : phi;
      pts.push({ c: ls.pos(fAt(zf), th, 0.0036), a: lerp(0.0045, 0.0085, Math.sin(t * Math.PI * 0.85)) + 0.001, b: 0.0026, n: 2.6 });
    }
    // orient with the surface normal: tube frame uses ref up, flat strip lies on the side wall
    add('swoosh', 'swoosh', tubeGeometry(pts, { radial: 10, ref: [0, 1, 0], capSteps: 3, capDepthStart: 0.004, capDepthEnd: 0.008 }));
  }
  if (spec.patch) {
    const c = ls.pos(fAt(-0.012), thOut + (side > 0 ? -0.28 : 0.28), 0.004);
    const disc = new THREE.CylinderGeometry(0.018, 0.018, 0.0045, 24);
    disc.rotateZ(Math.PI / 2);
    disc.translate(c[0], c[1] + 0.012, c[2]);
    add('ankle-patch', 'swoosh', mergeFromThree([disc]));
  }
  if (spec.stripe) {
    // vulcanised foxing stripe along the midsole edge
    const sm = zfs.map((zf) => ({ c: [0, hs - 0.0015 + spring(zf) * 0.3, zf * fs], a: aF(zf) + spec.edge + 0.0006, b: 0.0042, n: 4 }));
    add('stripe', 'swoosh', shellGeometry(tubeRows(sm, { radial, ref: [0, 1, 0], capStart: 'round', capEnd: 'round', capDepthStart: 0.004, capDepthEnd: 0.004, capSteps: 3 }), { thickness: 0.0015, openStart: false, openEnd: false }));
  }
  if (spec.bumper) {
    add('bumper', 'toe', buildBand(uSamples, fAt(0.17), fAt(0.207), 0.0042, 0.004, radial));
  }
  if (spec.pull) {
    const l = model.legAtY(yCol);
    const e = eS + 0.0025 + 0.0035;
    const cv = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, yCol - 0.012, l.z - l.b - e - 0.003),
      new THREE.Vector3(0, yCol + 0.014, l.z - l.b - e - 0.012),
      new THREE.Vector3(0, yCol + 0.028, l.z - l.b - e - 0.004),
      new THREE.Vector3(0, yCol + 0.012, l.z - l.b - e + 0.0),
    ]);
    const sm = [];
    for (let i = 0; i < 10; i++) {
      const p = cv.getPointAt(i / 9);
      sm.push({ c: [p.x, p.y, p.z], a: 0.0075, b: 0.0025, n: 3 });
    }
    add('pull-tab', 'heel', tubeGeometry(sm, { radial: 10, ref: [0, 0, 1], capSteps: 2, capDepthStart: 0.003, capDepthEnd: 0.003 }));
  }
  if (spec.heelBlock) {
    const sm = [];
    for (let i = 0; i < 8; i++) {
      const zf = lerp(-0.064, 0.0, i / 7);
      sm.push({ c: [0, base0 + out + mid + 0.0, zf * fs], a: aF(zf) + spec.edge - 0.002, b: 0.008, n: 4 });
    }
    // slightly taller heel stack is implied by a heel band
  }

  // ----- socks: low shoes leave the ankle visible; a thin knit sock hugs it instead of bare skin
  if (spec.collar < 0.15 && spec.base !== 'slipper') {
    const ys = hs + 0.01;
    const ye = Math.max(yCol + 0.05, (model.y.ankle || 0.08) + 0.06);
    const sm = [];
    for (let i = 0; i < 10; i++) {
      const y = lerp(ys, ye, i / 9);
      const l = model.legAtY(y);
      sm.push({ c: [0, y, l.z], a: l.a + 0.0022, b: l.b + 0.0028, n: 2.2 });
    }
    parts.push({ name: 'sock', part: 'sock', geometry: shellGeometry(tubeRows(sm, { radial: Math.max(20, Math.round(32 * q)), ref: [0, 0, 1], capStart: 'none', capEnd: 'none' }), { thickness: 0.0015, openStart: true, openEnd: true, uRepeat: 4, vScale: 1 / 0.08 }), role: 'sock' });
  }

  // ----- place in the world
  const yaw = model.footYaw ? model.footYaw(side) : side * 0.12;
  const origin = model.legCurve(side).getPointAt(1);
  const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(origin.x, 0, origin.z);
  parts.forEach((p) => {
    // mirror lateral coordinates for the left foot (everything above is authored for +x = outer on the right foot)
    p.geometry.applyMatrix4(M);
    p.geometry.computeBoundingSphere();
    p.geometry.computeBoundingBox();
  });
  return parts;
}

function buildBand(uSamples, f0, f1, extra, thick, radial, opt = {}) {
  const i0 = Math.max(0, Math.floor(f0 * (uSamples.length - 1)));
  const i1 = Math.min(uSamples.length - 1, Math.ceil(f1 * (uSamples.length - 1)));
  const sub = [];
  for (let i = i0; i <= i1; i++) sub.push({ ...uSamples[i], a: uSamples[i].a + extra, b: uSamples[i].b + extra });
  if (sub.length < 3) sub.push({ ...sub[sub.length - 1] }, { ...sub[sub.length - 1] });
  const rows = tubeRows(sub, { radial, ref: [0, 1, 0], capStart: i0 === 0 ? 'round' : 'none', capEnd: i1 === uSamples.length - 1 ? 'round' : 'none', capDepthStart: 0.012 + extra, capDepthEnd: 0.011 + extra, capSteps: 5 });
  return shellGeometry(rows, { thickness: thick, openStart: i0 !== 0, openEnd: i1 !== uSamples.length - 1, uRepeat: 6, vScale: 1 / 0.12 });
}

function ringBand(model, y, l, extra, height, thick) {
  const N = 6;
  const samples = [];
  for (let i = 0; i < N; i++) {
    const yy = lerp(y - height / 2, y + height / 2, i / (N - 1));
    const ll = model.legAtY(yy);
    samples.push({ c: [0, yy, ll.z], a: ll.a + extra + 0.0035, b: ll.b + extra + 0.0055, n: 2.3 });
  }
  const rows = tubeRows(samples, { radial: 40, ref: [0, 0, 1], capStart: 'none', capEnd: 'none' });
  return shellGeometry(rows, { thickness: thick, openStart: true, openEnd: true, uRepeat: 4, vScale: 20 });
}

/** Shaft outer offset beyond the leg for pants that slide over the shoe. y in world metres, −1 when no shoe covers y. */
export function shoeLegOffset(model, spec) {
  const s = model.s;
  const yCol = spec.collar * Math.pow(s, 0.8);
  const hs = (spec.tread === 'lugs' ? 0.004 : 0.003) + spec.out + spec.mid;
  return (y) => {
    if (y > yCol + (spec.fur ? 0.02 : 0.012) || y < hs) return -1;
    const f = clamp((y - (hs + 0.012)) / (yCol - hs - 0.012), 0, 1);
    // trousers worn over a shearling cuff have to clear the fur as well
    const fur = spec.fur ? 0.006 * smoothstep(yCol - 0.03, yCol - 0.005, y) : 0;
    return spec.shaftEase + 0.0025 + 0.0035 * smoothstep(0.7, 1, f) + 0.002 + 0.0085 + 0.003 + fur;
  };
}
