// Procedural tops: T-shirts, hoodies, sweaters and jackets. Each type is a *spec* interpreted by buildTop().
import * as THREE from 'three';
import { makeProfile, clamp, lerp, smoothstep, TAU } from '../../utils/math.js';
import { shellGeometry, tubeGeometry, tubeRows } from '../HumanGeometry/mesh.js';
import {
  SIZE_MUL, MIN_GAP, createTorsoSurface, buildTorsoShell, buildLimbShell, buildPatch, lineOnSurface, rectStitch,
  ringTubeGeometry, buttonsGeometry, boxGeometry, buildNeckRing, neckRollGeometry, mergeFromThree, closedTube,
} from './kit.js';

const T = (o) => ({ slot: 'inner', fabric: 'cotton', thick: 0.0035, backDrop: 0, neck: 'crew', sleeve: null, hemBand: null, features: [], ...o });

export const TOP_SPECS = {
  'tshirt-regular': T({ label: 'Regular T-Shirt', family: 'T-Shirts', hem: 0.505, ease: [0.014, 0.012, 0.014, 0.01], sleeve: { end: 0.34, ease: [0.006, 0.009, 0.011] }, backDrop: 0.012 }),
  'tshirt-oversize': T({ label: 'Oversize T-Shirt', family: 'T-Shirts', hem: 0.47, thick: 0.004, ease: [0.05, 0.05, 0.05, 0.034], sleeve: { end: 0.5, ease: [0.034, 0.05, 0.058] }, backDrop: 0.03 }),
  'tshirt-slim': T({ label: 'Slim Fit T-Shirt', family: 'T-Shirts', hem: 0.535, thick: 0.003, ease: [0.004, 0.003, 0.005, 0.004], sleeve: { end: 0.3, ease: [0.004, 0.005, 0.006] } }),
  'tshirt-long': T({ label: 'Long T-Shirt', family: 'T-Shirts', hem: 0.395, ease: [0.024, 0.017, 0.015, 0.011], sleeve: { end: 0.42, ease: [0.012, 0.017, 0.02] }, backDrop: 0.03 }),
  'tshirt-printed': T({ label: 'Printed T-Shirt', family: 'T-Shirts', hem: 0.5, ease: [0.018, 0.015, 0.018, 0.012], sleeve: { end: 0.36, ease: [0.012, 0.017, 0.02] }, features: ['print'], backDrop: 0.015 }),
  'shirt': T({ label: 'Button Shirt', family: 'Shirts', hem: 0.455, thick: 0.0028, ease: [0.02, 0.015, 0.019, 0.013], neck: 'shirt', sleeve: { end: 1, ease: [0.012, 0.016, 0.014], cuff: { len: 0.07, ease: 0.003 } }, backDrop: 0.05, features: ['buttons', 'chestPocket'] }),
  'hoodie-classic': T({ label: 'Classic Hoodie', family: 'Hoodies', slot: 'mid', thick: 0.007, hem: 0.5, ease: [0.03, 0.03, 0.035, 0.027], neck: 'hood', hemBand: { h: 0.06, ease: 0.014 }, sleeve: { end: 1, ease: [0.027, 0.027, 0.02], cuff: { len: 0.12, ease: 0.008 } }, features: ['kangaroo', 'cords'] }),
  'hoodie-oversize': T({ label: 'Oversize Hoodie', family: 'Hoodies', slot: 'mid', thick: 0.008, hem: 0.44, ease: [0.06, 0.062, 0.062, 0.04], neck: 'hood', hemBand: { h: 0.06, ease: 0.022 }, sleeve: { end: 1, ease: [0.036, 0.04, 0.032], cuff: { len: 0.11, ease: 0.012 } }, features: ['kangaroo', 'cords'], backDrop: 0.02 }),
  'hoodie-zip': T({ label: 'Zip Hoodie', family: 'Hoodies', slot: 'mid', thick: 0.007, hem: 0.5, ease: [0.032, 0.032, 0.036, 0.028], neck: 'hood', hemBand: { h: 0.06, ease: 0.015 }, sleeve: { end: 1, ease: [0.028, 0.028, 0.02], cuff: { len: 0.12, ease: 0.008 } }, features: ['zipper', 'sidePockets', 'cords'] }),
  'sweatshirt': T({ label: 'Sweatshirt', family: 'Sweatshirts', slot: 'mid', thick: 0.006, hem: 0.5, ease: [0.03, 0.029, 0.033, 0.025], neck: 'crewRib', hemBand: { h: 0.06, ease: 0.012 }, sleeve: { end: 1, ease: [0.025, 0.026, 0.019], cuff: { len: 0.1, ease: 0.007 } } }),
  'sweater': T({ label: 'Knit Sweater', family: 'Sweaters', slot: 'mid', fabric: 'wool', thick: 0.009, hem: 0.5, ease: [0.027, 0.026, 0.03, 0.023], neck: 'crewRib', hemBand: { h: 0.07, ease: 0.012 }, sleeve: { end: 1, ease: [0.024, 0.025, 0.018], cuff: { len: 0.1, ease: 0.006 } } }),
  'puffer': T({ label: 'Puffer Jacket', family: 'Jackets', slot: 'outer', fabric: 'nylon', thick: 0.012, hem: 0.455, ease: [0.062, 0.062, 0.066, 0.05], neck: 'stand', baffle: { pitch: 0.075, amp: 0.016 }, hemBand: { h: 0.035, ease: 0.032 }, sleeve: { end: 1, ease: [0.05, 0.052, 0.04], cuff: { len: 0.07, ease: 0.014 }, baffle: true }, features: ['zipper', 'sidePockets'] }),
  'bomber': T({ label: 'Bomber Jacket', family: 'Jackets', slot: 'outer', fabric: 'nylon', thick: 0.005, hem: 0.535, ease: [0.012, 0.038, 0.042, 0.032], neck: 'crewRib', hemBand: { h: 0.075, ease: 0.008 }, sleeve: { end: 1, ease: [0.032, 0.034, 0.02], cuff: { len: 0.1, ease: 0.006 } }, features: ['zipper', 'sidePockets'] }),
  'leather-jacket': T({ label: 'Leather Jacket', family: 'Jackets', slot: 'outer', fabric: 'leather', thick: 0.005, hem: 0.51, ease: [0.022, 0.019, 0.026, 0.02], neck: 'lapel', hemBand: { h: 0.045, ease: 0.014 }, sleeve: { end: 1, ease: [0.02, 0.019, 0.014], cuff: { len: 0.05, ease: 0.007 } }, features: ['zipper', 'sidePockets', 'chestPocket'] }),
  'denim-jacket': T({ label: 'Denim Jacket', family: 'Jackets', slot: 'outer', fabric: 'denim', thick: 0.0045, hem: 0.525, ease: [0.028, 0.026, 0.03, 0.024], neck: 'lapel', hemBand: { h: 0.04, ease: 0.016 }, sleeve: { end: 1, ease: [0.024, 0.026, 0.016], cuff: { len: 0.06, ease: 0.006 } }, features: ['buttons', 'chestPocket2', 'stitch'], stitchColor: '#d9a44e' }),
  'windbreaker': T({ label: 'Windbreaker', family: 'Jackets', slot: 'outer', fabric: 'nylon', thick: 0.003, hem: 0.49, ease: [0.046, 0.046, 0.052, 0.038], neck: 'hood', hemBand: { h: 0.03, ease: 0.022 }, sleeve: { end: 1, ease: [0.037, 0.042, 0.03], cuff: { len: 0.05, ease: 0.008 } }, features: ['zipper', 'sidePockets', 'cords'] }),
  'winter-jacket': T({ label: 'Winter Jacket', family: 'Jackets', slot: 'outer', fabric: 'nylon', thick: 0.014, hem: 0.39, ease: [0.07, 0.07, 0.076, 0.058], neck: 'hood', baffle: { pitch: 0.1, amp: 0.02 }, hemBand: { h: 0.03, ease: 0.05 }, sleeve: { end: 1, ease: [0.056, 0.058, 0.046], cuff: { len: 0.08, ease: 0.014 }, baffle: true }, features: ['zipper', 'sidePockets'], fur: true, backDrop: 0.03 }),
  'base-tank': T({ label: 'Base tank', family: 'Base', slot: 'base', thick: 0.002, hem: 0.525, ease: [0.003, 0.003, 0.006, 0.011], neck: 'scoop', fabric: 'cotton' }),
};
export const TOP_KEYS = Object.keys(TOP_SPECS).filter((k) => k !== 'base-tank');

