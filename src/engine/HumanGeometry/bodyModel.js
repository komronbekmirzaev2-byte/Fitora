// Parametric anatomical model. All lengths in metres, feet on y = 0, the figure faces +z.
// The model only *describes* the body (profiles, paths, landmarks). Geometry is built in bodyGeometry.js
// and garments are generated from the very same description, which is what makes fitting exact.
import * as THREE from 'three';
import { makeProfile, clamp, lerp, smoothstep } from '../../utils/math.js';
import CALIBRATION from './calibration.js';

export const BUILD_KEYS = ['slim', 'regular', 'athletic', 'muscular', 'broad'];
export const BUILD_LABELS = { slim: 'Slim', regular: 'Regular', athletic: 'Athletic', muscular: 'Muscular', broad: 'Broad' };

const BUILDS = {
  slim: { hip: 0.9, waist: 0.87, chest: 0.92, shoulder: 0.95, neck: 0.92, arm: 0.85, leg: 0.87, belly: 0.94 },
  regular: { hip: 1, waist: 1, chest: 1, shoulder: 1, neck: 1, arm: 1, leg: 1, belly: 1 },
  athletic: { hip: 1.0, waist: 0.97, chest: 1.06, shoulder: 1.07, neck: 1.06, arm: 1.14, leg: 1.06, belly: 0.97 },
  muscular: { hip: 1.04, waist: 1.04, chest: 1.13, shoulder: 1.14, neck: 1.18, arm: 1.32, leg: 1.14, belly: 1.0 },
  broad: { hip: 1.14, waist: 1.22, chest: 1.15, shoulder: 1.1, neck: 1.1, arm: 1.15, leg: 1.14, belly: 1.1 },
};

const FEMALE = {
  rx: { hip: 1.05, waist: 0.9, chest: 0.93, shoulder: 0.9, neck: 0.88 },
  rz: { hip: 1.02, waist: 0.96, chest: 1.06, shoulder: 0.94, neck: 0.9 },
  arm: 0.88,
  leg: { thigh: 1.04, calf: 0.93 },
};

// torso table, y as a fraction of body height, radii for H = 1.78 m, regular male
const T_Y = [0.385, 0.43, 0.468, 0.515, 0.565, 0.615, 0.665, 0.715, 0.76, 0.795, 0.815, 0.832, 0.846, 0.86];
const T_RX = [0.176, 0.174, 0.17, 0.173, 0.161, 0.146, 0.152, 0.168, 0.176, 0.168, 0.146, 0.1, 0.066, 0.05];
const T_RZ = [0.1, 0.1, 0.1, 0.108, 0.101, 0.092, 0.098, 0.106, 0.105, 0.094, 0.082, 0.07, 0.06, 0.05];
const T_CZ = [0, 0, -0.002, -0.004, -0.004, -0.002, 0, 0.004, 0, -0.006, -0.01, -0.004, 0.008, 0.014];

const ARM_S = [0, 0.12, 0.35, 0.52, 0.62, 0.72, 0.88, 1];
const ARM_R = [0.055, 0.059, 0.055, 0.047, 0.048, 0.043, 0.034, 0.029];

const LEG_S = [0, 0.1, 0.3, 0.46, 0.55, 0.65, 0.8, 0.92, 1];
const LEG_A = [0.078, 0.085, 0.082, 0.062, 0.052, 0.054, 0.045, 0.038, 0.034];
const LEG_B = [0.088, 0.093, 0.088, 0.064, 0.056, 0.062, 0.048, 0.04, 0.036];

const HEAD_U = [0, 0.06, 0.14, 0.25, 0.38, 0.5, 0.62, 0.74, 0.85, 0.93, 0.98, 1];
const HEAD_RX = [0.03, 0.048, 0.06, 0.069, 0.075, 0.078, 0.078, 0.075, 0.067, 0.054, 0.035, 0.012];
const HEAD_RZ = [0.04, 0.066, 0.08, 0.088, 0.094, 0.096, 0.096, 0.093, 0.086, 0.073, 0.05, 0.02];
const HEAD_CZ = [0.012, 0.014, 0.01, 0.004, 0, -0.003, -0.004, -0.005, -0.006, -0.007, -0.008, -0.008];

