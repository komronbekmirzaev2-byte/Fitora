// FITORA human builder.
//
// Builds the realistic avatar bodies from the MakeHuman base mesh and targets (all CC0 1.0, see public/models/LICENSE-MAKEHUMAN.txt):
//   1. base mesh hm08 + ethnic/gender macro targets + proportion/breast targets  -> rest shape per gender
//   2. universal muscle/weight targets                                            -> 5 builds (slim … broad)
//   3. linear-blend skinning with the MakeHuman default skeleton                 -> natural standing pose (arms down, relaxed fingers)
//   4. normalisation to 1.78 m, feet on y = 0, facing +z
//   5. measurement of every body profile used by the garment fitting system      -> src/engine/HumanGeometry/calibration.json
//   6. per-vertex ambient occlusion, procedural skin masks baked in UV space      -> public/models/human-<gender>.glb, skin-masks.png
//
// Usage:  node scripts/human/build-human.mjs <makehuman data dir>
// The data dir must contain 3dobjs/base.obj, rigs/default.mhskel, rigs/default_weights.mhw and targets/** from
// https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data (see scripts/human/fetch-assets.sh).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseObj, readTarget, applyTarget, loadSkeleton, jointPos } from './mh.mjs';

const DATA = process.argv[2] || '/home/user/mh_cache';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT_MODELS = path.join(ROOT, 'public/models');
const OUT_CAL = path.join(ROOT, 'src/engine/HumanGeometry/calibration.js');
fs.mkdirSync(OUT_MODELS, { recursive: true });

const H_NORM = 1.78;
const FLEX_SIGN = +(process.env.FLEX_SIGN || 1);
const BUILDS = ['slim', 'regular', 'athletic', 'muscular', 'broad'];
const T = (rel) => readTarget(path.join(DATA, 'targets', rel));
const tcache = new Map();
const tgt = (rel) => {
  if (!tcache.has(rel)) tcache.set(rel, T(rel));
  return tcache.get(rel);
};

const obj = parseObj(path.join(DATA, '3dobjs/base.obj'));
const { sk, weights } = loadSkeleton(DATA);
const NV = obj.V.length / 3;

// ------------------------------------------------------------------ shape recipes
const ETH = {
  // face presets: mixes of the three MakeHuman ethnic macro targets (only the head region is kept for faces 1..4)
  0: { caucasian: 0.8, asian: 0.1, african: 0.1 },
  1: { caucasian: 0.35, asian: 0.6, african: 0.05 },
  2: { caucasian: 0.3, asian: 0.05, african: 0.65 },
  3: { caucasian: 0.34, asian: 0.33, african: 0.33 },
  4: { caucasian: 0.55, asian: 0.4, african: 0.05 },
};
// [muscle, weight] in MakeHuman macro space: 0 = min, 0.5 = average, 1 = max
const BUILD_MACRO = {
  male: { slim: [0.45, 0.2], regular: [0.55, 0.42], athletic: [0.78, 0.45], muscular: [0.98, 0.55], broad: [0.6, 0.85] },
  female: { slim: [0.4, 0.18], regular: [0.5, 0.36], athletic: [0.72, 0.4], muscular: [0.9, 0.5], broad: [0.5, 0.82] },
};

/** MakeHuman macro interpolation of the universal muscle/weight targets for one gender. */
function applyUniversal(V, gender, muscle, weight) {
  const mw = muscle < 0.5 ? [['minmuscle', 1 - muscle * 2], ['averagemuscle', muscle * 2]] : [['averagemuscle', 2 - muscle * 2], ['maxmuscle', muscle * 2 - 1]];
  const ww = weight < 0.5 ? [['minweight', 1 - weight * 2], ['averageweight', weight * 2]] : [['averageweight', 2 - weight * 2], ['maxweight', weight * 2 - 1]];
  for (const [m, a] of mw) for (const [w, b] of ww) {
    if (a * b < 1e-4 || (m === 'averagemuscle' && w === 'averageweight')) continue;
    applyTarget(V, tgt(`macrodetails/universal-${gender}-young-${m}-${w}.target`), a * b);
  }
}

function restShape(gender, build, face = 0) {
  const V = obj.V.slice();
  const eth = ETH[face];
  for (const k of Object.keys(eth)) applyTarget(V, tgt(`macrodetails/${k}-${gender}-young.target`), eth[k]);
  const [mu, we] = BUILD_MACRO[gender][build];
  applyUniversal(V, gender, mu, we);
  applyTarget(V, tgt(`macrodetails/proportions/${gender}-young-averagemuscle-averageweight-idealproportions.target`), 0.85);
  if (gender === 'female') applyTarget(V, tgt('breast/female-young-averagemuscle-averageweight-maxcup-maxfirmness.target'), 0.22);
  return V;
}

// ------------------------------------------------------------------ geometry helpers
const v3 = (V, i) => new THREE.Vector3(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]);
const J = (V, name) => new THREE.Vector3(...jointPos(sk, V, name));
const boneHead = (V, b) => J(V, sk.bones[b].head);
const boneTail = (V, b) => J(V, sk.bones[b].tail);

// per-vertex dominant bone & weights
const vWeights = Array.from({ length: NV }, () => []);
for (const [b, list] of Object.entries(weights)) for (const [i, w] of list) if (i < NV) vWeights[i].push([b, w]);
vWeights.forEach((l) => {
  const s = l.reduce((a, [, w]) => a + w, 0) || 1;
  l.forEach((e) => (e[1] /= s));
});
const sumW = (i, pred) => vWeights[i].reduce((a, [b, w]) => a + (pred(b) ? w : 0), 0);
const isArmBone = (b) => /^(upperarm|lowerarm|wrist|finger|metacarpal)/.test(b);
const isHandBone = (b) => /^(wrist|finger|metacarpal)/.test(b);
const isLegBone = (b) => /^(upperleg|lowerleg|foot|toe)/.test(b);
const isFootBone = (b) => /^(foot|toe)/.test(b);
const isHeadBone = (b) => !/^(neck|spine|clavicle|shoulder|breast|pelvis|root)/.test(b) && !isArmBone(b) && !isLegBone(b);

