// Procedural bottoms: jeans, cargo, trousers, joggers, sweatpants and shorts.
import * as THREE from 'three';
import { makeProfile, clamp, lerp, smoothstep, TAU } from '../../utils/math.js';
import { shellGeometry, tubeGeometry, tubeRows } from '../HumanGeometry/mesh.js';
import {
  SIZE_MUL, MIN_GAP, createTorsoSurface, rowsFromSurface, fabricUV, buildTorsoShell, buildLimbShell, buildPatch, lineOnSurface,
  rectStitch, ringTubeGeometry, buttonsGeometry, boxGeometry, mergeFromThree, closedTube, limbSurface, limbPatch, limbLine,
} from './kit.js';

const B = (o) => ({ fabric: 'cotton', thick: 0.004, waist: 0.605, features: [], hemY: 0.09, stack: 0, ...o });

// ease = offsets (m) beyond the body: [hip, thigh, knee, hem]
export const BOTTOM_SPECS = {
  'baggy-jeans': B({ label: 'Baggy Jeans', family: 'Jeans', fabric: 'denim', thick: 0.0045, waist: 0.595, ease: [0.04, 0.052, 0.058, 0.066], eWaist: 0.02, hemY: 0.062, stack: 0.011, features: ['loops', 'fly', 'frontPockets', 'backPockets', 'stitch'], stitchColor: '#d9a44e' }),
  'straight-jeans': B({ label: 'Straight Jeans', family: 'Jeans', fabric: 'denim', thick: 0.0045, waist: 0.605, ease: [0.03, 0.034, 0.036, 0.044], eWaist: 0.014, hemY: 0.085, stack: 0.003, features: ['loops', 'fly', 'frontPockets', 'backPockets', 'stitch'], stitchColor: '#d9a44e' }),
  'slim-jeans': B({ label: 'Slim Jeans', family: 'Jeans', fabric: 'denim', thick: 0.004, waist: 0.608, ease: [0.012, 0.009, 0.007, 0.008], eWaist: 0.008, hemY: 0.1, stack: 0.002, features: ['loops', 'fly', 'frontPockets', 'backPockets', 'stitch'], stitchColor: '#d9a44e' }),
  'cargo': B({ label: 'Cargo Pants', family: 'Cargo', thick: 0.0045, waist: 0.6, ease: [0.045, 0.054, 0.056, 0.04], eWaist: 0.018, hemY: 0.09, stack: 0.004, features: ['loops', 'fly', 'cargoPockets', 'backPockets'], cuff: { len: 0.1, ease: 0.034 } }),
  'wide-pants': B({ label: 'Wide Pants', family: 'Trousers', thick: 0.0035, waist: 0.615, ease: [0.05, 0.062, 0.074, 0.088], eWaist: 0.02, hemY: 0.06, stack: 0.004, features: ['loops', 'fly', 'crease'] }),
  'classic-pants': B({ label: 'Classic Pants', family: 'Trousers', fabric: 'polyester', thick: 0.0035, waist: 0.618, ease: [0.026, 0.028, 0.024, 0.022], eWaist: 0.012, hemY: 0.095, features: ['loops', 'fly', 'crease'] }),
  'joggers': B({ label: 'Joggers', family: 'Sport', fabric: 'polyester', thick: 0.0045, waist: 0.615, ease: [0.045, 0.052, 0.044, 0.03], eWaist: 0.012, hemY: 0.1, features: ['elastic', 'cordsWaist', 'sidePocket'], cuff: { len: 0.075, ease: 0.0105, rib: true } }),
  'sweatpants': B({ label: 'Sweatpants', family: 'Sport', thick: 0.006, waist: 0.615, ease: [0.054, 0.06, 0.056, 0.05], eWaist: 0.014, hemY: 0.08, features: ['elastic', 'cordsWaist', 'sidePocket'] }),
  'shorts': B({ label: 'Shorts', family: 'Shorts', thick: 0.004, waist: 0.608, ease: [0.04, 0.046, 0.05, 0.06], eWaist: 0.016, hemYFrac: 0.36, features: ['loops', 'fly', 'sidePocket'] }),
  'base-boxers': B({ label: 'Base shorts', family: 'Base', thick: 0.002, waist: 0.57, ease: [0.004, 0.004, 0.004, 0.004], eWaist: 0.004, hemYFrac: 0.395, slot: 'base' }),
};
export const BOTTOM_KEYS = Object.keys(BOTTOM_SPECS).filter((k) => k !== 'base-boxers');