export const SKIN_TONES = ['#f6d7c3', '#e8b99a', '#d4a07a', '#b57b57', '#8a5a3b', '#5e3b27'];
export const HAIR_COLORS = ['#15110e', '#3a2618', '#6b4426', '#a9763c', '#d8b36a', '#8e8e92', '#b3401f', '#2c2f6e'];

export const DEFAULT_AVATAR = {
  gender: 'male',
  height: 180,
  build: 'regular',
  skin: 1,
  hairStyle: 'short',
  hairColor: 1,
  face: 0,
};

export function normalizeAvatar(s = {}) {
  const a = { ...DEFAULT_AVATAR, ...s };
  a.height = clamp(Math.round(+a.height || 180), 145, 205);
  if (!BUILDS[a.build]) a.build = 'regular';
  a.gender = a.gender === 'female' ? 'female' : 'male';
  a.skin = clamp(a.skin | 0, 0, SKIN_TONES.length - 1);
  a.hairColor = clamp(a.hairColor | 0, 0, HAIR_COLORS.length - 1);
  a.face = clamp(a.face | 0, 0, 4);
  return a;
}

export function makeBodyModel(settings) {
  const cfg = normalizeAvatar(settings);
  const cal = CALIBRATION && CALIBRATION.genders && CALIBRATION.genders[cfg.gender];
  if (cal && cal.builds[cfg.build] && !settings?.procedural) return makeCalibratedModel(cfg, cal);
  return makeProceduralModel(cfg);
}