// body faces only (helpers are dropped; eyelashes kept as a separate primitive)
const bodyFaces = obj.faces.filter((f) => f.g === 'body');
const lashFaces = obj.faces.filter((f) => /eyelashes/.test(f.g));
const eyeHelper = { L: new Set(), R: new Set() };
obj.faces.forEach((f) => {
  if (f.g === 'helper-l-eye') f.v.forEach((i) => eyeHelper.L.add(i));
  if (f.g === 'helper-r-eye') f.v.forEach((i) => eyeHelper.R.add(i));
});
const bodyVerts = [...new Set(bodyFaces.flatMap((f) => f.v))].sort((a, b) => a - b);
const bodyEdges = (() => {
  const set = new Set();
  const out = [];
  for (const f of bodyFaces) for (let k = 0; k < f.v.length; k++) {
    const a = f.v[k], b = f.v[(k + 1) % f.v.length];
    const key = a < b ? a * 20000 + b : b * 20000 + a;
    if (set.has(key)) continue;
    set.add(key);
    out.push([a, b]);
  }
  return out;
})();
/** Exact cross-section: intersection points of mesh edges with the plane (p0, n), restricted to edges whose ends pass keep(i). */
function slicePlane(V, p0, n, keep) {
  const out = [];
  for (const [a, b] of bodyEdges) {
    if (!keep(a) || !keep(b)) continue;
    const da = (V[a * 3] - p0.x) * n.x + (V[a * 3 + 1] - p0.y) * n.y + (V[a * 3 + 2] - p0.z) * n.z;
    const db = (V[b * 3] - p0.x) * n.x + (V[b * 3 + 1] - p0.y) * n.y + (V[b * 3 + 2] - p0.z) * n.z;
    if ((da > 0) === (db > 0)) continue;
    const t = da / (da - db);
    out.push({ x: V[a * 3] + (V[b * 3] - V[a * 3]) * t, y: V[a * 3 + 1] + (V[b * 3 + 1] - V[a * 3 + 1]) * t, z: V[a * 3 + 2] + (V[b * 3 + 2] - V[a * 3 + 2]) * t });
  }
  return out;
}

// ------------------------------------------------------------------ skinning / posing
function quatFromTo(a, b) {
  return new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
}