export function buildBottom(model, spec, o) {
  const H = model.H;
  const q = o.quality ?? 1;
  const sm = SIZE_MUL[o.size] ?? 1;
  const thick = spec.thick;
  const floor = thick + MIN_GAP;
  const tile = o.tile;
  const under = o.under || {};
  const parts = [];
  const add = (name, geometry, role = 'main') => parts.push({ name, geometry, role });
  const stitchRole = spec.stitchColor ? 'stitch' : 'stitchTone';

  const waistY = spec.waist * H;
  const yC = model.y.crotch - 0.012 * model.s;
  const hipY = model.y.hip;
  const hemYAbs = spec.hemYFrac ? spec.hemYFrac * H : spec.hemY * model.s + model.ft;
  const [eHip, eThigh, eKnee, eHem] = spec.ease.map((v) => Math.max(v * sm, floor + 0.0005));
  const eWaist = Math.max(spec.eWaist * sm, floor + 0.0005);

  // ---------- pelvis (waist → crotch, closed by a shallow dome between the legs)
  const pEase = makeProfile([yC, hipY, waistY - 0.02, waistY], [eHip + 0.003, eHip + 0.003, lerp(eHip, eWaist, 0.75), eWaist]);
  const pOffset = (y, th) => {
    let dx = Math.max(pEase(y), floor);
    let dz = Math.max(pEase(y) * 0.97, floor);
    const u = under.torso ? under.torso(y) : null;
    if (u) {
      dx = Math.max(dx, u[0] + floor);
      dz = Math.max(dz, u[1] + floor);
    }
    return [dx, dz];
  };
  const surf = createTorsoSurface(model, pOffset);
  const radial = Math.max(32, Math.round(76 * q));
  const nv = Math.max(14, Math.round(((waistY - yC) / 0.012) * (0.6 + 0.4 * q)));
  const main = rowsFromSurface(surf, radial, nv, () => yC, () => waistY);
  const capRows = [];
  const first = main[0];
  let cx = 0;
  let cz = 0;
  for (let j = 0; j < radial; j++) {
    cx += first[j][0];
    cz += first[j][2];
  }
  cx /= radial;
  cz /= radial;
  const capDepth = 0.04 * model.s;
  for (let k = 5; k >= 1; k--) {
    const phi = (Math.PI / 2) * (k / 5);
    const sc = Math.max(Math.cos(phi), 1e-4);
    capRows.push(first.map((p) => [cx + (p[0] - cx) * sc, p[1] - Math.sin(phi) * capDepth, cz + (p[2] - cz) * sc]));
  }
  // the dome that used to close the crotch rendered as a dark pouch on the front of the hips (normals flipped); the legs cover that area, so the pelvis stays open
  void capRows;
  const rows = main;
  const r = surf.radii(Math.PI / 2, hipY);
  const uv = fabricUV(model, tile, Math.PI * (3 * (r.rx + r.rz) - Math.sqrt((3 * r.rx + r.rz) * (r.rx + 3 * r.rz))));
  add('pelvis', shellGeometry(rows, { thickness: thick, wrapU: true, openStart: false, openEnd: true, ...uv, outward: surf.outward }), 'main');

  // waistband
  const surfBand = createTorsoSurface(model, (y, th) => {
    const [dx, dz] = pOffset(y, th);
    return [dx + 0.0035, dz + 0.0035];
  });
  const bandH = spec.features.includes('elastic') ? 0.05 : 0.036;
  add('waistband', buildTorsoShell(model, { surf: surfBand, hem: () => waistY - bandH, top: () => waistY + 0.003, thick: Math.max(0.0032, thick * 0.7), tile: tile * 0.7, radial, nv: 6, midY: waistY }), spec.features.includes('elastic') ? 'rib' : 'main');

  // ---------- legs
  const easeLeg = makeProfile([0, 0.3, 0.5, 1], [eHip, eThigh, eKnee, eHem]);
  const snHem = model.legAtY(hemYAbs).sn;
  const cuff = spec.cuff;
  const legOffsets = [];
  const growAt = (sn, y) => {
    let g = easeLeg(sn);
    if (cuff) {
      const hemSn = snHem;
      const cs = hemSn - cuff.len;
      g = lerp(g, Math.max(cuff.ease * sm ** 0.3, floor + 0.0005), smoothstep(cs - 0.12, cs + 0.02, sn));
    }
    if (spec.stack) {
      const dy = y - hemYAbs;
      const ph = Math.max(0, dy) / 0.036;
      g += spec.stack * Math.pow(0.5 - 0.5 * Math.cos(TAU * ph), 1) * (1 - smoothstep(0.0, 0.22, dy)) * smoothstep(-0.01, 0.01, dy);
    }
    g -= 0.003 * (1 - smoothstep(0.04, 0.22, sn));
    g = Math.max(g, floor);
    const u = under.leg ? under.leg(y) : -1;
    if (u >= 0) g = Math.max(g, u + floor);
    return g;
  };
  const wrinkle = (k, th) => {
    const loose = clamp((eKnee - 0.03) / 0.05, 0, 1);
    return 1 + 0.045 * loose * Math.exp(-Math.pow((k * snHem - 0.52) / 0.07, 2)) * Math.pow(0.5 + 0.5 * Math.sin(th * 2 + 1), 2);
  };
  const N = Math.max(16, Math.round(snHem * 56 * (0.6 + 0.4 * q)) + 8);
  const legSurfs = {};
  for (const side of [-1, 1]) {
    const samples = model.legSamples(side, N, 0, snHem, growAt);
    const g = buildLimbShell(samples, { thick, tile, radial: Math.max(24, Math.round(40 * q)), capStart: 'round', capDepthStart: 0.045 + growAt(0, model.y.hip), mod: wrinkle });
    // the top of each leg tube overlaps the pelvis: keep it inside the pelvis shell so no rounded cap or step shows
    if (model.calibrated) tuckInsidePelvis(g, model, surf, yC, thick);
    add(side < 0 ? 'legL' : 'legR', g, 'main');
    // dense sampler for details
    const dense = model.legSamples(side, 40, 0, snHem, growAt);
    legSurfs[side] = limbSurface(dense);
    if (cuff) {
      const cs = snHem - cuff.len;
      const cs2 = model.legSamples(side, 8, cs, snHem, (sn, y) => growAt(sn, y) + 0.003);
      add(side < 0 ? 'cuffL' : 'cuffR', buildLimbShell(cs2, { thick: Math.max(0.0035, thick * 0.7), tile: tile * 0.6, radial: Math.max(24, Math.round(40 * q)), capStart: 'none' }), cuff.rib ? 'rib' : 'main');
    }
  }

  // ---------- details
  const f = spec.features;
  const fy = (y) => y;
  const dth = (m, y) => m / surf.radii(Math.PI / 2, y).rx;
  if (f.includes('loops')) {
    const ths = [0.3, 0.85, 2.3, 2.85, -0.6, -1.25, -1.9, -2.5];
    ths.forEach((th, i) => {
      add('loop', buildPatch(surf, th - 0.045, th + 0.045, waistY - bandH - 0.004, waistY + 0.002, 0.0068, 0.0022, 3, 6), 'main');
    });
  }
  if (f.includes('fly')) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push([Math.PI / 2 - 0.01 - 0.05 * Math.sin(t * 2.2) * smoothstep(0.55, 1, t), lerp(waistY - 0.002, waistY - 0.135, t)]);
    }
    add('fly', lineOnSurface(surf, pts, 0.0015, 0.0045), stitchRole);
    const btn = buttonsGeometry(surf, Math.PI / 2, [waistY - 0.014], 0.0075, 0.007);
    add('waist-button', btn, 'hardware');
  }
  if (f.includes('frontPockets')) {
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const th = Math.PI / 2 + s * lerp(0.95, 0.5, Math.sin(t * Math.PI * 0.5));
        pts.push([th, lerp(waistY - bandH - 0.002, waistY - 0.14, t)]);
      }
      add('pocket-line', lineOnSurface(surf, pts, 0.0013, 0.0042), stitchRole);
      add('rivet', buttonsGeometry(surf, Math.PI / 2 + s * 0.95, [waistY - bandH - 0.012], 0.0035, 0.0048), 'hardware');
    }
  }
  if (f.includes('backPockets')) {
    for (const s of [-1, 1]) {
      const c = -Math.PI / 2 + s * 0.42;
      const y0 = waistY - 0.135;
      const y1 = waistY - 0.035;
      add('back-pocket', buildPatch(surf, c - 0.2, c + 0.2, y0, y1, 0.0035, Math.max(0.003, thick * 0.6), 8, 8), 'main');
      const pts = [[c - 0.17, y1 - 0.012], [c, y1 - 0.045], [c + 0.17, y1 - 0.012]];
      add('back-pocket-stitch', lineOnSurface(surf, [[c - 0.2, y1], [c + 0.2, y1], [c + 0.2, y0 + 0.02], [c, y0], [c - 0.2, y0 + 0.02], [c - 0.2, y1]], 0.0012, 0.0075), stitchRole);
    }
  }
  if (f.includes('stitch')) {
    add('waist-stitch', ringTubeGeometry(surf, waistY - bandH - 0.004, 0.0012, 0.0046, 6), 'stitch');
    for (const th of [0, Math.PI]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push([th, lerp(waistY - bandH, yC + 0.01, i / 10)]);
      add('hip-seam', lineOnSurface(surf, pts, 0.0011, 0.0038), 'stitch');
    }
  }
  if (f.includes('cargoPockets') || f.includes('sidePocket') || f.includes('crease')) {
    for (const side of [-1, 1]) {
      const ls = legSurfs[side];
      const thOut = side > 0 ? Math.PI : 0;
      if (f.includes('cargoPockets')) {
        const g = limbPatch(ls, thOut - 0.5, thOut + 0.5, 0.16, 0.4, 0.007, 0.004, 8, 8);
        add('cargo-pocket', g, 'main');
        add('cargo-flap', limbPatch(ls, thOut - 0.52, thOut + 0.52, 0.34, 0.41, 0.0105, 0.004, 8, 3), 'main');
        add('cargo-stitch', limbLine(ls, [[thOut - 0.5, 0.16], [thOut + 0.5, 0.16], [thOut + 0.5, 0.34], [thOut - 0.5, 0.34], [thOut - 0.5, 0.16]], 0.0012, 0.0115), 'stitchTone');
        add('cargo-button', mergeFromThree([(() => {
          const c = ls.pos(0.375, thOut, 0.0135);
          const g2 = new THREE.CylinderGeometry(0.006, 0.006, 0.003, 12);
          g2.rotateZ(Math.PI / 2);
          g2.translate(c[0], c[1], c[2]);
          return g2;
        })()]), 'button');
      }
      if (f.includes('sidePocket')) {
        add('side-pocket', limbLine(ls, [[Math.PI / 2 + (side > 0 ? 0.9 : -0.9), 0.0], [Math.PI / 2 + (side > 0 ? 1.1 : -1.1), 0.12]], 0.0016, 0.0042), 'stitchTone');
      }
      if (f.includes('crease')) {
        add('crease', limbLine(ls, [[Math.PI / 2, 0.06], [Math.PI / 2, 0.45], [Math.PI / 2, 1.0]], 0.0013, 0.0014), 'stitchTone');
      }
    }
  }
  if (f.includes('cordsWaist')) {
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        pts.push({ c: surf.pos(Math.PI / 2 + s * (0.1 + 0.04 * t), waistY - 0.012 - 0.15 * t, 0.0085), a: 0.0034, b: 0.0034 });
      }
      add('cord', tubeGeometry(pts, { radial: 8, ref: [0, 0, 1], capSteps: 2, capDepthStart: 0.0035, capDepthEnd: 0.0035 }), 'trim');
      const e = pts[pts.length - 1].c;
      const ag = new THREE.CylinderGeometry(0.0042, 0.0042, 0.02, 10);
      ag.translate(e[0], e[1] - 0.008, e[2]);
      add('aglet', mergeFromThree([ag]), 'hardware');
    }
  }

  // ---------- profiles for upper layers
  const torsoOff = (y) => {
    // below the crotch the two legs are covered by the torso hull of long tops: report the thigh ease there so a
    // hem that reaches past the crotch flares over the trousers instead of disappearing inside them
    if (y > waistY + 0.03) return null;
    if (y > waistY) {
      // just above the waistband: fade out the band's bulk so its top edge never cuts through a tight top
      const [dx, dz] = pOffset(waistY, 0);
      const fade = 1 - smoothstep(waistY, waistY + 0.03, y);
      const add = (f.includes('loops') ? 0.0115 : 0.0055) * fade;
      return [dx + 0.0008 + add, dz + 0.0008 + add];
    }
    if (y < yC - 0.045) {
      if (y < yC - 0.3 || hemYAbs > yC - 0.05) return null;
      const [dx0, dz0] = pOffset(yC - 0.045, 0);
      const k = clamp((yC - 0.045 - y) / 0.15, 0, 1);
      return [Math.max(dx0, eThigh * 1.15) + 0.004 * k, Math.max(dz0, eThigh) + 0.004 * k];
    }
    const [dx, dz] = pOffset(y, 0);
    // belt loops stand ~9 mm proud of the waistband: tops worn over them must clear them
    const bandAdd = y > waistY - bandH - 0.006 ? (f.includes('loops') ? 0.0105 : 0.0045) : 0.0;
    return [dx + 0.0008 + bandAdd, dz + 0.0008 + bandAdd];
  };
  return { parts, torsoOff, hemYAbs };
}

