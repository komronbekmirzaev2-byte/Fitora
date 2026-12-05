// Face features are separate meshes placed *on* the head by ray-casting against the real head surface,
// so nothing floats or sinks regardless of height/gender/face preset.
import * as THREE from 'three';
import { tubeGeometry } from '../HumanGeometry/mesh.js';
import { getPlainMaterial, getSkinMaterial } from '../FabricMaterials/index.js';
import { lerp, smoothstep } from '../../utils/math.js';

export const FACE_PRESETS = [
  { name: 'Alex', eye: 1.0, spacing: 1.0, iris: '#5b7c99', nose: 1.0, noseW: 1.0, lip: 1.0, brow: 1.0, tilt: 0.0, ear: 1.0 },
  { name: 'Mira', eye: 1.12, spacing: 1.02, iris: '#4f7a4f', nose: 0.85, noseW: 0.9, lip: 1.2, brow: 0.85, tilt: 0.1, ear: 0.9 },
  { name: 'Dani', eye: 0.94, spacing: 0.96, iris: '#6a4a2f', nose: 1.15, noseW: 1.1, lip: 0.95, brow: 1.2, tilt: -0.05, ear: 1.05 },
  { name: 'Sora', eye: 1.04, spacing: 1.06, iris: '#2f2a26', nose: 0.9, noseW: 0.95, lip: 1.05, brow: 0.95, tilt: 0.14, ear: 0.95 },
  { name: 'Leo', eye: 0.98, spacing: 1.0, iris: '#7b8f86', nose: 1.05, noseW: 1.05, lip: 0.9, brow: 1.1, tilt: -0.02, ear: 1.1 },
];

const v3 = (x, y, z) => [x, y, z];

