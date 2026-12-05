// Hands: a flattened palm plus five separate, gently curled fingers (index … pinky + thumb).
import * as THREE from 'three';
import { tubeGeometry } from './mesh.js';
import { lerp } from '../../utils/math.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function handBasis(model, side) {
  const curve = model.armCurve(side);
  const W = curve.getPointAt(1);
  const t = curve.getTangentAt(1).normalize();
  // palm normal faces the thigh (medial); w points forward (+z) – thumb side
  let w = v(0, 0, 1);
  w.sub(t.clone().multiplyScalar(w.dot(t))).normalize();
  const k = new THREE.Vector3().crossVectors(t, w).multiplyScalar(side).normalize();
  return { W, t, w, k };
}

export function handGeometries(model, side) {
  const { W, t, w, k } = handBasis(model, side);
  const hs = Math.pow(model.s, 0.8) * (model.fem ? 0.92 : 1) * (0.9 + 0.1 * model.B.arm);
  const out = [];
  const P = (d, wo = 0, ko = 0) => W.clone().addScaledVector(t, d * hs).addScaledVector(w, wo * hs).addScaledVector(k, ko * hs);
  const arr = (p) => [p.x, p.y, p.z];

  // ---- palm
  const palmLen = 0.098;
  const ds = [-0.012, 0.02, 0.07, palmLen];
  const aa = [0.025, 0.033, 0.041, 0.043];
  const bb = [0.0155, 0.0185, 0.0168, 0.0132];
  const samples = ds.map((d, i) => ({ c: arr(P(d)), a: aa[i] * hs, b: bb[i] * hs, n: 2.4 }));
  const ref = new THREE.Vector3().crossVectors(w, t);
  // refine with more rings for a smooth surface
  const dense = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1);
    const seg = Math.min(2, Math.floor(f * 3));
    const lf = f * 3 - seg;
    const s0 = samples[seg];
    const s1 = samples[Math.min(3, seg + 1)];
    dense.push({
      c: [lerp(s0.c[0], s1.c[0], lf), lerp(s0.c[1], s1.c[1], lf), lerp(s0.c[2], s1.c[2], lf)],
      a: lerp(s0.a, s1.a, lf),
      b: lerp(s0.b, s1.b, lf),
      n: 2.4,
    });
  }
  out.push(tubeGeometry(dense, { radial: 20, ref: [ref.x, ref.y, ref.z], capStart: 'round', capEnd: 'round', capDepthStart: 0.01 * hs, capDepthEnd: 0.012 * hs, capSteps: 4 }));

  // ---- fingers
  const fingers = [
    { off: 0.027, len: 0.074, curl: [10, 24, 30] },
    { off: 0.0095, len: 0.082, curl: [12, 28, 34] },
    { off: -0.0075, len: 0.076, curl: [14, 31, 36] },
    { off: -0.0235, len: 0.06, curl: [16, 32, 36] },
  ];
  fingers.forEach((f, fi) => {
    const baseD = palmLen - 0.006;
    const p0 = P(baseD, f.off, 0);
    const splay = (fi - 1.5) * -0.02 * 0; // keep parallel, relaxed
    const lens = [f.len * 0.43, f.len * 0.31, f.len * 0.26];
    const pts = [P(baseD - 0.012, f.off, 0), p0];
    let cur = p0.clone();
    let phi = 0;
    lens.forEach((L, i) => {
      phi += (f.curl[i] * Math.PI) / 180;
      const dir = t.clone().multiplyScalar(Math.cos(phi)).addScaledVector(k, Math.sin(phi)).addScaledVector(w, splay).normalize();
      cur = cur.clone().addScaledVector(dir, L * hs);
      pts.push(cur);
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const sm = [];
    const M = 10;
    for (let i = 0; i < M; i++) {
      const f01 = i / (M - 1);
      const p = curve.getPointAt(f01);
      const r = lerp(0.0092, 0.0066, f01) * hs * (fi === 3 ? 0.88 : 1);
      sm.push({ c: arr(p), a: r, b: r * 0.95 });
    }
    const refv = k.clone();
    out.push(tubeGeometry(sm, { radial: 10, ref: [refv.x, refv.y, refv.z], capStart: 'round', capEnd: 'round', capSteps: 3 }));
  });

  // ---- thumb
  {
    const base = P(0.03, 0.03, 0.01);
    const tp = [base.clone().addScaledVector(t, -0.012 * hs)];
    tp.push(base.clone());
    let cur = base.clone();
    const segs = [
      { L: 0.036, yaw: 30, bend: 10 },
      { L: 0.03, yaw: 18, bend: 24 },
      { L: 0.026, yaw: 8, bend: 34 },
    ];
    let yaw = 0;
    let bend = 0;
    segs.forEach((sg) => {
      yaw += (sg.yaw * Math.PI) / 180;
      bend += (sg.bend * Math.PI) / 180;
      const dir = t.clone().multiplyScalar(Math.cos(yaw) * Math.cos(bend)).addScaledVector(w, Math.sin(yaw) * Math.cos(bend)).addScaledVector(k, Math.sin(bend)).normalize();
      cur = cur.clone().addScaledVector(dir, sg.L * hs);
      tp.push(cur);
    });
    const curve = new THREE.CatmullRomCurve3(tp, false, 'centripetal');
    const sm = [];
    const M = 10;
    for (let i = 0; i < M; i++) {
      const f01 = i / (M - 1);
      const p = curve.getPointAt(f01);
      const r = lerp(0.0125, 0.0092, f01) * hs;
      sm.push({ c: arr(p), a: r, b: r * 0.92 });
    }
    out.push(tubeGeometry(sm, { radial: 12, ref: [k.x, k.y, k.z], capStart: 'round', capEnd: 'round', capSteps: 3 }));
  }
  return out;
}