function makeProceduralModel(cfg) {
  const H = cfg.height / 100;
  const s = H / 1.78;
  const ws = Math.pow(s, 0.7);
  const hsc = Math.pow(s, 0.55);
  const fem = cfg.gender === 'female';
  const B = BUILDS[cfg.build];

  // multiplier profiles over height (y as fraction of H)
  const regKnots = [0.385, 0.515, 0.615, 0.725, 0.815, 0.86];
  const mk = (fv, key) => makeProfile(regKnots, [
    B.hip * (fem ? fv.hip : 1),
    B.hip * (fem ? fv.hip : 1),
    B.waist * (fem ? fv.waist : 1),
    B.chest * (fem ? fv.chest : 1),
    B.shoulder * (fem ? fv.shoulder : 1),
    B.neck * (fem ? fv.neck : 1),
  ]);
  const mulX = mk(FEMALE.rx);
  const mulZ0 = mk(FEMALE.rz);
  const bellyBump = (yf) => Math.exp(-Math.pow((yf - 0.6) / 0.05, 2));
  const pRX = makeProfile(T_Y, T_RX);
  const pRZ = makeProfile(T_Y, T_RZ);
  const pCZ = makeProfile(T_Y, T_CZ);

  const torsoAt = (y) => {
    const yf = clamp(y / H, 0.385, 0.86);
    const mz = 1 + (mulZ0(yf) - 1) * 0.85;
    const bust = fem ? 0.009 * Math.exp(-Math.pow((yf - 0.735) / 0.05, 2)) : 0;
    return {
      cx: 0,
      cz: (pCZ(yf) + bust) * ws,
      rx: pRX(yf) * mulX(yf) * ws,
      rz: pRZ(yf) * mz * (1 + (B.belly - 1) * bellyBump(yf)) * ws * (fem ? 1 : 1),
      n: 2.15,
    };
  };

  // body-only torso: the pelvis tapers into the thighs so the groin is smooth (garments use the wider torsoAt)
  const bodyTorsoAt = (y) => {
    const t = torsoAt(y);
    const k = smoothstep(0.468, 0.53, y / H);
    return { ...t, rx: t.rx * (0.62 + 0.38 * k), rz: t.rz * (0.8 + 0.2 * k) };
  };

  const ft = 0.022 * s; // sole allowance: ground → underside of the foot
  const headH = 0.2314 * hsc;
  const y = {
    foot: ft,
    ankle: ft + 0.04 * s,
    knee: 0.285 * H,
    crotch: 0.468 * H,
    hip: 0.515 * H,
    waist: 0.615 * H,
    chest: 0.725 * H,
    shoulder: 0.8 * H,
    torsoTop: 0.86 * H,
    chin: H - headH,
    crown: H,
  };

  // ---------- arms
  const armScale = B.arm * (fem ? FEMALE.arm : 1) * ws;
  const armR = makeProfile(ARM_S, ARM_R);
  const thU = (8 + 20 * Math.max(0, B.waist - 1) + 10 * Math.max(0, B.arm - 1.1)) * (Math.PI / 180);
  const armCurves = {};
  const armTop = ARM_R[0] * armScale;
  const shoulderT = torsoAt(0.795 * H);
  const armPts = (side) => {
    const S = new THREE.Vector3(side * (shoulderT.rx + armTop * 0.46), 0.774 * H, -0.003);
    const upper = 0.186 * H;
    const fore = 0.15 * H;
    const E = S.clone().add(new THREE.Vector3(side * Math.sin(thU) * upper, -Math.cos(thU) * upper, 0.014 * s));
    const thF = thU + 0.07;
    const W = E.clone().add(new THREE.Vector3(side * Math.sin(thF) * fore, -Math.cos(thF) * fore * 0.985, 0.045 * s));
    return { S, E, W };
  };
  const armCurve = (side) => {
    if (!armCurves[side]) {
      const { S, E, W } = armPts(side);
      const top = S.clone().add(S.clone().sub(E).multiplyScalar(0.045));
      armCurves[side] = new THREE.CatmullRomCurve3([top, S, S.clone().lerp(E, 0.5), E, E.clone().lerp(W, 0.5), W], false, 'centripetal');
    }
    return armCurves[side];
  };
  // arm radius at normalised length (0 = shoulder, 1 = wrist)
  const armRadius = (sn) => ({ a: armR(clamp(sn, 0, 1)) * armScale, b: armR(clamp(sn, 0, 1)) * armScale * 0.96 });
  // curve param u in [0,1] over the *whole* curve (starts slightly above the shoulder), mapped so sn=0 is S
  const armU = (sn) => lerp(0.035, 1, clamp(sn, 0, 1));
  const armSamples = (side, N, s0 = 0, s1 = 1, grow = null) => {
    const c = armCurve(side);
    const out = [];
    for (let i = 0; i < N; i++) {
      const sn = lerp(s0, s1, N === 1 ? 0 : i / (N - 1));
      const p = c.getPointAt(armU(sn));
      const r = armRadius(sn);
      const g = grow ? grow(sn) : 0;
      out.push({ c: [p.x, p.y, p.z], a: r.a + g, b: r.b + g, sn });
    }
    return out;
  };

  // ---------- legs
  const legScaleA = B.leg * ws;
  const legA = makeProfile(LEG_S, LEG_A.map((v, i) => v * (fem ? (i < 5 ? FEMALE.leg.thigh : FEMALE.leg.calf) : 1)));
  const legB = makeProfile(LEG_S, LEG_B.map((v, i) => v * (fem ? (i < 5 ? FEMALE.leg.thigh : FEMALE.leg.calf) : 1)));
  const legCurves = {};
  const legCurve = (side) => {
    if (!legCurves[side]) {
      const hx = (fem ? 0.088 : 0.086) * ws;
      legCurves[side] = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(side * hx, 0.52 * H, 0),
          new THREE.Vector3(side * hx, 0.505 * H, 0),
          new THREE.Vector3(side * (hx + 0.004 * ws), y.knee, 0.01 * s),
          new THREE.Vector3(side * (hx + 0.006 * ws), y.ankle, -0.004 * s),
        ],
        false,
        'centripetal'
      );
    }
    return legCurves[side];
  };
  const legRadius = (sn) => ({ a: legA(clamp(sn, 0, 1)) * legScaleA, b: legB(clamp(sn, 0, 1)) * legScaleA });
  const legU = (sn) => lerp(0.06, 1, clamp(sn, 0, 1));
  const legSamples = (side, N, s0 = 0, s1 = 1, grow = null) => {
    const c = legCurve(side);
    const out = [];
    for (let i = 0; i < N; i++) {
      const sn = lerp(s0, s1, N === 1 ? 0 : i / (N - 1));
      const p = c.getPointAt(legU(sn));
      const r = legRadius(sn);
      const g = grow ? grow(sn, p.y) : 0;
      out.push({ c: [p.x, p.y, p.z], a: r.a + g, b: r.b + g, sn, y: p.y });
    }
    return out;
  };
  // lookup tables by height for garments
  const legTable = (() => {
    const t = [];
    for (let i = 0; i <= 60; i++) {
      const sn = i / 60;
      const p = legCurve(1).getPointAt(legU(sn));
      const r = legRadius(sn);
      t.push({ y: p.y, x: p.x, z: p.z, a: r.a, b: r.b, sn });
    }
    return t;
  })();
  const legAtY = (yy) => {
    const t = legTable;
    if (yy >= t[0].y) return { ...t[0] };
    if (yy <= t[t.length - 1].y) return { ...t[t.length - 1] };
    for (let i = 0; i < t.length - 1; i++) {
      if (yy <= t[i].y && yy >= t[i + 1].y) {
        const k = (t[i].y - yy) / (t[i].y - t[i + 1].y);
        return { y: yy, x: lerp(t[i].x, t[i + 1].x, k), z: lerp(t[i].z, t[i + 1].z, k), a: lerp(t[i].a, t[i + 1].a, k), b: lerp(t[i].b, t[i + 1].b, k), sn: lerp(t[i].sn, t[i + 1].sn, k) };
      }
    }
    return { ...t[t.length - 1] };
  };

  // ---------- foot (local frame: origin below the ankle, +z toes, y up; mirrored by side)
  const FZ = [-0.06, -0.045, -0.015, 0.03, 0.08, 0.13, 0.17, 0.2, 0.215];
  const FA = [0.027, 0.034, 0.038, 0.043, 0.046, 0.047, 0.044, 0.034, 0.02];
  const FB = [0.02, 0.026, 0.03, 0.029, 0.022, 0.016, 0.012, 0.0095, 0.006];
  const fs = Math.pow(s, 0.9);
  const footProfileA = makeProfile(FZ, FA);
  const footProfileB = makeProfile(FZ, FB);
  const footSamples = (side, N = 18, grow = 0) => {
    const origin = new THREE.Vector3(legCurve(side).getPointAt(1).x, 0, legCurve(side).getPointAt(1).z);
    const yaw = side * 0.12;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const out = [];
    const z0 = FZ[0];
    const z1 = FZ[FZ.length - 1];
    for (let i = 0; i < N; i++) {
      const zf = lerp(z0 + 0.004, z1 - 0.012, i / (N - 1));
      const b = footProfileB(zf) * ws + grow;
      const a = footProfileA(zf) * ws + grow;
      const toeSpring = 0.007 * smoothstep(0.1, 0.21, zf) * s;
      const lx = 0;
      const lz = zf * fs;
      const yy = ft + b + toeSpring - grow * 0.0;
      out.push({
        c: [origin.x + lx * cosY + lz * sinY, yy, origin.z - lx * sinY + lz * cosY],
        a,
        b,
        zf,
        n: 2.4,
      });
    }
    return { samples: out, yaw };
  };

  const neckA = 0.059 * B.neck * (fem ? 0.88 : 1) * ws;
  const headZ = 0.012 * hsc;
  const neckY0 = 0.835 * H;
  const neckY1 = y.chin + 0.055 * hsc;
  const neckAt = (yy) => {
    const f = clamp((yy - neckY0) / (neckY1 - neckY0), 0, 1);
    return { cz: lerp(0.006, headZ + 0.004, f), a: neckA * lerp(1, 0.97, f), b: neckA * 1.04 };
  };

  return {
    cfg,
    H,
    s,
    ws,
    hsc,
    fem,
    B,
    y,
    ft,
    headH,
    headZ,
    neckA,
    neckAt,
    torsoAt,
    bodyTorsoAt,
    armCurve,
    armRadius,
    armSamples,
    armPts,
    thU,
    legCurve,
    legRadius,
    legSamples,
    legAtY,
    footSamples,
    footProfileA,
    footProfileB,
    fs,
    head: {
      u: HEAD_U,
      rx: makeProfile(HEAD_U, HEAD_RX.map((v) => v * hsc * (fem ? 0.94 : 1))),
      rz: makeProfile(HEAD_U, HEAD_RZ.map((v) => v * hsc * (fem ? 0.95 : 1))),
      cz: makeProfile(HEAD_U, HEAD_CZ.map((v) => v * hsc)),
      chinY: y.chin,
      height: headH,
    },
  };
}