function pchipOver(pairs) {
  const sorted = pairs.slice().sort((a, b) => a[0] - b[0]);
  const xs = [];
  const ys = [];
  sorted.forEach(([x, y]) => {
    if (xs.length && x - xs[xs.length - 1] < 1e-4) x = xs[xs.length - 1] + 1e-4;
    xs.push(x);
    ys.push(y);
  });
  return makeProfile(xs, ys);
}

/**
 * @param model body model  @param spec top spec  @param o {size, under, tile, quality, hideNeck, printAspect}
 * returns { parts:[{name, geometry, role}], torsoOff(y), armOff(sn), hooded }
 */
export function buildTop(model, spec, o) {
  const H = model.H;
  const q = o.quality ?? 1;
  const sm = SIZE_MUL[o.size] ?? 1;
  const tile = o.tile;
  const thick = spec.thick;
  const floor = thick + MIN_GAP;
  const under = o.under || {};
  const parts = [];
  const add = (name, geometry, role = 'main') => parts.push({ name, geometry, role });

  const yHem = spec.hem * H;
  const yShoulder = 0.8 * H;
  const yChest = 0.725 * H;
  const yWaist = 0.615 * H;
  const neckBase = 0.848 * H;

  // ---------- own ease profile along height
  const e = spec.ease.map((v) => Math.max(v * sm, floor + 0.0005));
  const knots = [[yHem, e[0]], [yWaist, e[1]], [yChest, e[2]], [yShoulder, e[3]], [0.86 * H, e[3]]];
  if (spec.hemBand) {
    const hb = spec.hemBand;
    knots.length = 0;
    const snug = Math.max(hb.ease, floor + 0.0005);
    knots.push([yHem, snug], [yHem + hb.h, snug], [yHem + hb.h + 0.09, e[1]], [yChest, e[2]], [yShoulder, e[3]], [0.86 * H, e[3]]);
  }
  const easeAt = pchipOver(knots);
  const baffle = spec.baffle;
  const bump = (y) => {
    if (!baffle) return 0;
    const ph = (y - yHem) / baffle.pitch;
    const c = 0.5 - 0.5 * Math.cos(TAU * ph);
    return baffle.amp * Math.pow(c, 0.7);
  };
  const foldAmp = (y, th) => {
    // soft drape folds, only on loose garments
    const loose = clamp((e[0] - 0.025) / 0.05, 0, 1);
    if (loose <= 0 || baffle) return 0;
    const w = smoothstep(yHem + 0.22, yHem, y) * 0.6 + smoothstep(yChest - 0.05, yChest - 0.14, y) * 0 + 0.0;
    const side = Math.pow(0.5 + 0.5 * Math.sin(3 * th + 11 * y), 2);
    return 0.006 * loose * w * side;
  };

  const legFloor = (y) => {
    if (y >= model.y.crotch + 0.01) return 0;
    const l = model.legAtY(y);
    const t = model.torsoAt(clamp(y, 0.385 * H, 0.86 * H));
    return Math.max(0, l.x + l.a + 0.005 + thick - t.rx);
  };
  const neckFloor = (y) => {
    if (y < 0.82 * H) return 0;
    const n = model.neckAt(clamp(y, 0.835 * H, 0.9 * H));
    const t = model.torsoAt(clamp(y, 0.385 * H, 0.86 * H));
    return Math.max(0, n.a + 0.004 + thick - t.rx, n.b + Math.abs(n.cz - t.cz) + 0.004 + thick - t.rz);
  };
  const underAt = (y) => (under.torso ? under.torso(y) : null);

  const offset = (y, th) => {
    const base = easeAt(y) + bump(y) + foldAmp(y, th);
    const f = Math.max(floor, legFloor(y), neckFloor(y));
    let dx = Math.max(base, f);
    let dz = Math.max(base * 0.96, f);
    const u = underAt(y);
    if (u) {
      dx = Math.max(dx, u[0] + floor);
      dz = Math.max(dz, u[1] + floor);
    }
    return [dx, dz];
  };

  const surf = createTorsoSurface(model, offset);

  // ---------- neckline / hem curves
  const scoop = { crew: 0.03, crewRib: 0.012, stand: 0.0, hood: 0.006, shirt: 0.0, lapel: 0.0, v: 0.07, scoop: 0.06 }[spec.neck] ?? 0.012;
  const topY = (th) => {
    const s = Math.sin(th);
    const front = Math.max(0, s);
    return neckBase - scoop * Math.pow(front, 1.6) + (spec.neck === 'stand' ? 0.004 : 0);
  };
  const hemY = (th) => {
    const s = Math.sin(th);
    const back = Math.max(0, -s);
    const side = 1 - Math.abs(s);
    return yHem - spec.backDrop * Math.pow(back, 1.5) + 0.018 * side * (spec.backDrop > 0.02 ? 1 : 0);
  };

  const radial = Math.max(32, Math.round(76 * q));
  const nv = Math.max(24, Math.round(((neckBase - yHem + spec.backDrop) / 0.012) * (0.55 + 0.45 * q)));
  const torso = buildTorsoShell(model, { surf, hem: hemY, top: topY, thick, tile, radial, nv, midY: yWaist });
  add('torso', torso, 'main');

  // hem rib band (sits just outside the body shell)
  if (spec.hemBand) {
    const hb = spec.hemBand;
    const surfBand = createTorsoSurface(model, (y, th) => {
      const [dx, dz] = offset(y, th);
      return [dx + 0.0028, dz + 0.0028];
    });
    const band = buildTorsoShell(model, {
      surf: surfBand,
      hem: (th) => hemY(th) - 0.001,
      top: (th) => hemY(th) + hb.h,
      thick: Math.max(0.003, thick * 0.7),
      tile: tile * 0.7,
      radial,
      nv: 7,
      midY: yHem,
    });
    add('hemband', band, 'rib');
  }

  // ---------- sleeves
  const sl = spec.sleeve;
  const armOffs = [];
  let armOff = () => -1;
  if (sl) {
    const sEnd = sl.end;
    const cuff = sl.cuff;
    const easeSl = makeProfile([0, sEnd * 0.5, sEnd], sl.ease.map((v) => Math.max(v * sm, floor + 0.0005)));
    const growBase = (sn) => {
      let g = easeSl(sn);
      if (cuff) {
        const cs = sEnd - cuff.len;
        const k = smoothstep(cs - 0.1, cs + 0.02, sn);
        g = lerp(g, Math.max(cuff.ease, floor + 0.0005) + 0.0, k);
      }
      if (sl.baffle && baffle) {
        const ph = sn / 0.17;
        g += baffle.amp * 0.9 * Math.pow(0.5 - 0.5 * Math.cos(TAU * ph), 0.7) * smoothstep(0.02, 0.1, sn) * (1 - smoothstep(sEnd - cuff.len - 0.05, sEnd - cuff.len, sn));
      }
      return g;
    };
    const grow = (sn) => {
      let g = growBase(sn);
      const u = under.arm ? under.arm(sn) : -1;
      if (u >= 0) g = Math.max(g, u + floor);
      return Math.max(g, floor);
    };
    armOff = (sn) => (sn <= sEnd ? grow(sn) : -1);
    const N = Math.max(14, Math.round(sEnd * 40 * (0.6 + 0.4 * q)) + 6);
    for (const side of [-1, 1]) {
      const samples = model.armSamples(side, N, 0, sEnd, (sn) => grow(sn));
      const modFn = (k, th) => {
        if (spec.fabric === 'leather' || spec.fabric === 'nylon' && baffle) return 1;
        const sn = k * sEnd;
        const elbow = Math.exp(-Math.pow((sn - 0.54) / 0.07, 2));
        const loose = clamp((sl.ease[1] - 0.02) / 0.04, 0, 1);
        return 1 + 0.07 * elbow * loose * Math.pow(0.5 + 0.5 * Math.sin(th * 2 + 0.6), 2) * Math.max(0, Math.sin(th + 0.3) * -0.2 + 0.8);
      };
      const g = buildLimbShell(samples, {
        thick,
        tile,
        radial: Math.max(20, Math.round(36 * q)),
        capStart: 'round',
        capDepthStart: 0.05 + grow(0),
        mod: modFn,
      });
      add(side < 0 ? 'sleeveL' : 'sleeveR', g, 'main');
      if (cuff) {
        const cs = sEnd - cuff.len;
        const cs2 = model.armSamples(side, 8, cs, sEnd, (sn) => grow(sn) + 0.0028);
        const cg = buildLimbShell(cs2, { thick: Math.max(0.0035, thick * 0.7), tile: tile * 0.7, radial: Math.max(20, Math.round(36 * q)), capStart: 'none' });
        add(side < 0 ? 'cuffL' : 'cuffR', cg, 'rib');
      }
    }
  }

  // ---------- neck
  const skipNeck = o.hideNeck;
  const nOff = 0.0105 + thick * 0.5;
  const pushRing = (y0, y1, extra, flare, h) => {
    const g = buildNeckRing(model, { y0, y1, extra, flare, thick: Math.max(0.0035, thick * 0.65), tile: tile * 0.6, radial: Math.max(28, Math.round(44 * q)) });
    add('collar', g, 'rib');
    add('collar-roll', neckRollGeometry(model, y1, extra + flare, Math.max(0.0042, thick * 0.55)), 'rib');
  };
  let hooded = false;
  if (!skipNeck) {
    switch (spec.neck) {
      case 'crew': {
        // flat rib binding along the (lowered) neckline instead of a standing collar ring, so tees do not look like turtlenecks
        const pts = [];
        for (let i = 0; i <= 56; i++) {
          const th = (i / 56) * TAU;
          pts.push([th, topY(th)]);
        }
        add('collar', lineOnSurface(surf, pts, 0.0058, 0.0012, true), 'rib');
        break;
      }
      case 'crewRib':
        pushRing(neckBase - 0.02, neckBase + (spec.neck === 'crewRib' ? 0.034 : 0.03), nOff + 0.0015, 0.006, 0.03);
        break;
      case 'stand':
        pushRing(neckBase - 0.02, neckBase + 0.05, nOff + 0.004, 0.016, 0.05);
        break;
      case 'lapel':
      case 'shirt':
        pushRing(neckBase - 0.02, neckBase + 0.04, nOff + 0.002, spec.neck === 'lapel' ? 0.034 : 0.026, 0.04);
        break;
      case 'hood': {
        hooded = true;
        const hood = buildHood(model, surf, offset, { thick, tile, q, fur: spec.fur, neckBase });
        hood.forEach((p) => parts.push(p));
        break;
      }
      case 'v':
      case 'scoop': {
        const pts = [];
        for (let i = 0; i < 64; i++) {
          const th = (i / 64) * TAU;
          pts.push(th);
        }
        add('neckedge', ringEdge(surf, topY, 0.0022), 'rib');
        break;
      }
      default:
        break;
    }
  } else if (spec.neck === 'hood') {
    // a lower layer whose hood is hidden by an outer layer still needs a plain neckline ring
    pushRing(neckBase - 0.02, neckBase + 0.012, nOff, 0.0, 0.03);
  }

  // ---------- features
  const feats = spec.features || [];
  const yFront = (f) => hemY(Math.PI / 2) + f;
  const rxApprox = (y) => surf.radii(Math.PI / 2, y).rx;
  const dth = (m, y) => m / rxApprox(y);
  const stitchRole = spec.stitchColor ? 'stitch' : 'stitchTone';
  const topFront = topY(Math.PI / 2);
  const hemFront = hemY(Math.PI / 2);

  if (feats.includes('zipper')) {
    const y0 = hemFront + (spec.hemBand ? 0.0 : 0.0);
    const y1 = topFront + (spec.neck === 'stand' ? 0.03 : 0.0) - 0.005;
    const N = 28;
    const samples = [];
    for (let i = 0; i < N; i++) samples.push({ c: surf.pos(Math.PI / 2, lerp(y0, y1, i / (N - 1)), 0.0018), a: 0.0038, b: 0.0034 });
    add('zip-teeth', tubeGeometry(samples, { radial: 8, ref: [1, 0, 0], capSteps: 2, capDepthStart: 0.004, capDepthEnd: 0.004 }), 'hardware');
    add('zip-tape', buildPatch(surf, Math.PI / 2 - dth(0.0125, y1), Math.PI / 2 + dth(0.0125, y1), y0, y1, 0.0006, 0.0018, 4, N), 'trim');
    const pull = boxGeometry([0, 0, 0], [0.012, 0.026, 0.0035]);
    const pc = surf.pos(Math.PI / 2, y1 - 0.02, 0.0075);
    pull.translate(pc[0], pc[1], pc[2]);
    add('zip-pull', mergeFromThree([pull]), 'hardware');
  }
  if (feats.includes('kangaroo')) {
    const y0 = yHem + (spec.hemBand ? spec.hemBand.h : 0) + 0.015;
    const y1 = y0 + 0.17;
    const w = 0.62;
    const g = buildPatch(surf, Math.PI / 2 - w, Math.PI / 2 + w, y0, y1, 0.0035, Math.max(0.004, thick * 0.6), 16, 10);
    add('kangaroo', g, 'main');
    add('kangaroo-stitch', rectStitch(surf, Math.PI / 2 - w, Math.PI / 2 + w, y0, y1, 0.0075, 0.0012), stitchRole);
    for (const s of [-1, 1]) {
      const a = Math.PI / 2 + s * (w - 0.04);
      add('kangaroo-slit', lineOnSurface(surf, [[a, y0 + 0.012], [a - s * 0.11, y1 - 0.02]], 0.0022, 0.0078), 'slit');
    }
  }
  if (feats.includes('sidePockets')) {
    for (const s of [-1, 1]) {
      const c = Math.PI / 2 + s * 0.62;
      const y0 = yHem + (spec.hemBand ? spec.hemBand.h : 0) + 0.02;
      const y1 = y0 + 0.14;
      add('pocket', buildPatch(surf, c - 0.13, c + 0.13, y0, y1, 0.0025, Math.max(0.003, thick * 0.5), 6, 8), 'main');
      add('pocket-slit', lineOnSurface(surf, [[c - 0.12, y1 - 0.005], [c + 0.12, y1 - 0.005]], 0.0022, 0.0045), 'slit');
    }
  }
  if (feats.includes('chestPocket') || feats.includes('chestPocket2')) {
    const sides = feats.includes('chestPocket2') ? [-1, 1] : [spec.neck === 'shirt' ? 1 : -1];
    sides.forEach((s) => {
      const c = Math.PI / 2 + s * 0.4;
      const y0 = yChest - 0.01;
      const y1 = y0 + 0.11;
      add('chest-pocket', buildPatch(surf, c - 0.17, c + 0.17, y0, y1, 0.003, Math.max(0.0028, thick * 0.55), 8, 8), 'main');
      add('chest-pocket-stitch', rectStitch(surf, c - 0.17, c + 0.17, y0, y1, 0.0068, 0.0011), stitchRole);
      if (feats.includes('chestPocket2')) add('chest-flap', buildPatch(surf, c - 0.17, c + 0.17, y1 - 0.035, y1 + 0.005, 0.0055, Math.max(0.0028, thick * 0.55), 8, 4), 'main');
    });
  }
  if (feats.includes('buttons')) {
    const y0 = hemFront + 0.04;
    const y1 = topFront - 0.03;
    const n = Math.max(4, Math.round((y1 - y0) / 0.085));
    const ys = [];
    for (let i = 0; i < n; i++) ys.push(lerp(y1, y0, i / (n - 1)));
    add('placket', buildPatch(surf, Math.PI / 2 - dth(0.018, yChest), Math.PI / 2 + dth(0.018, yChest), hemFront, topFront - 0.005, 0.0022, 0.0022, 4, 24), 'main');
    add('buttons', buttonsGeometry(surf, Math.PI / 2, ys, 0.0058, 0.0042), 'button');
  }
  if (feats.includes('cords') && spec.neck === 'hood' && !skipNeck) {
    for (const s of [-1, 1]) {
      const pts = [];
      const N = 12;
      const yy0 = neckBase - 0.012;
      const len = 0.2;
      for (let i = 0; i < N; i++) {
        const f = i / (N - 1);
        const th = Math.PI / 2 + s * (0.2 + 0.03 * Math.sin(f * 3) + 0.02 * f);
        pts.push({ c: surf.pos(th, yy0 - len * f, 0.0075 + 0.0 * f), a: 0.0034, b: 0.0034 });
      }
      add('cord', tubeGeometry(pts, { radial: 8, ref: [0, 0, 1], capSteps: 2, capDepthStart: 0.0035, capDepthEnd: 0.0035 }), 'trim');
      const e = pts[N - 1].c;
      const aglet = new THREE.CylinderGeometry(0.0042, 0.0042, 0.02, 10);
      aglet.translate(e[0], e[1] - 0.008, e[2]);
      add('aglet', mergeFromThree([aglet]), 'hardware');
    }
  }
  if (spec.stitch || feats.includes('stitch')) {
    add('hem-stitch', ringTubeGeometry(surf, yHem + 0.014, 0.0011, 0.0016, 6), 'stitch');
    for (const th of [0, Math.PI]) add('side-seam', lineOnSurface(surf, [[th, yHem + 0.02], [th, yChest], [th, yShoulder - 0.03]], 0.0011, 0.0015), 'stitch');
  } else if (!baffle) {
    // tone-on-tone side seams
    for (const th of [0.02, Math.PI - 0.02]) {
      const pts = [];
      for (let i = 0; i < 14; i++) pts.push([th, lerp(hemY(th) + 0.012, yShoulder - 0.02, i / 13)]);
      add('side-seam', lineOnSurface(surf, pts, 0.0011, 0.0006), 'stitchTone');
    }
  }
  if (feats.includes('print')) {
    const c = Math.PI / 2;
    const w = 0.5;
    const y0 = yChest - 0.1;
    const y1 = yChest + 0.1;
    const g = buildPatch(surf, c - w, c + w, y0, y1, 0.0012, 0.0006, 20, 14);
    g.userData.decal = true;
    add('print', g, 'decal');
  }

  // ---------- profiles exposed to upper layers
  const yMin = hemY(-Math.PI / 2) - 0.0;
  const torsoOff = (y) => {
    if (y < yMin - 0.002 || y > 0.86 * H) return null;
    let mx = 0;
    let mz = 0;
    for (const th of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4]) {
      const [dx, dz] = offset(y, th);
      mx = Math.max(mx, dx);
      mz = Math.max(mz, dz);
    }
    // the hem band sits 2.8mm further out
    if (spec.hemBand && y < yHem + spec.hemBand.h + 0.01) {
      mx += 0.0035;
      mz += 0.0035;
    }
    return [mx + 0.0006, mz + 0.0006];
  };
  const armOffOut = (sn) => {
    const g = armOff(sn);
    return g < 0 ? -1 : g + (sl && sl.cuff && sn > sl.end - sl.cuff.len ? 0.0035 : 0.0006);
  };
  return { parts, torsoOff, armOff: armOffOut, hooded, neckBulk: spec.neck === 'hood' ? 0.05 : 0.0, maxEase: Math.max(...e) };
}

