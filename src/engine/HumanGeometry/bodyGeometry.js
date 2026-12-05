// Skin surface of the avatar: torso, neck, head, arms, hands, legs and feet, merged into one mesh.
import { tubeGeometry, mergeGeometries } from './mesh.js';
import { handGeometries } from './hands.js';
import { lerp } from '../../utils/math.js';

export function torsoYList(model) {
  const { y, H } = model;
  const ys = [];
  const a = y.crotch;
  const b = 0.8 * H;
  const c = y.torsoTop;
  for (let i = 0; i <= 38; i++) ys.push(lerp(a, b, i / 38));
  for (let i = 1; i <= 22; i++) ys.push(lerp(b, c, i / 22));
  return ys;
}

export function torsoSamples(model, ys, grow = 0, bodyOnly = true) {
  return ys.map((yy) => {
    const t = (bodyOnly ? model.bodyTorsoAt(yy) : model.torsoAt(yy));
    return { c: [t.cx, yy, t.cz], a: t.rx + grow, b: t.rz + grow, n: t.n };
  });
}

function torsoGeometry(model) {
  return tubeGeometry(torsoSamples(model, torsoYList(model)), {
    radial: 72,
    ref: [0, 0, 1],
    capStart: 'round',
    capDepthStart: 0.03 * model.s,
    capEnd: 'round',
    capDepthEnd: 0.03 * model.s,
  });
}

function neckGeometry(model) {
  const y0 = 0.835 * model.H;
  const y1 = model.y.chin + 0.055 * model.hsc;
  const N = 9;
  const samples = [];
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1);
    samples.push({ c: [0, lerp(y0, y1, f), lerp(0.006, model.headZ + 0.004, f)], a: model.neckA * lerp(1, 0.97, f), b: model.neckA * 1.04 });
  }
  return tubeGeometry(samples, { radial: 32, ref: [0, 0, 1], capDepthStart: 0.02, capDepthEnd: 0.02 });
}

export function headSamples(model, N = 34) {
  const { head, y, hsc, headZ } = model;
  const y0 = y.chin + 0.012 * hsc;
  const y1 = y.crown - 0.012 * hsc;
  const out = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    out.push({ c: [0, lerp(y0, y1, u), headZ + head.cz(u)], a: head.rx(u), b: head.rz(u), n: 2.1, u });
  }
  return out;
}

export function headMod(model) {
  const fem = model.fem;
  return (k, th) => {
    const u = k;
    const cos = Math.abs(Math.cos(th));
    const front = Math.max(0, Math.sin(th));
    const cheek = 0.032 * Math.exp(-Math.pow((u - 0.37) / 0.1, 2)) * Math.pow(cos, 1.6);
    const jaw = (fem ? -0.03 : 0.0) * Math.exp(-Math.pow((u - 0.12) / 0.12, 2)) * cos;
    const brow = 0.012 * Math.exp(-Math.pow((u - 0.6) / 0.06, 2)) * Math.pow(front, 3);
    return 1 + cheek + jaw + brow;
  };
}

export function headGeometry(model) {
  return tubeGeometry(headSamples(model, 36), {
    radial: 56,
    ref: [0, 0, 1],
    capDepthStart: 0.012,
    capDepthEnd: 0.012,
    mod: headMod(model),
    capSteps: 4,
  });
}

export function buildBodyGeometry(model) {
  const parts = [torsoGeometry(model), neckGeometry(model), headGeometry(model)];
  for (const side of [-1, 1]) {
    parts.push(tubeGeometry(model.armSamples(side, 30), { radial: 28, ref: [0, 0, 1], capDepthStart: 0.045, capDepthEnd: 0.02 }));
    handGeometries(model, side).forEach((g) => parts.push(g));
    parts.push(tubeGeometry(model.legSamples(side, 36), { radial: 32, ref: [0, 0, 1], capDepthStart: 0.05, capDepthEnd: 0.03 }));
    const { samples } = model.footSamples(side, 20);
    parts.push(tubeGeometry(samples, { radial: 28, ref: [0, 1, 0], superN: 2.4 }));
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}