/** Linear blend skinning: rot = { bone: Quaternion (world-space rotation about the bone head) }. */
function poseMatrices(V, rot) {
  const names = Object.keys(sk.bones);
  const M = {};
  const rest = {};
  names.forEach((n) => (rest[n] = boneHead(V, n)));
  const world = (n) => {
    if (M[n]) return M[n];
    const p = sk.bones[n].parent;
    const parent = p ? world(p) : new THREE.Matrix4();
    let local = new THREE.Matrix4();
    if (rot[n]) {
      const h = rest[n];
      local = new THREE.Matrix4().makeTranslation(h.x, h.y, h.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(rot[n])).multiply(new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z));
    }
    M[n] = parent.clone().multiply(local);
    return M[n];
  };
  names.forEach(world);
  return { M };
}
function pose(V, rot) {
  const { M } = poseMatrices(V, rot);
  const out = V.slice();
  const tmp = new THREE.Vector3();
  for (let i = 0; i < NV; i++) {
    const l = vWeights[i];
    if (!l.length) continue;
    let x = 0, y = 0, z = 0;
    const p = v3(V, i);
    for (const [b, w] of l) {
      tmp.copy(p).applyMatrix4(M[b]);
      x += tmp.x * w;
      y += tmp.y * w;
      z += tmp.z * w;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return { V: out, M };
}

/** Composes a rotation for `bone` given in world rest space but applied after its parents' posed rotation. */
function standingPose(V, armDeg) {
  const rot = {};
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const S = boneHead(V, `upperarm01.${side}`);
    const E = boneHead(V, `lowerarm01.${side}`);
    const Wr = boneHead(V, `wrist.${side}`);
    const th = (armDeg * Math.PI) / 180;
    // upper arm: hang down at armDeg from vertical, very slightly behind the torso midline
    const upTarget = new THREE.Vector3(sx * Math.sin(th), -Math.cos(th), -0.02);
    const qUpper = quatFromTo(E.clone().sub(S), upTarget);
    // spread a little of the rotation into the shoulder so the deltoid does not collapse
    const qShoulder = new THREE.Quaternion().slerp(qUpper, 0.18);
    const qUpperRest = qShoulder.clone().invert().multiply(qUpper);
    rot[`shoulder01.${side}`] = qShoulder;
    rot[`upperarm01.${side}`] = qUpperRest;
    // forearm: relaxed 12° elbow flexion forward, small carrying angle outward
    const foreNow = Wr.clone().sub(E).applyQuaternion(qUpper);
    const thF = th + (6 * Math.PI) / 180;
    const foreTarget = new THREE.Vector3(sx * Math.sin(thF), -Math.cos(thF), Math.tan((12 * Math.PI) / 180));
    const qFore = quatFromTo(foreNow, foreTarget);
    rot[`lowerarm01.${side}`] = qFore;
    // forearm pronation: searched numerically so the thumb points forward and the palm faces the thigh
    rot[`lowerarm01.${side}`] = qFore;
    const axis = foreTarget.clone().normalize();
    const thumbTip = (q) => {
      const r = { ...rot, [`lowerarm02.${side}`]: new THREE.Quaternion().slerp(q, 0.7), [`wrist.${side}`]: new THREE.Quaternion().slerp(q, 0.3) };
      return r;
    };
    let best = null;
    for (let a = 0; a < 360; a += 10) {
      const q = new THREE.Quaternion().setFromAxisAngle(axis, (a * Math.PI) / 180);
      const r = thumbTip(q);
      const { M } = poseMatrices(V, r);
      const t = boneTail(V, `finger1-3.${side}`).applyMatrix4(M[`finger1-3.${side}`]);
      const pk = boneTail(V, `finger5-3.${side}`).applyMatrix4(M[`finger5-3.${side}`]);
      const score = t.z - pk.z - Math.abs(t.x - pk.x) * 0.3;
      if (!best || score > best.score) best = { score, q, a };
    }
    rot[`lowerarm02.${side}`] = new THREE.Quaternion().slerp(best.q, 0.7);
    rot[`wrist.${side}`] = new THREE.Quaternion().slerp(best.q, 0.3);
    // relaxed fingers: close the spread towards the middle finger, then flex each phalanx about the hand's lateral axis
    const palmN = new THREE.Vector3().crossVectors(boneHead(V, `metacarpal4.${side}`).sub(boneHead(V, `metacarpal1.${side}`)), boneTail(V, `finger3-1.${side}`).sub(boneHead(V, `wrist.${side}`))).normalize();
    const midDir = boneTail(V, `finger3-1.${side}`).sub(boneHead(V, `finger3-1.${side}`)).normalize();
    for (let f = 1; f <= 5; f++) {
      for (let k = 1; k <= 3; k++) {
        const b = `finger${f}-${k}.${side}`;
        if (!sk.bones[b]) continue;
        const d = boneTail(V, b).sub(boneHead(V, b)).normalize();
        let q = new THREE.Quaternion();
        if (k === 1 && f > 1) {
          const dp = d.clone().projectOnPlane(palmN).normalize();
          const mp = midDir.clone().projectOnPlane(palmN).normalize();
          q = new THREE.Quaternion().slerp(quatFromTo(dp, mp), 0.65);
        }
        const lat = new THREE.Vector3().crossVectors(d, palmN).normalize();
        const deg = f === 1 ? [0, 8, 10][k - 1] : [12, 20, 14][k - 1] + (f - 2) * 3;
        const flex = new THREE.Quaternion().setFromAxisAngle(lat, (deg * Math.PI) / 180 * FLEX_SIGN);
        rot[b] = flex.multiply(q);
      }
    }
  }
  return rot;
}

// ------------------------------------------------------------------ normalisation
function normalise(V) {
  let minY = Infinity, maxY = -Infinity;
  for (const i of bodyVerts) {
    minY = Math.min(minY, V[i * 3 + 1]);
    maxY = Math.max(maxY, V[i * 3 + 1]);
  }
  const k = H_NORM / (maxY - minY);
  // horizontal origin: midpoint of the hip joints
  const hl = boneHead(V, 'upperleg01.L');
  const hr = boneHead(V, 'upperleg01.R');
  const cx = (hl.x + hr.x) / 2;
  const cz = (hl.z + hr.z) / 2;
  const out = new Float64Array(V.length);
  for (let i = 0; i < NV; i++) {
    out[i * 3] = (V[i * 3] - cx) * k;
    out[i * 3 + 1] = (V[i * 3 + 1] - minY) * k;
    out[i * 3 + 2] = (V[i * 3 + 2] - cz) * k;
  }
  return out;
}

// ------------------------------------------------------------------ arm clearance → pose angle
function armClearance(V) {
  // minimum distance from forearm/hand vertices to non-arm body vertices (hips/thighs)
  const cell = 0.03;
  const grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (const i of bodyVerts) {
    if (sumW(i, isArmBone) > 0.05 || sumW(i, (b) => /shoulder|clavicle/.test(b)) > 0.2) continue;
    const k = key(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  let best = Infinity;
  for (const i of bodyVerts) {
    if (sumW(i, (b) => /^(lowerarm|wrist|finger|metacarpal)/.test(b)) < 0.9) continue;
    const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2];
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(`${gx + a},${gy + b},${gz + c}`);
      if (!l) continue;
      for (const j of l) best = Math.min(best, Math.hypot(V[j * 3] - x, V[j * 3 + 1] - y, V[j * 3 + 2] - z));
    }
  }
  return best;
}

function posedBody(gender, build, face = 0) {
  const rest = restShape(gender, build, face);
  let deg = 7;
  let res = null;
  for (; deg <= 22; deg += 1) {
    res = normalise(pose(rest, standingPose(rest, deg)).V);
    if (armClearance(res) > 0.022) break;
  }
  return { V: res, rest, deg };
}

// ------------------------------------------------------------------ measurement for the garment fitting system
function measure(V, deg) {
  const H = H_NORM;
  const pts = bodyVerts.map((i) => ({ i, x: V[i * 3], y: V[i * 3 + 1], z: V[i * 3 + 2], arm: sumW(i, isArmBone), leg: sumW(i, isLegBone), head: sumW(i, isHeadBone), foot: sumW(i, isFootBone) }));
  const UP = new THREE.Vector3(0, 1, 0);
  const band = (list, y) => {
    if (!list._set) list._set = new Set(list.map((p) => p.i));
    return slicePlane(V, new THREE.Vector3(0, y, 0), UP, (i) => list._set.has(i));
  };
  const ext = (sel) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    sel.forEach((p) => {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    });
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, a: (x1 - x0) / 2, b: (z1 - z0) / 2 };
  };
  const nonArm = pts.filter((p) => p.arm < 0.3);
  // crotch: lowest central point between the legs
  const central = nonArm.filter((p) => Math.abs(p.x) < 0.012 && p.y > 0.3 * H && p.y < 0.6 * H);
  const crotchY = Math.min(...central.map((p) => p.y));
  // chin: lowest point of the face front
  const headPts = pts.filter((p) => p.head > 0.5);
  const chinY = Math.min(...headPts.filter((p) => p.z > 0.04 && Math.abs(p.x) < 0.02).map((p) => p.y));

  // torso radii at fractions of height. Below the crotch the "torso" is the envelope of both thighs, as in the parametric model.
  const TY = [];
  for (let f = 0.385; f <= 0.8601; f += 0.0125) TY.push(+f.toFixed(4));
  // Each level stores the convex envelope of the cross-section as a polar radius table around (0, cz) — garments bridge
  // hollows (between the breasts, between the thighs) exactly like real fabric does. Above the shoulder joints the deltoid
  // caps belong to the torso so a garment's shoulders cover them.
  const shoulderJ = (boneHead(V, 'upperarm01.L').y + boneHead(V, 'upperarm01.R').y) / 2;
  const torsoBase = pts.filter((p) => p.head < 0.5 && (p.arm < 0.3 || p.y > shoulderJ - 0.01));
  const NA = 64;
  const torso = TY.map((yf) => {
    const y = yf * H;
    const sel = band(torsoBase, y);
    const e = ext(sel);
    const hull = convexHull(sel.map((p) => [p.x, p.z]));
    const polar = [];
    for (let k = 0; k < NA; k++) {
      const th = (k / NA) * Math.PI * 2;
      polar.push(rayHull(hull, 0, e.cz, Math.cos(th), Math.sin(th)));
    }
    return { yf, rx: Math.max(Math.abs(e.cx - e.a), Math.abs(e.cx + e.a)), rz: e.b, cz: e.cz, polar };
  });

  // legs (side +1 = +x = MakeHuman left)
  const leg = {};
  for (const side of [1, -1]) {
    const lp = nonArm.filter((p) => p.x * side > 0.004 && p.foot < 0.5);
    const rows = [];
    for (let y = crotchY - 0.01; y > 0.06; y -= 0.012) {
      const sel = band(lp, y, 0.006);
      if (sel.length < 8) continue;
      const e = ext(sel);
      rows.push({ y, x: e.cx, z: e.cz, a: e.a, b: e.b });
    }
    leg[side] = rows;
  }
  // ankle point: lower leg bone end
  // feet: local frame below the ankle
  const foot = {};
  for (const side of [1, -1]) {
    const fp = pts.filter((p) => p.foot > 0.5 && p.x * side > 0);
    const ankle = leg[side][leg[side].length - 1];
    let z0 = Infinity, z1 = -Infinity;
    fp.forEach((p) => {
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    });
    // foot axis yaw from heel → toe centroid
    const heel = fp.filter((p) => p.z < z0 + 0.03);
    const toe = fp.filter((p) => p.z > z1 - 0.04);
    const avg = (l, k) => l.reduce((a, p) => a + p[k], 0) / l.length;
    const yaw = Math.atan2(avg(toe, 'x') - avg(heel, 'x'), avg(toe, 'z') - avg(heel, 'z'));
    const ox = avg(heel, 'x');
    const oz = (fp.length ? avg(fp.filter((p) => p.y > 0.06), 'z') : 0) || ankle.z;
    const rows = [];
    const N = 14;
    for (let k = 0; k <= N; k++) {
      const zf = z0 + ((z1 - z0) * k) / N;
      const sel = fp.filter((p) => {
        const lz = (p.z - z0) * Math.cos(yaw) + (p.x - ox) * Math.sin(yaw);
        return Math.abs(lz - (zf - z0)) < 0.009 && p.y < 0.11;
      });
      if (sel.length < 4) continue;
      let y0 = Infinity, y1 = -Infinity, w0 = Infinity, w1 = -Infinity;
      sel.forEach((p) => {
        const lx = (p.x - ox) * Math.cos(yaw) - (p.z - z0) * Math.sin(yaw);
        y0 = Math.min(y0, p.y);
        y1 = Math.max(y1, p.y);
        w0 = Math.min(w0, lx);
        w1 = Math.max(w1, lx);
      });
      rows.push({ z: zf - oz, a: (w1 - w0) / 2, b: (y1 - y0) / 2, yc: (y0 + y1) / 2, xc: (w0 + w1) / 2 });
    }
    foot[side] = { rows, yaw, ox, oz, sole: Math.min(...fp.map((p) => p.y)) };
  }

  // arms: centre line and radii perpendicular to the arm, from the shoulder joint to the wrist
  const arm = {};
  for (const side of [1, -1]) {
    const nm = side > 0 ? 'L' : 'R';
    const S = boneHead(V, `upperarm01.${nm}`);
    const E = boneHead(V, `lowerarm01.${nm}`);
    const W = boneHead(V, `wrist.${nm}`);
    const fdir = W.clone().sub(E).normalize();
    const ap = pts.filter((p) => p.x * side > 0 && p.arm > 0.45 && new THREE.Vector3(p.x, p.y, p.z).sub(W).dot(fdir) < 0.004);
    const apSet = new Set(ap.map((p) => p.i));
    const Lu = S.distanceTo(E);
    const Lf = E.distanceTo(W);
    const rows = [];
    const NS = 16;
    for (let k = 0; k <= NS; k++) {
      const sn = k / NS;
      const along = sn * (Lu + Lf);
      const [A, B, l0] = along <= Lu ? [S, E, along] : [E, W, along - Lu];
      const L = A.distanceTo(B);
      const t = B.clone().sub(A).normalize();
      const c = A.clone().addScaledVector(t, l0);
      const right = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 0, 1)).normalize();
      const up = new THREE.Vector3().crossVectors(right, t).normalize();
      const sel = slicePlane(V, c, t, (i) => apSet.has(i) && Math.hypot(V[i * 3] - c.x, V[i * 3 + 1] - c.y, V[i * 3 + 2] - c.z) < 0.14);
      let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity;
      sel.forEach((p) => {
        const d = new THREE.Vector3(p.x, p.y, p.z).sub(c);
        r0 = Math.min(r0, d.dot(right));
        r1 = Math.max(r1, d.dot(right));
        u0 = Math.min(u0, d.dot(up));
        u1 = Math.max(u1, d.dot(up));
      });
      if (!sel.length) continue;
      const cc = c.clone().addScaledVector(right, (r0 + r1) / 2).addScaledVector(up, (u0 + u1) / 2);
      rows.push({ sn, c: [cc.x, cc.y, cc.z], a: (r1 - r0) / 2, b: (u1 - u0) / 2 });
    }
    arm[side] = { rows, S: [S.x, S.y, S.z], E: [E.x, E.y, E.z], W: [W.x, W.y, W.z] };
  }

  // neck between the torso top and the chin
  // the neck column: no arm, no face/jaw, close to the midline (the trapezius slope is part of the torso table)
  const neckPts = pts.filter((p) => p.arm < 0.1 && p.head < 0.5 && Math.abs(p.x) < 0.075);
  const neck = [];
  for (let y = 0.82 * H; y <= chinY + 0.03; y += 0.008) {
    const sel = band(neckPts, y, 0.005);
    if (sel.length < 8) continue;
    const e = ext(sel);
    neck.push({ y, a: e.a, b: e.b, cz: e.cz });
  }
  // head profile, u = 0 at the chin, 1 at the crown. Ears are excluded from the width (hair wraps the skull, not the ears).
  const crown = Math.max(...pts.map((p) => p.y));
  const head = [];
  const headOnly = pts.filter((p) => p.head > 0.4 && p.y > chinY - 0.02);
  for (let k = 0; k <= 20; k++) {
    const u = k / 20;
    const y = chinY + (crown - chinY) * u;
    const sel = band(headOnly, y, 0.006);
    if (sel.length < 6) continue;
    const e = ext(sel);
    const back = sel.filter((p) => p.z < e.cz - e.b * 0.25);
    const rx = back.length > 4 ? Math.max(...back.map((p) => Math.abs(p.x))) : e.a;
    head.push({ u, rx: Math.min(e.a, rx * 1.02), rz: e.b, cz: e.cz });
  }
  const kneeY = (boneHead(V, 'lowerleg01.L').y + boneHead(V, 'lowerleg01.R').y) / 2;
  const ankleY = (boneHead(V, 'foot.L').y + boneHead(V, 'foot.R').y) / 2;
  const shoulderY = (boneHead(V, 'upperarm01.L').y + boneHead(V, 'upperarm01.R').y) / 2;
  return { torso, leg, foot, arm, neck, head, crotchY, chinY, crown, kneeY, ankleY, shoulderY, armDeg: deg };
}

