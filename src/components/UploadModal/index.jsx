import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, Crop, Wand2, Check, ArrowLeft, Eraser, Paintbrush, RotateCcw } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { idb, uid } from '../../services/Storage/index.js';
import {
  validateImageFile, fileToCanvas, cropCanvas, applyMask, trimToAlpha, dominantColor, resizeCanvas, canvasToBlob, makeCanvas,
} from '../../services/ImageProcessing/index.js';
import { computeMask, refineMask, paintMask } from '../../services/BackgroundRemoval/index.js';
import { TOP_SPECS } from '../../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../../engine/ClothingGenerator/accessories.js';
import { t } from '../../i18n/index.js';

const CATS = [
  ['tops', 'Top wear', Object.keys(TOP_SPECS).filter((k) => k !== 'base-tank').map((k) => [k, TOP_SPECS[k].label])],
  ['bottoms', 'Bottom wear', Object.keys(BOTTOM_SPECS).filter((k) => k !== 'base-boxers').map((k) => [k, BOTTOM_SPECS[k].label])],
  ['footwear', 'Footwear', Object.keys(SHOE_SPECS).filter((k) => k !== 'base-slipper').map((k) => [k, SHOE_SPECS[k].label])],
  ['accessories', 'Accessories', Object.keys(ACCESSORY_SPECS).map((k) => [k, ACCESSORY_SPECS[k].label])],
];
const STEPS = ['Photo', 'Crop', 'Remove background', 'Details'];