function tuckInsidePelvis(g, model, surf, yC, thick) {
  const pos = g.getAttribute('position');
  const top = yC + 0.006;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < yC - 0.03) continue;
    const t = model.torsoAt(clamp(y, 0.385 * model.H, 0.86 * model.H));
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const th = Math.atan2(z - t.cz, x - t.cx);
    const p = surf.pos(th, Math.max(y, yC));
    const rIn = Math.hypot(p[0] - t.cx, p[2] - t.cz) - thick - 0.0015;
    const r = Math.hypot(x - t.cx, z - t.cz);
    // blend in over the last 3 cm below the pelvis opening, fully tucked above it
    const k = smoothstep(yC - 0.03, top, y);
    if (r > rIn && k > 0) {
      const nr = lerp(r, rIn, k);
      pos.setXYZ(i, t.cx + ((x - t.cx) * nr) / r, y, t.cz + ((z - t.cz) * nr) / r);
    } else if (r < rIn && Math.abs(Math.cos(th)) > 0.55 && y < top) {
      // outer side of the hip: flare the leg up to the pelvis so there is no step where they meet
      const k2 = smoothstep(yC - 0.09, yC - 0.005, y) * smoothstep(0.55, 0.8, Math.abs(Math.cos(th)));
      const nr = lerp(r, rIn - 0.0005, k2);
      pos.setXYZ(i, t.cx + ((x - t.cx) * nr) / r, y, t.cz + ((z - t.cz) * nr) / r);
    }
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}
