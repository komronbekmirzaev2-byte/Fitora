import React, { useEffect, useRef, useState } from 'react';
import { X, Flag } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { t } from '../../i18n/index.js';
import { outfitImage } from '../../services/ThumbnailRenderer/index.js';

/** Before / After: compares the look saved as "before" (taken when the builder opened, or marked by the user) with the current one. */
export default function BeforeAfter({ onClose }) {
  const before = useStore((s) => s.beforeOutfit);
  const markBefore = useStore((s) => s.markBefore);
  const avatar = useStore((s) => s.avatar);
  const outfit = useStore((s) => s.outfit);
  const textures = useStore((s) => s.textures);
  const [imgs, setImgs] = useState({ a: null, b: null });
  const [pos, setPos] = useState(50);
  const box = useRef(null);
  const dragging = useRef(false);
  const base = before || { avatar, outfit };

  useEffect(() => {
    let ok = true;
    setImgs({ a: null, b: null });
    (async () => {
      const opts = { uploads: textures, width: 560, height: 700, quality: 'medium' };
      const a = await outfitImage({ avatar: base.avatar, outfit: base.outfit, ...opts });
      if (ok) setImgs((v) => ({ ...v, a }));
      const b = await outfitImage({ avatar, outfit, ...opts });
      if (ok) setImgs((v) => ({ ...v, b }));
    })().catch(() => {});
    return () => {
      ok = false;
    };
  }, [before]);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const move = (e) => {
    if (!dragging.current || !box.current) return;
    const r = box.current.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
  };
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t('Before / After')} onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-panel p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{t('Before / After')}</h2>
          <button className="btn-icon" aria-label={t('Close')} onClick={onClose}><X size={18} /></button>
        </div>
        <div
          ref={box}
          className="relative mx-auto aspect-[4/5] w-full select-none overflow-hidden rounded-2xl bg-[#17181d]"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
          onPointerMove={move}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          {imgs.b ? <img src={imgs.b} alt={t('After')} draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : <div className="skeleton absolute inset-0 opacity-60" />}
          {imgs.a && (
            <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
              <img src={imgs.a} alt={t('Before')} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
            </div>
          )}
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold">{t('Before')}</span>
          <span className="absolute right-2 top-2 rounded-full bg-violet px-2.5 py-1 text-[11px] font-bold text-bg">{t('After')}</span>
          <div className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-bg shadow-lg">⇆</span>
          </div>
        </div>
        <input type="range" min={0} max={100} value={Math.round(pos)} aria-label={t('Before / After')} className="mt-3 w-full" onChange={(e) => setPos(+e.target.value)} />
        <button className="btn-ghost mt-2 w-full text-xs" onClick={() => markBefore()}><Flag size={14} /> {t('Use the current look as “Before”')}</button>
      </div>
    </div>
  );
}