function convexHull(points) {
  const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of P) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up = [];
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** Distance from (cx, cz) along (dx, dz) to the boundary of a convex polygon containing the point. */
function rayHull(hull, cx, cz, dx, dz) {
  let best = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - cx) * ez - (a[1] - cz) * ex) / den;
    const u = ((a[0] - cx) * dz - (a[1] - cz) * dx) / den;
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

// ------------------------------------------------------------------ export mesh (UV-split vertices)
function buildIndexMap(faces) {
  const map = new Map();
  const src = [];
  const uv = [];
  const tris = [];
  for (const f of faces) {
    const ids = f.v.map((vi, k) => {
      const ti = f.t[k];
      const key = vi * 100000 + ti;
      if (!map.has(key)) {
        map.set(key, src.length);
        src.push(vi);
        uv.push(obj.VT[ti * 2], 1 - obj.VT[ti * 2 + 1]); // glTF: origin top-left
      }
      return map.get(key);
    });
    for (let k = 1; k < ids.length - 1; k++) tris.push(ids[0], ids[k], ids[k + 1]);
  }
  return { src, uv, tris };
}

function smoothNormals(V, faces, src) {
  // area-weighted normals on the welded (original) topology so UV seams stay invisible
  const acc = new Float64Array(NV * 3);
  for (const f of faces) {
    const n = f.v.length;
    for (let k = 0; k < n; k++) {
      const a = f.v[k], b = f.v[(k + 1) % n], c = f.v[(k + n - 1) % n];
      const pa = v3(V, a), pb = v3(V, b), pc = v3(V, c);
      const nn = new THREE.Vector3().crossVectors(pb.sub(pa), pc.sub(pa));
      acc[a * 3] += nn.x;
      acc[a * 3 + 1] += nn.y;
      acc[a * 3 + 2] += nn.z;
    }
  }
  const out = new Float32Array(src.length * 3);
  src.forEach((vi, k) => {
    const l = Math.hypot(acc[vi * 3], acc[vi * 3 + 1], acc[vi * 3 + 2]) || 1;
    out[k * 3] = acc[vi * 3] / l;
    out[k * 3 + 1] = acc[vi * 3 + 1] / l;
    out[k * 3 + 2] = acc[vi * 3 + 2] / l;
  });
  return out;
}