export default function UploadModal({ onClose, onDone }) {
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [src, setSrc] = useState(null); // original canvas
  const [crop, setCrop] = useState(null); // {x,y,w,h} image px
  const [cut, setCut] = useState(null); // cropped canvas
  const [base, setBase] = useState(null); // Uint8Array base mask
  const [params, setParams] = useState({ tolerance: 18, erode: 1, feather: 1 });
  const [brush, setBrush] = useState({ mode: 'erase', size: 22 });
  const [alpha, setAlpha] = useState(null);
  const [name, setName] = useState(t('My item'));
  const [cat, setCat] = useState('tops');
  const [type, setType] = useState('tshirt-regular');
  const [textured, setTextured] = useState(true);
  const [drag, setDrag] = useState(false);
  const addUpload = useStore((s) => s.addUploadToWardrobe);
  const toast = useStore((s) => s.toast);
  const dlg = useRef(null);

  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', on);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', on);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const pick = useCallback(async (file) => {
    setErr('');
    const bad = validateImageFile(file);
    if (bad) return setErr(bad);
    setBusy(true);
    try {
      const c = await fileToCanvas(file, 1800);
      setSrc(c);
      setCrop({ x: 0, y: 0, w: c.width, h: c.height });
      setName(file.name.replace(/\.[^.]+$/, '').slice(0, 40) || t('My item'));
      setStep(1);
    } catch (e) {
      setErr(e.message || t('Could not read this image.'));
    } finally {
      setBusy(false);
    }
  }, []);

  const toBackground = () => {
    setBusy(true);
    setTimeout(() => {
      try {
        const c = cropCanvas(src, crop, 1024);
        const { mask } = computeMask(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height, { tolerance: params.tolerance });
        setCut(c);
        setBase(mask);
        setAlpha(refineMask(mask, c.width, c.height, params));
        setStep(2);
      } catch (e) {
        setErr(e.message);
      }
      setBusy(false);
    }, 30);
  };
  const recompute = (p) => {
    if (!cut) return;
    const np = { ...params, ...p };
    setParams(np);
    setBusy(true);
    setTimeout(() => {
      if (p.tolerance !== undefined) {
        const { mask } = computeMask(cut.getContext('2d').getImageData(0, 0, cut.width, cut.height).data, cut.width, cut.height, { tolerance: np.tolerance });
        setBase(mask);
        setAlpha(refineMask(mask, cut.width, cut.height, np));
      } else setAlpha(refineMask(base, cut.width, cut.height, np));
      setBusy(false);
    }, 20);
  };

  const save = async () => {
    if (!cut || !alpha) return;
    setBusy(true);
    try {
      const final = trimToAlpha(applyMask(cut, alpha), 4);
      const id = uid('w');
      const color = dominantColor(final, null);
      await idb.set(`upload:${id}`, await canvasToBlob(final, 'image/png'));
      await idb.set(`uploadThumb:${id}`, await canvasToBlob(resizeCanvas(final, 320), 'image/png'));
      const item = {
        id, kind: 'upload', name: name.trim().slice(0, 40) || t('My item'), category: cat, type, color, fabric: 'cotton', favorite: false, createdAt: Date.now(),
        upload: { textured: cat === 'tops' && textured, aspect: final.width / final.height },
      };
      addUpload(item);
      toast('Added to My Wardrobe', 'success');
      onDone && onDone(item);
      onClose();
    } catch (e) {
      setErr(t('Could not save: ') + (e.message || e));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('Upload your clothes')}>
      <div ref={dlg} className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-panel sm:max-h-[92dvh] sm:rounded-3xl" style={{ paddingBottom: 'var(--sab)' }}>
        <header className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
          {step > 0 && (
            <button className="btn-icon !h-10 !w-10" aria-label={t('Back')} onClick={() => setStep(step - 1)}>
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-extrabold">{t('Upload your clothes')}</h2>
            <p className="text-xs text-muted">{t('Step {n} of 4', { n: step + 1 })} · {t(STEPS[step])}</p>
          </div>
          <button className="btn-icon !h-10 !w-10" aria-label={t('Close')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="h-1 bg-white/5">
          <div className="h-full bg-violet transition-all" style={{ width: `${((step + 1) / 4) * 100}%` }} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {err && <div className="mb-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-100" role="alert">{t(err)}</div>}

          {step === 0 && (
            <label
              onDragOver={(e) => (e.preventDefault(), setDrag(true))}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => (e.preventDefault(), setDrag(false), pick(e.dataTransfer.files[0]))}
              className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition ${drag ? 'border-violet bg-violet/10' : 'border-white/15 hover:border-white/30'}`}
            >
              <Upload size={34} className="text-violet" />
              <span className="font-display text-lg font-bold">{busy ? t('Reading photo…') : t('Choose a photo of your garment')}</span>
              <span className="max-w-sm text-sm text-muted">{t('JPG, JPEG, PNG or WEBP up to 15 MB. Best results: the garment alone on a plain background.')}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => e.target.files[0] && pick(e.target.files[0])} />
              <span className="btn-primary pointer-events-none">{t('Select photo')}</span>
            </label>
          )}

          {step === 1 && src && <CropStep src={src} crop={crop} onCrop={setCrop} />}

          {step === 2 && cut && (
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
              <MaskStep cut={cut} base={base} alpha={alpha} brush={brush} onPaint={(b) => setBase(b)} onCommit={() => setAlpha(refineMask(base, cut.width, cut.height, params))} />
              <div className="space-y-4">
                <div>
                  <label className="label" htmlFor="tol">Background tolerance · {params.tolerance}</label>
                  <input id="tol" type="range" min={6} max={50} value={params.tolerance} onChange={(e) => setParams({ ...params, tolerance: +e.target.value })} onPointerUp={(e) => recompute({ tolerance: +e.target.value })} onKeyUp={(e) => recompute({ tolerance: +e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="er">Shrink edge · {params.erode}px</label>
                  <input id="er" type="range" min={0} max={6} value={params.erode} onChange={(e) => setParams({ ...params, erode: +e.target.value })} onPointerUp={(e) => recompute({ erode: +e.target.value })} onKeyUp={(e) => recompute({ erode: +e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="fe">Feather · {params.feather}px</label>
                  <input id="fe" type="range" min={0} max={6} value={params.feather} onChange={(e) => setParams({ ...params, feather: +e.target.value })} onPointerUp={(e) => recompute({ feather: +e.target.value })} onKeyUp={(e) => recompute({ feather: +e.target.value })} />
                </div>
                <div>
                  <span className="label">{t('Manual brush')}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button className="chip justify-center" data-on={brush.mode === 'erase'} onClick={() => setBrush({ ...brush, mode: 'erase' })}><Eraser size={14} /> {t('Remove')}</button>
                    <button className="chip justify-center" data-on={brush.mode === 'keep'} onClick={() => setBrush({ ...brush, mode: 'keep' })}><Paintbrush size={14} /> {t('Keep')}</button>
                  </div>
                  <input type="range" min={6} max={60} value={brush.size} aria-label={t('Brush size')} onChange={(e) => setBrush({ ...brush, size: +e.target.value })} />
                </div>
                <button className="btn-ghost w-full" onClick={() => recompute({ tolerance: 18, erode: 1, feather: 1 })}><RotateCcw size={15} /> {t('Redo automatically')}</button>
                <p className="text-[11px] leading-snug text-muted">{t('Automatic removal works from the photo\'s edges. Paint with the brush to fix leftovers.')}</p>
              </div>
            </div>
          )}

          {step === 3 && cut && alpha && (
            <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <Preview cut={cut} alpha={alpha} />
              <div className="space-y-4">
                <div>
                  <label className="label" htmlFor="uname">{t('Name')}</label>
                  <input id="uname" className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <span className="label">{t('Category')}</span>
                  <div className="flex flex-wrap gap-2">
                    {CATS.map(([id, label, list]) => (
                      <button key={id} className="chip" data-on={cat === id} onClick={() => (setCat(id), setType(list[0][0]))}>{t(label)}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="utype">{t('3D template used on the avatar')}</label>
                  <select id="utype" className="field" value={type} onChange={(e) => setType(e.target.value)}>
                    {CATS.find((c) => c[0] === cat)[2].map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
                  </select>
                </div>
                {cat === 'tops' && (
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-sm">
                    <span>{t('Print the photo on the front of the 3D top')}</span>
                    <input type="checkbox" className="h-5 w-5 accent-violet-400" checked={textured} onChange={(e) => setTextured(e.target.checked)} />
                  </label>
                )}
                <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-relaxed text-muted">
                  A single photo cannot be turned into a true 3D model. Your garment is added to the wardrobe with its cut-out photo and its main colour, and is worn on the avatar as a matching 3D template{cat === 'tops' ? ' (optionally with the photo as a texture)' : ' in that colour'}.
                </p>
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-white/5 px-4 py-3">
          <span className="text-xs text-muted">{busy ? t('Working…') : ''}</span>
          <div className="flex gap-2">
            {step === 1 && <button className="btn-primary" disabled={busy} onClick={toBackground}><Wand2 size={16} /> {t('Remove background')}</button>}
            {step === 2 && <button className="btn-primary" disabled={busy} onClick={() => setStep(3)}>{t('Continue')}</button>}
            {step === 3 && <button className="btn-primary" disabled={busy} onClick={save}><Check size={16} /> {t('Save to wardrobe')}</button>}
          </div>
        </footer>
      </div>
    </div>
  );
}

function Preview({ cut, alpha }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = applyMask(cut, alpha);
    const t = trimToAlpha(c, 4);
    const r = ref.current;
    r.width = t.width;
    r.height = t.height;
    r.getContext('2d').drawImage(t, 0, 0);
  }, [cut, alpha]);
  return <canvas ref={ref} className="h-auto max-h-64 w-full rounded-2xl border border-white/10 object-contain" style={{ background: 'repeating-conic-gradient(#2a2c34 0% 25%, #1c1e24 0% 50%) 50% / 16px 16px' }} />;
}

function CropStep({ src, crop, onCrop }) {
  const wrap = useRef(null);
  const [scale, setScale] = useState(1);
  const ref = useRef(null);
  const drag = useRef(null);
  useEffect(() => {
    const c = ref.current;
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    const fit = () => setScale(Math.min(1, wrap.current.clientWidth / src.width, (innerHeight * 0.55) / src.height));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [src]);
  const toImg = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * src.width, ((e.clientY - r.top) / r.height) * src.height];
  };
  const down = (mode) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, p: toImg(e), c: { ...crop } };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = toImg(e);
    const dx = x - d.p[0];
    const dy = y - d.p[1];
    const min = 40;
    let { x: cx, y: cy, w, h } = d.c;
    if (d.mode === 'move') {
      cx = Math.max(0, Math.min(src.width - w, cx + dx));
      cy = Math.max(0, Math.min(src.height - h, cy + dy));
    } else {
      if (d.mode.includes('l')) { const nx = Math.max(0, Math.min(cx + w - min, cx + dx)); w += cx - nx; cx = nx; }
      if (d.mode.includes('r')) w = Math.max(min, Math.min(src.width - cx, w + dx));
      if (d.mode.includes('t')) { const ny = Math.max(0, Math.min(cy + h - min, cy + dy)); h += cy - ny; cy = ny; }
      if (d.mode.includes('b')) h = Math.max(min, Math.min(src.height - cy, h + dy));
    }
    onCrop({ x: cx, y: cy, w, h });
  };
  const up = () => (drag.current = null);
  const pct = (v, t) => `${(v / t) * 100}%`;
  const handle = (m, st) => (
    <div key={m} onPointerDown={down(m)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute z-10 h-6 w-6 rounded-full border-2 border-white bg-violet" style={{ ...st, touchAction: 'none', transform: 'translate(-50%,-50%)' }} />
  );
  return (
    <div ref={wrap} className="flex flex-col items-center gap-3">
      <p className="self-start text-sm text-muted"><Crop size={14} className="mr-1 inline" /> {t('Drag the frame to select the garment (or keep the whole photo).')}</p>
      <div className="relative select-none" style={{ width: src.width * scale, height: src.height * scale, touchAction: 'none' }}>
        <canvas ref={ref} className="h-full w-full rounded-lg" />
        <div className="pointer-events-none absolute inset-0 bg-black/55" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${pct(crop.x, src.width)} ${pct(crop.y, src.height)},${pct(crop.x, src.width)} ${pct(crop.y + crop.h, src.height)},${pct(crop.x + crop.w, src.width)} ${pct(crop.y + crop.h, src.height)},${pct(crop.x + crop.w, src.width)} ${pct(crop.y, src.height)},${pct(crop.x, src.width)} ${pct(crop.y, src.height)})` }} />
        <div onPointerDown={down('move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute cursor-move border-2 border-violet" style={{ left: pct(crop.x, src.width), top: pct(crop.y, src.height), width: pct(crop.w, src.width), height: pct(crop.h, src.height), touchAction: 'none' }} />
        {handle('tl', { left: pct(crop.x, src.width), top: pct(crop.y, src.height) })}
        {handle('tr', { left: pct(crop.x + crop.w, src.width), top: pct(crop.y, src.height) })}
        {handle('bl', { left: pct(crop.x, src.width), top: pct(crop.y + crop.h, src.height) })}
        {handle('br', { left: pct(crop.x + crop.w, src.width), top: pct(crop.y + crop.h, src.height) })}
      </div>
      <button className="btn-ghost" onClick={() => onCrop({ x: 0, y: 0, w: src.width, h: src.height })}>{t('Use whole photo')}</button>
    </div>
  );
}

function MaskStep({ cut, base, alpha, brush, onPaint, onCommit }) {
  const ref = useRef(null);
  const painting = useRef(false);
  const raf = useRef(0);
  const [w, setW] = useState(400);
  const wrap = useRef(null);
  useEffect(() => {
    const f = () => setW(Math.min(wrap.current.clientWidth, cut.width, (innerHeight * 0.58 * cut.width) / cut.height));
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [cut]);
  const draw = useCallback((a) => {
    const c = applyMask(cut, a);
    const r = ref.current;
    r.width = c.width;
    r.height = c.height;
    r.getContext('2d').drawImage(c, 0, 0);
  }, [cut]);
  useEffect(() => {
    if (alpha) draw(alpha);
  }, [alpha, draw]);
  const stroke = (e) => {
    const r = ref.current.getBoundingClientRect();
    const k = cut.width / r.width;
    paintMask(base, cut.width, cut.height, (e.clientX - r.left) * k, (e.clientY - r.top) * k, brush.size * 0.5 * k, brush.mode === 'keep' ? 255 : 0);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => draw(base));
  };
  return (
    <div ref={wrap} className="flex justify-center">
      <canvas
        ref={ref}
        aria-label={t('Cut-out preview. Drag to paint.')}
        className="rounded-2xl border border-white/10"
        style={{ width: w, height: (w * cut.height) / cut.width, touchAction: 'none', cursor: 'crosshair', background: 'repeating-conic-gradient(#2a2c34 0% 25%, #1c1e24 0% 50%) 50% / 16px 16px' }}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (painting.current = true), stroke(e))}
        onPointerMove={(e) => painting.current && stroke(e)}
        onPointerUp={() => painting.current && ((painting.current = false), onPaint(base), onCommit())}
        onPointerCancel={() => ((painting.current = false), onCommit())}
      />
    </div>
  );
}
void useMemo; void makeCanvas;