// ====================================================================================================
// Calibrated model: the same interface as the parametric model above, but every profile is measured from the realistic
// MakeHuman-based body (scripts/human/build-human.mjs → calibration.json). Garments, shoes, hair and accessories are generated
// from these profiles, so they follow the real body that is rendered.
// ====================================================================================================
function smooth(arr, key, passes = 2) {
  let v = arr.map((r) => r[key]);
  for (let p = 0; p < passes; p++) v = v.map((x, i) => (i === 0 || i === v.length - 1 ? x : (v[i - 1] + 2 * x + v[i + 1]) / 4));
  return v;
}
function profileOver(xs, ys) {
  // makeProfile needs strictly increasing x
  const px = [];
  const py = [];
  xs.forEach((x, i) => {
    if (px.length && x <= px[px.length - 1] + 1e-6) return;
    px.push(x);
    py.push(ys[i]);
  });
  return makeProfile(px, py);
}

/** Transform from the calibration space (1.78 m, feet at y = 0) into the avatar's space. */
export function calibrationTransform(H, s, ws) {
  const ft = 0.022 * s;
  const sY = (H - ft) / CALIBRATION.height;
  return { ft, sY, ws, X: (x) => x * ws, Y: (y) => ft + y * sY, Z: (z) => z * ws };
}