function bakeAO(V, faces, src, normals) {
  const map = buildIndexMap(faces);
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(map.src.length * 3);
  map.src.forEach((vi, k) => P.set([V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]], k * 3));
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(map.tris);
  const bvh = new MeshBVH(g);
  const ray = new THREE.Ray();
  const dirs = [];
  const N = 48;
  for (let i = 0; i < N; i++) {
    // cosine-weighted hemisphere (Fibonacci)
    const u = (i + 0.5) / N;
    const r = Math.sqrt(u);
    const phi = i * 2.39996323;
    dirs.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - u)]);
  }
  const ao = new Float32Array(src.length);
  const cacheByVi = new Map();
  src.forEach((vi, k) => {
    if (cacheByVi.has(vi)) return (ao[k] = cacheByVi.get(vi));
    const n = new THREE.Vector3(normals[k * 3], normals[k * 3 + 1], normals[k * 3 + 2]);
    const t = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const b1 = new THREE.Vector3().crossVectors(n, t).normalize();
    const b2 = new THREE.Vector3().crossVectors(n, b1);
    const o = v3(V, vi).addScaledVector(n, 0.0012);
    let occ = 0;
    for (const [x, y, z] of dirs) {
      ray.origin.copy(o);
      ray.direction.set(0, 0, 0).addScaledVector(b1, x).addScaledVector(b2, y).addScaledVector(n, z).normalize();
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
      if (hit && hit.distance < 0.25) occ += 1 - hit.distance / 0.25;
    }
    const v = 1 - (occ / N) * 1.25;
    const res = Math.max(0.25, Math.min(1, v));
    cacheByVi.set(vi, res);
    ao[k] = res;
  });
  return ao;
}

