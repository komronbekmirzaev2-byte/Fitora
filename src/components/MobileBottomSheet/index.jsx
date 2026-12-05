import React, { useRef, useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { t } from '../../i18n/index.js';

/** Swipeable bottom sheet. snap: 'closed' | 'peek' | 'half' | 'full'. Drag the handle up/down; content scrolls independently. */
export default function MobileBottomSheet({ snap, onSnap, heights, bottomOffset = 0, title, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [dy, setDy] = useState(0);
  const order = ['peek', 'half', 'full'];
  const h = snap === 'closed' ? 0 : heights[snap];

  useEffect(() => setDy(0), [snap]);

  const onDown = (e) => {
    drag.current = { y: e.clientY, last: e.clientY, t: performance.now(), h };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag.current) return;
    drag.current.last = e.clientY;
    const d = drag.current.y - e.clientY; // + = up
    const next = Math.max(heights.peek * 0.5, Math.min(heights.full, drag.current.h + d));
    setDy(next - drag.current.h);
  };
  const onUp = (e) => {
    if (!drag.current) return;
    const { y, last, t, h: h0 } = drag.current;
    drag.current = null;
    // pointercancel reports clientY 0 -> use the last real position instead
    const endY = e.type === 'pointercancel' ? last : e.clientY;
    const d = y - endY;
    const v = d / Math.max(1, performance.now() - t); // px/ms
    const target = h0 + d + v * 160;
    if (target < heights.peek * 0.6) onSnap('closed');
    else {
      let best = 'peek';
      let bd = 1e9;
      order.forEach((k) => {
        const dd = Math.abs(heights[k] - target);
        if (dd < bd) {
          bd = dd;
          best = k;
        }
      });
      onSnap(best);
    }
    setDy(0);
  };
  const onClick = () => {
    if (Math.abs(dy) > 3) return;
  };

  return (
    <section
      ref={ref}
      data-snap={snap}
      aria-label={title}
      className="fixed inset-x-0 z-40 flex flex-col rounded-t-3xl border border-b-0 border-white/10 bg-panel shadow-[0_-12px_40px_rgba(0,0,0,.5)]"
      style={{
        bottom: bottomOffset,
        height: Math.max(0, h + dy),
        transition: drag.current ? 'none' : 'height .28s cubic-bezier(.2,.8,.2,1)',
        visibility: snap === 'closed' && !dy ? 'hidden' : 'visible',
        paddingLeft: 'var(--sal)',
        paddingRight: 'var(--sar)',
        overflow: 'hidden',
      }}
    >
      <div className="flex shrink-0 items-center px-3 pt-1" style={{ touchAction: 'none' }}>
        <div className="flex-1 cursor-grab touch-none select-none py-2.5" onPointerDown={onDown} onDragStart={(e) => e.preventDefault()} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onClick} role="separator" aria-label={t('Drag to resize panel')}>
          <div className="mx-auto h-1.5 w-11 rounded-full bg-white/25" />
          {title && <p className="mt-2 text-center text-[11px] font-bold uppercase tracking-[.16em] text-muted">{title}</p>}
        </div>
        <button className="btn-icon !h-9 !w-9 shrink-0" aria-label={t('Close panel')} onClick={() => onSnap('closed')}>
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4" style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}>
        {children}
      </div>
    </section>
  );
}