export function buildFace(model, headGeometry, faceIndex, hairColor, skinColor) {
  const cfg = FACE_PRESETS[faceIndex % FACE_PRESETS.length];
  const hsc = model.hsc;
  const fem = model.fem;
  const group = new THREE.Group();
  group.name = 'face';

  const hit = new THREE.Mesh(headGeometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  hit.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const front = (x, y) => {
    ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    const r = ray.intersectObject(hit, false);
    return r.length ? r[0].point.z : 0.09 * hsc;
  };
  const side = (z, y) => {
    ray.set(new THREE.Vector3(1, y, z), new THREE.Vector3(-1, 0, 0));
    const r = ray.intersectObject(hit, false);
    return r.length ? r[0].point.x : 0.08 * hsc;
  };
  const yAt = (u) => model.y.chin + u * model.headH;

  const skin = getSkinMaterial(skinColor);
  const eyeY = yAt(0.5);
  const eyeX = 0.031 * hsc * cfg.spacing * (fem ? 0.97 : 1);
  const r = 0.0135 * hsc * cfg.eye * (fem ? 1.05 : 1);

  // ---- eyes
  const scleraMat = getPlainMaterial('#f3f0ea', { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
  const irisMat = getPlainMaterial(cfg.iris, { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const pupilMat = getPlainMaterial('#050505', { roughness: 0.2, clearcoat: 1 });
  const orient = (g) => {
    g.rotateX(Math.PI / 2); // pole +y -> +z
    return g;
  };
  for (const sx of [-1, 1]) {
    const x = sx * eyeX;
    const zs = front(x, eyeY);
    const eye = new THREE.Group();
    eye.position.set(x, eyeY, zs - r + 0.0042 * hsc);
    eye.add(new THREE.Mesh(orient(new THREE.SphereGeometry(r, 32, 24)), scleraMat));
    eye.add(new THREE.Mesh(orient(new THREE.SphereGeometry(r * 1.004, 32, 12, 0, Math.PI * 2, 0, 0.5)), irisMat));
    eye.add(new THREE.Mesh(orient(new THREE.SphereGeometry(r * 1.008, 24, 8, 0, Math.PI * 2, 0, 0.2)), pupilMat));
    // eyelids: spherical zones of skin slightly larger than the eyeball
    const lidUp = new THREE.Mesh(orient(new THREE.SphereGeometry(r * 1.07, 32, 16, Math.PI, Math.PI, 0, 1.55)), skin);
    lidUp.rotation.x = -0.52 + cfg.tilt * 0.0;
    const lidDn = new THREE.Mesh(orient(new THREE.SphereGeometry(r * 1.06, 32, 16, 0, Math.PI, 0, 1.55)), skin);
    lidDn.rotation.x = 0.62;
    eye.add(lidUp, lidDn);
    eye.rotation.y = sx * 0.08; // slight outward gaze avoids the "stare"
    eye.rotation.z = -sx * cfg.tilt * 0.35;
    group.add(eye);

    // lash line + lower lash line following the eyeball surface
    const lashMat = getPlainMaterial('#141110', { roughness: 0.7 });
    const arcPts = [];
    const M = 12;
    for (let i = 0; i < M; i++) {
      const f = lerp(-0.82, 0.82, i / (M - 1));
      const ex = f * r * 1.3;
      const ey = r * (0.3 + 0.2 * (1 - f * f) - 0.12 * f * f * Math.sign(sx * f + 0.0001) * 0);
      const ez = Math.sqrt(Math.max(1e-6, (r * 1.075) ** 2 - ex * ex - ey * ey));
      arcPts.push({ c: v3(x + ex * 1.0, eyeY + ey, zs - r + 0.0042 * hsc + ez), a: 0.0009 * hsc * (fem ? 1.4 : 1), b: 0.0009 * hsc * (fem ? 1.4 : 1) });
    }
    group.add(new THREE.Mesh(tubeGeometry(arcPts, { radial: 6, ref: [0, 1, 0], capSteps: 2 }), lashMat));
  }

  // ---- brows
  const browMat = getPlainMaterial(hairColor, { roughness: 0.7, sheen: 0.4 });
  const browY = yAt(0.585);
  for (const sx of [-1, 1]) {
    const pts = [];
    const M = 12;
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const bx = lerp(0.011, 0.052, f) * hsc * cfg.spacing;
      const arch = 0.0075 * Math.sin(Math.PI * Math.pow(f, 0.8)) * (fem ? 1.2 : 0.8) + cfg.tilt * 0.01 * f;
      const by = browY + arch - 0.003 * f;
      const bz = front(sx * bx, by) + 0.0018;
      const th = (0.0046 * (1 - 0.55 * f) + 0.0012) * hsc * cfg.brow * (fem ? 0.8 : 1);
      pts.push({ c: v3(sx * bx, by, bz), a: 0.0023 * hsc * cfg.brow, b: th });
    }
    group.add(new THREE.Mesh(tubeGeometry(pts, { radial: 10, ref: [0, 1, 0], capSteps: 3 }), browMat));
  }

  // ---- nose (bridge → tip loft, wings, nostrils)
  const tipY = yAt(0.345);
  const bridgeY = yAt(0.52);
  const zTip = front(0, tipY) + 0.0245 * hsc * cfg.nose;
  const zBridge = front(0, bridgeY) + 0.002;
  const nosePts = [];
  const NN = 12;
  for (let i = 0; i < NN; i++) {
    const f = i / (NN - 1);
    const ny = lerp(bridgeY, tipY, f);
    const nz = lerp(zBridge, zTip, Math.pow(f, 1.25)) - (1 - f) * 0.0;
    const hw = (lerp(0.0045, 0.0072, f) + 0.004 * Math.exp(-Math.pow((f - 0.97) / 0.07, 2))) * hsc * cfg.noseW;
    const hd = lerp(0.0035, 0.0105, f) * hsc * cfg.nose;
    nosePts.push({ c: v3(0, ny, nz - hd * 0.55), a: hw, b: hd });
  }
  group.add(new THREE.Mesh(tubeGeometry(nosePts, { radial: 20, ref: [0, 0, 1], capSteps: 4 }), skin));
  const nostrilMat = getPlainMaterial('#2a1512', { roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);
    wing.scale.set(0.0062 * hsc * cfg.noseW, 0.0075 * hsc, 0.0072 * hsc);
    wing.position.set(sx * 0.0112 * hsc * cfg.noseW, tipY + 0.0028 * hsc, zTip - 0.0105 * hsc);
    group.add(wing);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), nostrilMat);
    nostril.scale.set(0.0038 * hsc, 0.0022 * hsc, 0.0042 * hsc);
    nostril.position.set(sx * 0.0068 * hsc * cfg.noseW, tipY - 0.0045 * hsc, zTip - 0.0075 * hsc);
    group.add(nostril);
  }

  // ---- mouth
  const mouthY = yAt(0.215);
  const mw = 0.026 * hsc * (fem ? 0.97 : 1.03);
  const lipTint = new THREE.Color(skinColor).lerp(new THREE.Color('#b4504d'), fem ? 0.5 : 0.36).getStyle();
  const lipMat = getPlainMaterial(lipTint, { roughness: 0.38, sheen: 0.4, clearcoat: 0.25 });
  const lipPath = (yOff, thick, depth, amp) => {
    const p = [];
    const M = 16;
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const x = lerp(-mw, mw, f);
      const e = Math.sin(Math.PI * f);
      const y = mouthY + yOff + amp * Math.pow(Math.abs(Math.cos(Math.PI * f)), 1.5) * -0.0 + (1 - e) * 0.0016 * (yOff > 0 ? 1 : 0.4);
      const z = front(x, y) + depth * 0.4;
      p.push({ c: v3(x, y, z), a: depth * (0.6 + 0.4 * e) * cfg.lip, b: thick * (0.25 + 0.75 * Math.pow(e, 0.7)) * cfg.lip });
    }
    return p;
  };
  const upper = tubeGeometry(lipPath(0.0026 * hsc, 0.0047 * hsc, 0.0042 * hsc, 0), { radial: 12, ref: [0, 1, 0], capSteps: 3 });
  const lower = tubeGeometry(lipPath(-0.0044 * hsc, 0.0062 * hsc, 0.0048 * hsc, 0), { radial: 12, ref: [0, 1, 0], capSteps: 3 });
  group.add(new THREE.Mesh(upper, lipMat), new THREE.Mesh(lower, lipMat));
  const seamPts = [];
  for (let i = 0; i < 14; i++) {
    const f = i / 13;
    const x = lerp(-mw * 1.02, mw * 1.02, f);
    const y = mouthY - 0.0002 + (0.0016 * Math.pow(2 * f - 1, 2));
    seamPts.push({ c: v3(x, y, front(x, y) + 0.0016 * hsc), a: 0.0009 * hsc, b: 0.0011 * hsc });
  }
  group.add(new THREE.Mesh(tubeGeometry(seamPts, { radial: 6, ref: [0, 1, 0], capSteps: 2 }), getPlainMaterial('#3b1d1d', { roughness: 0.8 })));

  // ---- ears
  const earY = yAt(0.45);
  const earZ = model.headZ - 0.004 * hsc;
  for (const sx of [-1, 1]) {
    const xh = side(earZ, earY) * 1; // x on +x side
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), skin);
    ear.scale.set(0.0058 * hsc * cfg.ear, 0.0285 * hsc * cfg.ear, 0.0195 * hsc * cfg.ear);
    ear.position.set(sx * (Math.abs(xh) + 0.0024 * hsc), earY, earZ);
    ear.rotation.y = sx * 0.4;
    ear.rotation.x = -0.12;
    group.add(ear);
  }

  hit.material.dispose();
  group.userData.faceCfg = cfg;
  return group;
}