function bakeThickness(V, faces, src, normals) {
  const map = buildIndexMap(faces);
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(map.src.length * 3);
  map.src.forEach((vi, k) => P.set([V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]], k * 3));
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(map.tris);
  const bvh = new MeshBVH(g);
  const ray = new THREE.Ray();
  const out = new Float32Array(src.length);
  src.forEach((vi, k) => {
    const n = new THREE.Vector3(normals[k * 3], normals[k * 3 + 1], normals[k * 3 + 2]);
    ray.origin.copy(v3(V, vi)).addScaledVector(n, -0.0015);
    ray.direction.copy(n).negate();
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    out[k] = hit ? hit.distance : 0.2;
  });
  return out;
}

// ------------------------------------------------------------------ skin masks baked in UV space
// R: eyebrow hair density, G: lip colour, B: flush (cheeks, nose, ears, knuckles, elbows, knees), A unused (RGB PNG)
function bakeMasks(V, faces, size = 1024) {
  const map = buildIndexMap(faces);
  const L = (n) => boneHead(V, n);
  const eyeL = L('eye.L'), eyeR = L('eye.R');
  const H = H_NORM;
  // landmarks from the lip bones' weight centroids
  const centroid = (bones) => {
    let x = 0, y = 0, z = 0, s = 0;
    for (const b of bones) for (const [i, w] of weights[b] || []) {
      if (i >= NV) continue;
      x += V[i * 3] * w;
      y += V[i * 3 + 1] * w;
      z += V[i * 3 + 2] * w;
      s += w;
    }
    return new THREE.Vector3(x / s, y / s, z / s);
  };
  const lipUp = centroid(['oris01']);
  const lipLo = centroid(['oris05']);
  const mouth = lipUp.clone().lerp(lipLo, 0.5);
  const lipW = Math.abs(centroid(['oris03.L']).x - centroid(['oris03.R']).x) * 0.62 + 0.004;
  const headW = Math.abs(eyeL.x - eyeR.x);
  const val = (p, nrm) => {
    let brow = 0, lip = 0, flush = 0;
    // eyebrows: an arch above each eye, denser and thicker at the inner end, with hair-like streaks
    for (const e of [eyeL, eyeR]) {
      const sx = Math.sign(e.x);
      const dx = (p.x - e.x) * sx; // + outward
      const u = dx / (headW * 0.62); // −0.75 … 0.85 along the brow
      if (u < -0.62 || u > 0.92 || p.z < e.z - 0.012) continue;
      const yArch = e.y + headW * (0.27 + 0.06 * Math.cos(u * 1.9 - 0.5)) - headW * 0.03 * Math.max(0, u - 0.4);
      const thick = headW * (0.075 - 0.03 * Math.max(0, u));
      const d = Math.abs(p.y - yArch) / thick;
      const ends = Math.min(1, (u + 0.62) / 0.2) * Math.min(1, (0.92 - u) / 0.25);
      // hair-like streaks that run along the brow and lean outward
      const hair = 0.9 + 0.1 * Math.sin(u * 70);
      brow = Math.max(brow, Math.max(0, 1 - Math.pow(d, 2.2)) * ends * hair * 0.85);
    }
    // lips
    {
      const dx = (p.x - mouth.x) / lipW;
      const up = p.y >= mouth.y;
      const hh = up ? Math.abs(lipUp.y - mouth.y) * 2.1 + 0.002 : Math.abs(lipLo.y - mouth.y) * 2.0 + 0.002;
      const dy = (p.y - mouth.y) / hh;
      // cupid's bow on the upper lip
      const bow = up ? 0.25 * Math.exp(-Math.pow(dx / 0.18, 2)) : 0;
      const r = Math.pow(Math.abs(dx), 2.4) + Math.pow(Math.abs(dy) * (1 + bow), 2);
      if (p.z > mouth.z - 0.015) lip = Math.max(0, Math.min(1, (1 - r) * 3));
    }
    // flush
    const g = (c, s) => Math.exp(-p.distanceToSquared(c) / (s * s));
    const cheekL = eyeL.clone().add(new THREE.Vector3(headW * 0.12, -headW * 0.55, -0.005));
    const cheekR = eyeR.clone().add(new THREE.Vector3(-headW * 0.12, -headW * 0.55, -0.005));
    const nose = new THREE.Vector3(0, (eyeL.y + mouth.y) / 2 - 0.004, eyeL.z + 0.03);
    flush = Math.max(g(cheekL, 0.028) * 0.7, g(cheekR, 0.028) * 0.7, g(nose, 0.018) * 0.55);
    const earL = new THREE.Vector3(headW * 1.15, eyeL.y - 0.01, eyeL.z - 0.09);
    const earR = new THREE.Vector3(-headW * 1.15, eyeL.y - 0.01, eyeL.z - 0.09);
    flush = Math.max(flush, g(earL, 0.03) * 0.6, g(earR, 0.03) * 0.6);
    for (const s of ['L', 'R']) {
      flush = Math.max(flush, g(L(`lowerarm01.${s}`), 0.035) * 0.35, g(L(`lowerleg01.${s}`), 0.05) * 0.3);
      for (let f = 2; f <= 5; f++) flush = Math.max(flush, g(L(`finger${f}-1.${s}`), 0.012) * 0.45, g(L(`finger${f}-3.${s}`), 0.012) * 0.35);
    }
    return [brow, lip, flush];
  };
  const img = new Float32Array(size * size * 3);
  const cnt = new Float32Array(size * size);
  const tris = map.tris;
  const P = (k) => v3(V, map.src[k]);
  for (let t = 0; t < tris.length; t += 3) {
    const ids = [tris[t], tris[t + 1], tris[t + 2]];
    const uv = ids.map((k) => [map.uv[k * 2] * size, map.uv[k * 2 + 1] * size]);
    const ps = ids.map(P);
    const minX = Math.max(0, Math.floor(Math.min(...uv.map((q) => q[0]))) - 1);
    const maxX = Math.min(size - 1, Math.ceil(Math.max(...uv.map((q) => q[0]))) + 1);
    const minY = Math.max(0, Math.floor(Math.min(...uv.map((q) => q[1]))) - 1);
    const maxY = Math.min(size - 1, Math.ceil(Math.max(...uv.map((q) => q[1]))) + 1);
    // only faces near landmarks matter for most masks; skip faces far below the neck unless flush applies (limbs)
    const [a, b, c] = uv;
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5;
      let w1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den;
      let w2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den;
      let w3 = 1 - w1 - w2;
      const pad = -0.06; // dilate a little to avoid seams
      if (w1 < pad || w2 < pad || w3 < pad) continue;
      w1 = Math.max(0, w1); w2 = Math.max(0, w2); w3 = Math.max(0, w3);
      const s = w1 + w2 + w3;
      const p = ps[0].clone().multiplyScalar(w1 / s).addScaledVector(ps[1], w2 / s).addScaledVector(ps[2], w3 / s);
      const v = val(p);
      const o = y * size + x;
      img[o * 3] += v[0]; img[o * 3 + 1] += v[1]; img[o * 3 + 2] += v[2];
      cnt[o] += 1;
    }
  }
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * size + x;
      const n = cnt[o] || 1;
      for (let k = 0; k < 3; k++) raw[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(Math.min(1, img[o * 3 + k] / n) * 255);
    }
  }
  return encodePNG(size, size, raw);
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function encodePNG(w, h, raw) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------------ minimal GLB writer (positions quantised to int16 via KHR_mesh_quantization)
function writeGLB(file, prims, extras) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const add = (typed, opts) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(opts.target ? { target: opts.target } : {}) });
    chunks.push(buf, Buffer.alloc(pad));
    offset += buf.length + pad;
    accessors.push({ bufferView: bufferViews.length - 1, ...opts.acc });
    return accessors.length - 1;
  };
  const minmax = (arr, n) => {
    const mn = Array(n).fill(Infinity), mx = Array(n).fill(-Infinity);
    for (let i = 0; i < arr.length; i++) {
      const k = i % n;
      mn[k] = Math.min(mn[k], arr[i]);
      mx[k] = Math.max(mx[k], arr[i]);
    }
    return { min: mn, max: mx };
  };
  const meshes = [];
  const nodes = [];
  for (const p of prims) {
    const attrs = {};
    const count = p.position.length / 3;
    attrs.POSITION = add(p.position, { target: 34962, acc: { componentType: 5126, count, type: 'VEC3', ...minmax(p.position, 3) } });
    attrs.NORMAL = add(p.normal, { target: 34962, acc: { componentType: 5126, count, type: 'VEC3' } });
    if (p.uv) attrs.TEXCOORD_0 = add(p.uv, { target: 34962, acc: { componentType: 5126, count, type: 'VEC2' } });
    if (p.color) attrs.COLOR_0 = add(p.color, { target: 34962, acc: { componentType: 5121, normalized: true, count, type: 'VEC4' } });
    if (p.weld) attrs._WELD = add(p.weld, { target: 34962, acc: { componentType: 5123, count, type: 'SCALAR' } });
    const targets = (p.morphs || []).map((m) => ({ POSITION: add(m.delta, { acc: { componentType: 5126, count, type: 'VEC3', ...minmax(m.delta, 3) } }) }));
    const idx = count > 65535 ? new Uint32Array(p.index) : new Uint16Array(p.index);
    const index = add(idx, { target: 34963, acc: { componentType: count > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' } });
    const prim = { attributes: attrs, indices: index, mode: 4 };
    if (targets.length) prim.targets = targets;
    meshes.push({ name: p.name, primitives: [prim], ...(targets.length ? { weights: targets.map(() => 0), extras: { targetNames: p.morphs.map((m) => m.name) } } : {}) });
    nodes.push({ name: p.name, mesh: meshes.length - 1 });
  }
  const bin = Buffer.concat(chunks);
  const json = {
    asset: { version: '2.0', generator: 'FITORA build-human.mjs (MakeHuman CC0 assets)', copyright: 'Base mesh, targets and skeleton weights: MakeHuman, CC0 1.0' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i), extras }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(js.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jh, js, bh, bin]));
  return 12 + 16 + js.length + bin.length;
}

