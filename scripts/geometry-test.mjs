// Geometry sanity tests (run with: npm run test:geometry)
import * as THREE from 'three';
import { buildAvatarGroup } from '../src/engine/AvatarGenerator/index.js';
import { HAIR_STYLE_KEYS } from '../src/engine/HairGenerator/index.js';
import { TOP_KEYS } from '../src/engine/ClothingGenerator/tops.js';
import { BOTTOM_KEYS } from '../src/engine/ClothingGenerator/bottoms.js';
import { SHOE_KEYS } from '../src/engine/SneakerGenerator/index.js';
import { ACCESSORY_KEYS } from '../src/engine/ClothingGenerator/accessories.js';
import { SIZES } from '../src/engine/ClothingGenerator/kit.js';

let failures = 0;
const fail = (m) => { failures++; console.log('  FAIL', m); };

function checkGeometry(g, label) {
  const pos = g.getAttribute('position').array;
  const nor = g.getAttribute('normal').array;
  const uv = g.getAttribute('uv')?.array;
  let bad = 0, badN = 0, badUV = 0;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) bad++;
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]);
    if (!Number.isFinite(l) || Math.abs(l - 1) > 1e-3) badN++;
  }
  if (uv) for (let i = 0; i < uv.length; i++) if (!Number.isFinite(uv[i])) badUV++;
  const idx = g.getIndex().array;
  let badIdx = 0;
  const vc = pos.length / 3;
  for (let i = 0; i < idx.length; i++) if (idx[i] >= vc) badIdx++;
  // winding must agree with the vertex normals (otherwise faces are culled -> holes / inside-out surfaces)
  let flipped = 0, tris = 0;
  if (!bad && !badIdx) {
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ax = pos[a*3], ay = pos[a*3+1], az = pos[a*3+2];
      const e1 = [pos[b*3]-ax, pos[b*3+1]-ay, pos[b*3+2]-az];
      const e2 = [pos[c*3]-ax, pos[c*3+1]-ay, pos[c*3+2]-az];
      const fn = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]];
      const fl = Math.hypot(...fn);
      if (fl < 1e-12) continue;
      tris++;
      const nx = nor[a*3]+nor[b*3]+nor[c*3], ny = nor[a*3+1]+nor[b*3+1]+nor[c*3+1], nz = nor[a*3+2]+nor[b*3+2]+nor[c*3+2];
      if ((fn[0]*nx + fn[1]*ny + fn[2]*nz) < 0) flipped++;
    }
  }
  if (flipped > Math.max(2, 0.005 * tris)) fail(`${label}: ${flipped}/${tris} triangles wound against their normals`);
  if (bad || badN || badUV || badIdx) fail(`${label}: nan=${bad} badNormals=${badN} badUV=${badUV} badIdx=${badIdx}`);
}

const configs = [
  { gender: 'male', height: 180, build: 'regular' },
  { gender: 'female', height: 165, build: 'slim' },
  { gender: 'male', height: 205, build: 'muscular' },
  { gender: 'female', height: 145, build: 'broad' },
];
for (const cfg of configs) {
  for (const hair of HAIR_STYLE_KEYS) {
    const g = buildAvatarGroup({ avatar: { ...cfg, hairStyle: hair }, outfit: {}, quality: 'high' });
    g.traverse((o) => { if (o.isMesh) checkGeometry(o.geometry, `${cfg.gender}/${cfg.height}/${cfg.build}/${hair}/${o.name || 'mesh'}`); });
    const info = g.userData.info;
    const expected = cfg.height / 100;
    if (Math.abs(info.height - expected) > 0.06) fail(`${cfg.gender} ${cfg.height}: height ${info.height.toFixed(3)} expected ${expected}`);
    if (info.minY < -0.003) fail(`feet below ground: ${info.minY}`);
  }
  console.log(`ok ${cfg.gender} ${cfg.height}cm ${cfg.build}`);
}
// ---- every garment type on every body config, plus layered stacks
const clothesCfgs = configs;
for (const cfg of clothesCfgs) {
  const base = { ...cfg, hairStyle: 'short' };
  const run = (label, outfit) => {
    try {
      const g = buildAvatarGroup({ avatar: base, outfit, quality: 'high' });
      g.traverse((o) => { if (o.isMesh) checkGeometry(o.geometry, `${label}/${cfg.gender}${cfg.height}${cfg.build}/${o.name}`); });
    } catch (e) { fail(`${label}: threw ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
  };
  for (const k of TOP_KEYS) run(`top:${k}`, { inner: { type: k, color: '#4a6fa5' } });
  for (const k of TOP_KEYS) run(`topXXL:${k}`, { inner: { type: k, color: '#4a6fa5', size: 'XXL' } });
  for (const k of TOP_KEYS) run(`topXS:${k}`, { inner: { type: k, color: '#4a6fa5', size: 'XS' } });
  for (const k of BOTTOM_KEYS) run(`bottom:${k}`, { bottom: { type: k, color: '#2b2f3a' } });
  for (const k of SHOE_KEYS) run(`shoe:${k}`, { shoes: { type: k, color: '#e8e8ea' } });
  for (const k of ACCESSORY_KEYS) run(`acc:${k}`, { [k === 'sunglasses' ? 'eyewear' : k === 'watch' ? 'wrist' : 'headwear']: { type: k, color: '#222' } });
  run('stack', { inner: { type: 'tshirt-regular', color: '#fff' }, mid: { type: 'hoodie-classic', color: '#666' }, outer: { type: 'puffer', color: '#222', size: 'L' }, bottom: { type: 'baggy-jeans', color: '#345' }, shoes: { type: 'boots', color: '#432' }, headwear: { type: 'cap', color: '#900' }, eyewear: { type: 'sunglasses', color: '#000' }, wrist: { type: 'watch', color: '#222' } });
  console.log(`ok garments ${cfg.gender} ${cfg.height}cm ${cfg.build}`);
}
void SIZES;
console.log(failures ? `\n${failures} FAILURES` : '\nAll geometry checks passed');
process.exit(failures ? 1 : 0);