function makeCalibratedModel(cfg, cal) {
  const m = cal.builds[cfg.build];
  const H = cfg.height / 100;
  const s = H / 1.78;
  const ws = Math.pow(s, 0.7);
  const hsc = ws;
  const fem = cfg.gender === 'female';
  const B = BUILDS[cfg.build];
  const tr = calibrationTransform(H, s, ws);
  const { ft, sY, X, Y, Z } = tr;
  const yfOf = (y) => (y - ft) / sY / CALIBRATION.height; // avatar y → fraction of the calibration height

  // ---------- torso
  const tY = m.torso.map((r) => r.yf);
  const pRX = profileOver(tY, smooth(m.torso, 'rx'));
  const pRZ = profileOver(tY, smooth(m.torso, 'rz'));
  const pCZ = profileOver(tY, smooth(m.torso, 'cz', 3));
  // polar envelope tables, smoothed around the ring and between levels
  const NA = m.torso[0].polar.length;
  const polarRows = m.torso.map((r) => r.polar.map((v, k) => (r.polar[(k + NA - 1) % NA] + 2 * v + r.polar[(k + 1) % NA]) / 4));
  const polarSm = polarRows.map((row, i) => (i === 0 || i === polarRows.length - 1 ? row : row.map((v, k) => (polarRows[i - 1][k] + 2 * v + polarRows[i + 1][k]) / 4)));
  const torsoAt = (y) => {
    const yf = clamp(yfOf(y), 0.385, 0.86);
    let i = 0;
    while (i < tY.length - 2 && tY[i + 1] < yf) i++;
    const k = clamp((yf - tY[i]) / (tY[i + 1] - tY[i]), 0, 1);
    const A = polarSm[i];
    const Bp = polarSm[i + 1];
    const polar = (th) => {
      const x = ((((th / (Math.PI * 2)) % 1) + 1) % 1) * NA;
      const j = Math.floor(x) % NA;
      const f = x - Math.floor(x);
      const j2 = (j + 1) % NA;
      return (lerp(A[j], Bp[j], k) * (1 - f) + lerp(A[j2], Bp[j2], k) * f) * ws;
    };
    return { cx: 0, cz: pCZ(yf) * ws, rx: pRX(yf) * ws, rz: pRZ(yf) * ws, n: 2.15, polar };
  };
  const bodyTorsoAt = torsoAt;

  const headH = H - Y(m.chinY);
  const y = {
    foot: ft,
    ankle: Y(m.ankleY),
    knee: Y(m.kneeY),
    crotch: Y(m.crotchY),
    hip: 0.515 * H,
    waist: 0.615 * H,
    chest: 0.725 * H,
    shoulder: 0.8 * H,
    torsoTop: 0.86 * H,
    chin: Y(m.chinY),
    crown: H,
  };

  // ---------- arms (side +1 = +x)
  const armCurves = {};
  const armData = (side) => m.arm[side > 0 ? '1' : '-1'];
  const P3 = (c) => new THREE.Vector3(X(c[0]), Y(c[1]), Z(c[2]));
  const armCurve = (side) => {
    if (!armCurves[side]) {
      const rows = armData(side).rows;
      const pts = rows.filter((_, i) => i % 2 === 0 || i === rows.length - 1).map((r) => P3(r.c));
      const top = pts[0].clone().add(pts[0].clone().sub(pts[1]).multiplyScalar(0.3));
      armCurves[side] = new THREE.CatmullRomCurve3([top, ...pts], false, 'centripetal');
    }
    return armCurves[side];
  };
  const armRows = armData(1).rows;
  const aSn = armRows.map((r) => r.sn);
  // radii: smoothed, with a floor so the forearm never pinches; the top is blended into the deltoid size
  const aA = profileOver(aSn, smooth(armRows, 'a', 3).map((v) => Math.max(v, 0.022)));
  const aB = profileOver(aSn, smooth(armRows, 'b', 3).map((v, i) => Math.max(Math.min(v, i < 3 ? 0.06 : 1), 0.021)));
  const armRadius = (sn) => ({ a: aA(clamp(sn, 0, 1)) * ws, b: aB(clamp(sn, 0, 1)) * ws });
  const armU = (sn) => lerp(0.06, 1, clamp(sn, 0, 1));
  const armSamples = (side, N, s0 = 0, s1 = 1, grow = null) => {
    const c = armCurve(side);
    const out = [];
    for (let i = 0; i < N; i++) {
      const sn = lerp(s0, s1, N === 1 ? 0 : i / (N - 1));
      const p = c.getPointAt(armU(sn));
      const r = armRadius(sn);
      const g = grow ? grow(sn) : 0;
      out.push({ c: [p.x, p.y, p.z], a: r.a + g, b: r.b + g, sn });
    }
    return out;
  };
  const armPts = (side) => {
    const d = armData(side);
    return { S: P3(d.S), E: P3(d.E), W: P3(d.W) };
  };
  const { S: S1, E: E1 } = armPts(1);
  const thU = Math.atan2(E1.x - S1.x, S1.y - E1.y);

  // ---------- legs
  const legCurves = {};
  const footData = (side) => m.foot[side > 0 ? '1' : '-1'];
  const legRowsOf = (side) => m.leg[side > 0 ? '1' : '-1'];
  // foot frame: the heel sits 6 cm behind the foot origin, like the parametric foot (FZ starts at −0.06)
  const heelZ = (side) => {
    const f = footData(side);
    return f.oz + f.rows[0].z;
  };
  const footOrigin = (side) => {
    const f = footData(side);
    return new THREE.Vector3(X(f.ox), Y(m.ankleY), Z(heelZ(side) + 0.06));
  };
  const legCurve = (side) => {
    if (!legCurves[side]) {
      const rows = legRowsOf(side);
      const xs = smooth(rows, 'x', 3);
      const zs = smooth(rows, 'z', 3);
      const pts = [];
      pts.push(new THREE.Vector3(X(xs[0]), 0.52 * H, Z(zs[0])));
      pts.push(new THREE.Vector3(X(xs[0]), Math.max(0.505 * H, Y(rows[0].y) + 0.02), Z(zs[0])));
      for (let i = 0; i < rows.length; i += 4) if (Y(rows[i].y) > Y(m.ankleY) + 0.04) pts.push(new THREE.Vector3(X(xs[i]), Y(rows[i].y), Z(zs[i])));
      pts.push(footOrigin(side));
      legCurves[side] = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    }
    return legCurves[side];
  };
  const lrows = legRowsOf(1);
  const lY = lrows.map((r) => Y(r.y)).reverse();
  const lA = profileOver(lY, smooth(lrows, 'a', 3).reverse());
  const lB = profileOver(lY, smooth(lrows, 'b', 3).reverse());
  const yTop = lY[lY.length - 1];
  const yBot = lY[0];
  const legU = (sn) => lerp(0.06, 1, clamp(sn, 0, 1));
  const legRadiusAtY = (yy) => {
    const yc = clamp(yy, yBot, yTop);
    // never thinner than the ankle; above the crotch the thigh tapers into the pelvis so leg tubes stay inside it
    const taper = 1 - 0.28 * smoothstep(yTop, yTop + 0.09 * s, yy);
    return { a: Math.max(lA(yc), 0.026 * ws) * taper, b: Math.max(lB(yc), 0.03 * ws) * taper };
  };
  const legRadius = (sn) => legRadiusAtY(legCurve(1).getPointAt(legU(sn)).y);
  const legSamples = (side, N, s0 = 0, s1 = 1, grow = null) => {
    const c = legCurve(side);
    const out = [];
    for (let i = 0; i < N; i++) {
      const sn = lerp(s0, s1, N === 1 ? 0 : i / (N - 1));
      const p = c.getPointAt(legU(sn));
      const r = legRadiusAtY(p.y);
      const g = grow ? grow(sn, p.y) : 0;
      out.push({ c: [p.x, p.y, p.z], a: r.a + g, b: r.b + g, sn, y: p.y });
    }
    return out;
  };
  const legTable = (() => {
    const t = [];
    for (let i = 0; i <= 60; i++) {
      const sn = i / 60;
      const p = legCurve(1).getPointAt(legU(sn));
      const r = legRadiusAtY(p.y);
      t.push({ y: p.y, x: p.x, z: p.z, a: r.a, b: r.b, sn });
    }
    return t;
  })();
  const legAtY = (yy) => {
    const t = legTable;
    if (yy >= t[0].y) return { ...t[0] };
    if (yy <= t[t.length - 1].y) return { ...t[t.length - 1] };
    for (let i = 0; i < t.length - 1; i++) {
      if (yy <= t[i].y && yy >= t[i + 1].y) {
        const k = (t[i].y - yy) / (t[i].y - t[i + 1].y || 1e-9);
        return { y: yy, x: lerp(t[i].x, t[i + 1].x, k), z: lerp(t[i].z, t[i + 1].z, k), a: lerp(t[i].a, t[i + 1].a, k), b: lerp(t[i].b, t[i + 1].b, k), sn: lerp(t[i].sn, t[i + 1].sn, k) };
      }
    }
    return { ...t[t.length - 1] };
  };

  // ---------- foot profile in the parametric foot frame (zf from −0.06 at the heel), unscaled like FA/FB
  const f1 = footData(1);
  const fz = f1.rows.map((r) => r.z - f1.rows[0].z - 0.06);
  // the shoe builder assumes the foot bottom at the sole: half height = (top of the foot) / 2
  // a shoe last is smooth: average out the individual toes and keep the height falling monotonically from the
  // instep to the toe tip (otherwise uppers copy every toe bump)
  const fAv = smooth(f1.rows, 'a', 3).map((v) => Math.max(v, 0.012));
  const fBv = smooth(f1.rows.map((r) => ({ h: Math.max((r.yc + r.b) / 2, 0.008) })), 'h', 3);
  let iMax = 0;
  fBv.forEach((v, i) => (v > fBv[iMax] ? (iMax = i) : 0));
  for (let i = iMax + 1; i < fBv.length; i++) fBv[i] = Math.min(fBv[i], fBv[i - 1]);
  const fA = profileOver(fz, fAv);
  const fB = profileOver(fz, fBv);
  const fs = 1; // the measured foot already has its real length
  const footYaw = (side) => footData(side).yaw + side * 0.02;
  const footSamples = (side, N = 18, grow = 0) => {
    const origin = footOrigin(side);
    const yaw = footYaw(side);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const out = [];
    const z0 = fz[0];
    const z1 = fz[fz.length - 1];
    for (let i = 0; i < N; i++) {
      const zf = lerp(z0 + 0.004, z1 - 0.008, i / (N - 1));
      const b = fB(zf) * ws + grow;
      const a = fA(zf) * ws + grow;
      const lz = zf;
      out.push({ c: [origin.x + lz * sinY, ft + b, origin.z + lz * cosY], a, b, zf, n: 2.4 });
    }
    return { samples: out, yaw };
  };

  // ---------- neck
  const nY = m.neck.map((r) => Y(r.y));
  const nA = profileOver(nY, smooth(m.neck, 'a', 3));
  const nB = profileOver(nY, smooth(m.neck, 'b', 3));
  const nCZ = profileOver(nY, smooth(m.neck, 'cz', 3));
  const neckA = nA(Y(m.chinY) - 0.03) * ws;
  const neckAt = (yy) => {
    const yc = clamp(yy, nY[0], nY[nY.length - 1]);
    return { cz: nCZ(yc) * ws, a: nA(yc) * ws * 0.98, b: nB(yc) * ws };
  };

  // ---------- head (u = 0 at the chin, 1 at the crown)
  const hu = m.head.map((r) => r.u);
  const headRX = profileOver(hu, smooth(m.head, 'rx', 1));
  const headRZ = profileOver(hu, smooth(m.head, 'rz', 1));
  const headCZ = profileOver(hu, smooth(m.head, 'cz', 1));

  return {
    cfg,
    calibrated: true,
    H,
    s,
    ws,
    hsc,
    fem,
    B,
    y,
    ft,
    sY,
    headH,
    headZ: 0,
    neckA,
    neckAt,
    torsoAt,
    bodyTorsoAt,
    armCurve,
    armRadius,
    armSamples,
    armPts,
    thU,
    legCurve,
    legRadius,
    legSamples,
    legAtY,
    footSamples,
    footYaw,
    footProfileA: fA,
    footProfileB: fB,
    fs,
    eyes: cal.eyes,
    head: {
      u: hu,
      rx: (u) => headRX(clamp(u, 0, 1)) * ws,
      rz: (u) => headRZ(clamp(u, 0, 1)) * ws,
      cz: (u) => headCZ(clamp(u, 0, 1)) * ws,
      chinY: y.chin,
      height: headH,
    },
  };
}
