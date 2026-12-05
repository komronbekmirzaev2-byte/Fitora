// MakeHuman (CC0 assets) loader: base mesh, targets, skeleton, weights.
import fs from 'node:fs';
import path from 'node:path';

export function parseObj(file) {
  const txt = fs.readFileSync(file, 'utf8').split('\n');
  const V = [];
  const VT = [];
  const faces = []; // {v:[..], t:[..], g}
  let g = 'none';
  for (const line of txt) {
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      V.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('vt ')) {
      const p = line.split(/\s+/);
      VT.push(+p[1], +p[2]);
    } else if (line.startsWith('g ')) g = line.slice(2).trim();
    else if (line.startsWith('f ')) {
      const p = line.trim().split(/\s+/).slice(1);
      const v = [];
      const t = [];
      for (const q of p) {
        const [a, b] = q.split('/');
        v.push(+a - 1);
        t.push(b ? +b - 1 : -1);
      }
      faces.push({ v, t, g });
    }
  }
  return { V: new Float64Array(V), VT: new Float64Array(VT), faces };
}

export function readTarget(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length < 4) continue;
    out.push([+p[0], +p[1], +p[2], +p[3]]);
  }
  return out;
}

export function applyTarget(V, target, w) {
  if (!w) return;
  for (const [i, x, y, z] of target) {
    V[i * 3] += x * w;
    V[i * 3 + 1] += y * w;
    V[i * 3 + 2] += z * w;
  }
}

export function loadSkeleton(dir) {
  const sk = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/default.mhskel'), 'utf8'));
  const wt = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/default_weights.mhw'), 'utf8'));
  return { sk, weights: wt.weights };
}

export function jointPos(sk, V, name) {
  const idx = sk.joints[name];
  let x = 0, y = 0, z = 0;
  for (const i of idx) {
    x += V[i * 3];
    y += V[i * 3 + 1];
    z += V[i * 3 + 2];
  }
  return [x / idx.length, y / idx.length, z / idx.length];
}
