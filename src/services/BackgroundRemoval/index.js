// Background removal for clothing photos.  Pure client-side, no network, no model download:
//   1. the background palette is estimated from the image border (clustered in CIELAB),
//   2. a flood fill grows inward from the border over pixels that are close to that palette (or that continue a smooth gradient),
//   3. small stray blobs are dropped and the mask can be refined (tolerance, erode, feather) or painted by hand.
// This works well on product photos with a plain / softly graded background.  It is NOT a neural network matting model,
// so busy backgrounds or garments whose colour matches the background need the manual brush (the upload dialog provides it).

function srgb2lin(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function rgb2lab(r, g, b) {
  const R = srgb2lin(r);
  const G = srgb2lin(g);
  const B = srgb2lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = f(X);
  const fy = f(Y);
  const fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function labArray(data, n) {
  const lab = new Float32Array(n * 3);
  // 5-bit lookup keeps this fast on big images while staying accurate enough for a threshold test
  const cache = new Map();
  for (let i = 0; i < n; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let v = cache.get(key);
    if (!v) {
      v = rgb2lab((r >> 2 << 2) + 2, (g >> 2 << 2) + 2, (b >> 2 << 2) + 2);
      cache.set(key, v);
    }
    lab[i * 3] = v[0];
    lab[i * 3 + 1] = v[1];
    lab[i * 3 + 2] = v[2];
  }
  return lab;
}

/** Cluster border pixels into a small palette of background colours (Lab). */
export function estimateBackground(lab, w, h) {
  const samples = [];
  const push = (x, y) => {
    const i = y * w + x;
    samples.push([lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]]);
  };
  const band = Math.max(1, Math.min(3, Math.floor(Math.min(w, h) / 50)));
  for (let b = 0; b < band; b++) {
    for (let x = 0; x < w; x += 2) {
      push(x, b);
      push(x, h - 1 - b);
    }
    for (let y = 0; y < h; y += 2) {
      push(b, y);
      push(w - 1 - b, y);
    }
  }
  const clusters = [];
  for (const s of samples) {
    let hit = null;
    for (const c of clusters) {
      const d = Math.hypot(s[0] - c.m[0], s[1] - c.m[1], s[2] - c.m[2]);
      if (d < 14) {
        hit = c;
        break;
      }
    }
    if (!hit) clusters.push({ m: [...s], n: 1 });
    else {
      hit.n++;
      for (let k = 0; k < 3; k++) hit.m[k] += (s[k] - hit.m[k]) / hit.n;
    }
  }
  clusters.sort((a, b) => b.n - a.n);
  const keep = clusters.filter((c) => c.n >= samples.length * 0.06);
  return (keep.length ? keep : clusters.slice(0, 1)).map((c) => c.m);
}

/**
 * @param rgba Uint8ClampedArray (w*h*4)  @param opts {tolerance: Lab distance 4..60}
 * @returns {mask: Uint8Array (255 = keep), palette, coverage}
 */
export function computeMask(rgba, w, h, { tolerance = 18 } = {}) {
  const n = w * h;
  const mask = new Uint8Array(n).fill(255);
  const hasAlpha = (() => {
    let t = 0;
    for (let i = 0; i < n; i += 7) if (rgba[i * 4 + 3] < 250) t++;
    return t > n / 7 * 0.02;
  })();
  if (hasAlpha) {
    for (let i = 0; i < n; i++) mask[i] = rgba[i * 4 + 3] < 128 ? 0 : 255;
    return { mask, palette: [], coverage: mask.reduce((a, v) => a + (v ? 1 : 0), 0) / n, hadAlpha: true };
  }
  const lab = labArray(rgba, n);
  const palette = estimateBackground(lab, w, h);
  const distPal = (i) => {
    let best = 1e9;
    for (const p of palette) {
      const d = Math.hypot(lab[i * 3] - p[0], lab[i * 3 + 1] - p[1], lab[i * 3 + 2] - p[2]);
      if (d < best) best = d;
    }
    return best;
  };
  const bg = new Uint8Array(n);
  const stack = new Int32Array(n);
  let sp = 0;
  const trySeed = (i) => {
    if (!bg[i] && distPal(i) < tolerance) {
      bg[i] = 1;
      stack[sp++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    trySeed(y * w);
    trySeed(y * w + w - 1);
  }
  const grad = 2.6; // max step between neighbours when following a smooth gradient / soft shadow
  while (sp > 0) {
    const i = stack[--sp];
    const x = i % w;
    const y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of nb) {
      if (j < 0 || bg[j]) continue;
      const dp = distPal(j);
      let ok = dp < tolerance;
      if (!ok && dp < tolerance * 2.2) {
        const ds = Math.hypot(lab[i * 3] - lab[j * 3], lab[i * 3 + 1] - lab[j * 3 + 1], lab[i * 3 + 2] - lab[j * 3 + 2]);
        ok = ds < grad;
      }
      if (ok) {
        bg[j] = 1;
        stack[sp++] = j;
      }
    }
  }
  for (let i = 0; i < n; i++) mask[i] = bg[i] ? 0 : 255;
  removeSmallBlobs(mask, w, h);
  let fg = 0;
  for (let i = 0; i < n; i++) if (mask[i]) fg++;
  return { mask, palette, coverage: fg / n, hadAlpha: false };
}

/** Keep the largest foreground component and any component bigger than 3% of it; fill tiny holes. */
export function removeSmallBlobs(mask, w, h) {
  const n = w * h;
  const label = new Int32Array(n);
  const sizes = [0];
  const stack = new Int32Array(n);
  let next = 1;
  for (let s = 0; s < n; s++) {
    if (!mask[s] || label[s]) continue;
    let sp = 0;
    stack[sp++] = s;
    label[s] = next;
    let size = 0;
    while (sp) {
      const i = stack[--sp];
      size++;
      const x = i % w;
      const y = (i / w) | 0;
      if (x > 0 && mask[i - 1] && !label[i - 1]) (label[i - 1] = next), (stack[sp++] = i - 1);
      if (x < w - 1 && mask[i + 1] && !label[i + 1]) (label[i + 1] = next), (stack[sp++] = i + 1);
      if (y > 0 && mask[i - w] && !label[i - w]) (label[i - w] = next), (stack[sp++] = i - w);
      if (y < h - 1 && mask[i + w] && !label[i + w]) (label[i + w] = next), (stack[sp++] = i + w);
    }
    sizes[next++] = size;
  }
  const largest = Math.max(0, ...sizes);
  const minSize = Math.max(8, largest * 0.03);
  for (let i = 0; i < n; i++) if (mask[i] && sizes[label[i]] < minSize) mask[i] = 0;
  // fill small background islands inside the garment (specks)
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (mask[s] || seen[s]) continue;
    let sp = 0;
    const comp = [];
    stack[sp++] = s;
    seen[s] = 1;
    let touches = false;
    while (sp) {
      const i = stack[--sp];
      comp.push(i);
      const x = i % w;
      const y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true;
      if (x > 0 && !mask[i - 1] && !seen[i - 1]) (seen[i - 1] = 1), (stack[sp++] = i - 1);
      if (x < w - 1 && !mask[i + 1] && !seen[i + 1]) (seen[i + 1] = 1), (stack[sp++] = i + 1);
      if (y > 0 && !mask[i - w] && !seen[i - w]) (seen[i - w] = 1), (stack[sp++] = i - w);
      if (y < h - 1 && !mask[i + w] && !seen[i + w]) (seen[i + w] = 1), (stack[sp++] = i + w);
    }
    if (!touches && comp.length < Math.max(30, n * 0.0004)) comp.forEach((i) => (mask[i] = 255));
  }
  return mask;
}

function boxBlur(src, w, h, r) {
  if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc * k;
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc * k;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function erodeMask(mask, w, h, r) {
  if (r < 1) return Uint8Array.from(mask);
  // separable min filter
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 255;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        const v = xx < 0 || xx >= w ? 255 : mask[y * w + xx];
        if (v < m) m = v;
      }
      tmp[y * w + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 255;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        const v = yy < 0 || yy >= h ? 255 : tmp[yy * w + x];
        if (v < m) m = v;
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

/** base mask (0/255) -> final alpha with edge shrink (px) and feather (px). */
export function refineMask(mask, w, h, { erode = 0, feather = 1 } = {}) {
  const e = erodeMask(mask, w, h, Math.round(erode));
  const b = boxBlur(e, w, h, Math.round(feather));
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(b[i])));
  return out;
}

/** Paint a soft round brush into the base mask. value 255 = keep, 0 = remove. */
export function paintMask(mask, w, h, cx, cy, radius, value) {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) mask[y * w + x] = value;
    }
  }
}

/** Canvas convenience wrapper. */
export function removeBackgroundFromCanvas(canvas, opts = {}) {
  const { width: w, height: h } = canvas;
  const img = canvas.getContext('2d').getImageData(0, 0, w, h);
  const res = computeMask(img.data, w, h, opts);
  return { ...res, width: w, height: h };
}