function ringEdge(surf, topFn, radius) {
  const N = 96;
  const samples = [];
  for (let i = 0; i <= N; i++) {
    const th = (i % N) * (TAU / N);
    samples.push({ c: surf.pos(th, topFn(th), 0.0004), a: radius, b: radius });
  }
  return closedTube(samples, 8, surf.outward);
}

/** Hood resting down: a cowl around the neck that drapes onto the upper back. */
function buildHood(model, surf, offset, o) {
  const { thick, tile, q, neckBase } = o;
  const H = model.H;
  const parts = [];
  const radial = Math.max(32, Math.round(60 * q));
  const nv = 16;
  const yTop = model.y.chin - 0.012;
  const yFront = neckBase - 0.006;
  const yBack = 0.765 * H;
  const hemFn = (th) => {
    const s = Math.sin(th);
    return s >= 0 ? lerp(0.815 * H, yFront, Math.pow(s, 1.5)) : lerp(0.815 * H, yBack, Math.pow(-s, 0.85));
  };
  const rows = [];
  for (let i = 0; i <= nv; i++) {
    const v = i / nv;
    const row = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j % radial) * (TAU / radial);
      const y = lerp(yTop, hemFn(th), v);
      const n = model.neckAt(clamp(y, 0.835 * H, 0.9 * H));
      const t = model.torsoAt(clamp(y, 0.385 * H, 0.86 * H));
      const [dx, dz] = offset(y, th);
      // cowl radius: wide at the top edge, hugging the shoulders lower down
      const k = smoothstep(0, 1, v);
      const back = Math.max(0, -Math.sin(th));
      const topR = n.a + 0.034;
      const topB = n.b + 0.036 + 0.02 * back;
      let rx = Math.max(lerp(topR, t.rx + dx + 0.012, Math.pow(k, 0.7)), t.rx + dx + 0.011 + 0.0 * k);
      let rz = Math.max(lerp(topB + 0.01 * back, t.rz + dz + 0.012 + 0.02 * back, Math.pow(k, 0.7)), t.rz + dz + 0.011);
      const cx = 0;
      const cz = lerp(n.cz - 0.004 * back, t.cz, k);
      const e = 2 / 2.15;
      let px = cx + rx * Math.sign(Math.cos(th)) * Math.pow(Math.abs(Math.cos(th)), e);
      let pz = cz + rz * Math.sign(Math.sin(th)) * Math.pow(Math.abs(Math.sin(th)), e);
      if (t.polar) {
        // measured body: the lower part of the hood lies on the real shoulder/back contour instead of an ellipse
        // as wide as the deltoids (which reads as a shelf over the sleeves)
        const R = t.polar(th) + Math.max(dx, dz) + 0.011 + 0.012 * back;
        const kk = Math.pow(k, 0.7);
        const nx = cx + topR * Math.cos(th);
        const nz = n.cz + topB * Math.sin(th);
        const qx = R * Math.cos(th);
        const qz = t.cz + R * Math.sin(th);
        px = lerp(nx, qx, kk);
        pz = lerp(nz, qz, kk);
        const ang = Math.atan2(pz - t.cz, px);
        const rMin = t.polar(ang) + Math.max(dx, dz) + 0.009;
        const rh = Math.hypot(px, pz - t.cz);
        if (rh < rMin) {
          px *= rMin / rh;
          pz = t.cz + ((pz - t.cz) * rMin) / rh;
        }
      }
      row.push([px, y, pz]);
    }
    rows.push(row);
  }
  const g = shellGeometry(rows, { thickness: thick, wrapU: true, openStart: true, openEnd: true, uRepeat: 6, vScale: 1 / tile, outward: (p) => [p[0], 0, p[2] - 0.0] });
  parts.push({ name: 'hood', geometry: g, role: 'main' });
  // binding around the opening
  const samples = [];
  const N = 80;
  for (let i = 0; i <= N; i++) {
    const th = (i % N) * (TAU / N);
    const p = rows[0][Math.round(((i % N) / N) * radial) % radial];
    samples.push({ c: [p[0], p[1] + 0.001, p[2]], a: o.fur ? 0.017 : Math.max(0.006, thick * 0.9), b: o.fur ? 0.017 : Math.max(0.006, thick * 0.9) });
  }
  parts.push({ name: 'hood-edge', geometry: closedTube(samples, 8, (p) => [p[0], 0, p[2]]), role: o.fur ? 'fur' : 'rib' });
  return parts;
}