// ------------------------------------------------------------------ main
const calibration = { version: 2, height: H_NORM, source: 'MakeHuman hm08 (CC0)', genders: {} };
const bodyMap = buildIndexMap(bodyFaces);
const lashMap = buildIndexMap(lashFaces);
let masksDone = false;

for (const gender of ['male', 'female']) {
  console.log(`[${gender}] building…`);
  const posed = {};
  calibration.genders[gender] = { builds: {} };
  for (const b of BUILDS) {
    posed[b] = posedBody(gender, b, 0);
    calibration.genders[gender].builds[b] = measure(posed[b].V, posed[b].deg);
    console.log(`  ${b}: arms ${posed[b].deg}°`);
  }
  const base = posed.regular.V;
  // faces: deltas of head-weighted vertices only, computed in the regular posed space
  const headMask = new Float32Array(NV);
  for (let i = 0; i < NV; i++) headMask[i] = Math.min(1, sumW(i, isHeadBone) * 1.2 + sumW(i, (b) => /^neck0[23]/.test(b)) * 0.6);
  const faceDeltas = [];
  for (let f = 1; f <= 4; f++) {
    const rest = restShape(gender, 'regular', f);
    const V = normalise(pose(rest, standingPose(rest, posed.regular.deg)).V);
    // re-anchor at the neck so the head does not drift
    const d = new Float32Array(bodyMap.src.length * 3);
    bodyMap.src.forEach((vi, k) => {
      const m = headMask[vi];
      d[k * 3] = (V[vi * 3] - base[vi * 3]) * m;
      d[k * 3 + 1] = (V[vi * 3 + 1] - base[vi * 3 + 1]) * m;
      d[k * 3 + 2] = (V[vi * 3 + 2] - base[vi * 3 + 2]) * m;
    });
    faceDeltas.push({ name: `face${f}`, delta: d });
  }
  const P = new Float32Array(bodyMap.src.length * 3);
  bodyMap.src.forEach((vi, k) => P.set([base[vi * 3], base[vi * 3 + 1], base[vi * 3 + 2]], k * 3));
  const N = smoothNormals(base, bodyFaces, bodyMap.src);
  console.log('  baking AO…');
  const ao = bakeAO(base, bodyFaces, bodyMap.src, N);
  const thick = bakeThickness(base, bodyFaces, bodyMap.src, N);
  // COLOR_0: rgb = ambient occlusion, alpha = local body thickness along −normal (0…0.2 m), used by the garment fitting pass
  const C = new Uint8Array(bodyMap.src.length * 4);
  ao.forEach((a, k) => C.set([Math.round(a * 255), Math.round(a * 255), Math.round(a * 255), Math.round(Math.min(1, thick[k] / 0.2) * 255)], k * 4));
  const morphs = BUILDS.filter((b) => b !== 'regular').map((b) => {
    const V = posed[b].V;
    const d = new Float32Array(bodyMap.src.length * 3);
    bodyMap.src.forEach((vi, k) => {
      d[k * 3] = V[vi * 3] - base[vi * 3];
      d[k * 3 + 1] = V[vi * 3 + 1] - base[vi * 3 + 1];
      d[k * 3 + 2] = V[vi * 3 + 2] - base[vi * 3 + 2];
    });
    return { name: b, delta: d };
  });
  // eyelashes follow the head (they are not part of any build morph beyond the head motion, which is tiny)
  const LP = new Float32Array(lashMap.src.length * 3);
  lashMap.src.forEach((vi, k) => LP.set([base[vi * 3], base[vi * 3 + 1], base[vi * 3 + 2]], k * 3));
  const LN = smoothNormals(base, lashFaces, lashMap.src);
  // eyes: centre and radius from the MakeHuman eye helpers, per build (eyes barely move between builds)
  const eyes = {};
  for (const [s, set] of [['L', eyeHelper.L], ['R', eyeHelper.R]]) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const i of set) {
      x0 = Math.min(x0, base[i * 3]); x1 = Math.max(x1, base[i * 3]);
      y0 = Math.min(y0, base[i * 3 + 1]); y1 = Math.max(y1, base[i * 3 + 1]);
      z0 = Math.min(z0, base[i * 3 + 2]); z1 = Math.max(z1, base[i * 3 + 2]);
    }
    eyes[s] = { c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r: Math.max(x1 - x0, y1 - y0, z1 - z0) / 2 };
  }
  calibration.genders[gender].eyes = eyes;
  const weld = new Uint16Array(bodyMap.src);
  const size = writeGLB(
    path.join(OUT_MODELS, `human-${gender}.glb`),
    [
      { name: 'body', position: P, normal: N, uv: new Float32Array(bodyMap.uv), color: C, weld, index: bodyMap.tris, morphs: [...morphs, ...faceDeltas] },
      { name: 'lashes', position: LP, normal: LN, uv: new Float32Array(lashMap.uv), index: lashMap.tris },
    ],
    { eyes, builds: BUILDS }
  );
  console.log(`  wrote human-${gender}.glb (${(size / 1024).toFixed(0)} KB)`);
  if (!masksDone) {
    fs.writeFileSync(path.join(OUT_MODELS, 'skin-masks.png'), bakeMasks(base, bodyFaces, 1024));
    masksDone = true;
    console.log('  wrote skin-masks.png');
  }
}
// round numbers to keep the JSON small
const round = (k, v) => (typeof v === 'number' ? Math.round(v * 100000) / 100000 : v);
fs.writeFileSync(OUT_CAL, '// Generated by scripts/human/build-human.mjs — body profiles measured from the realistic avatar (do not edit).\nexport default ' + JSON.stringify(calibration, round) + ';\n');
console.log('wrote', OUT_CAL);
