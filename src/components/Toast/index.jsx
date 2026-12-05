import React from 'react';
import { t as tr } from '../../i18n/index.js';
import { useStore } from '../../hooks/useStore.js';

export default function Toast() {
  const t = useStore((s) => s.toastMsg);
  if (!t) return null;
  const tone = t.kind === 'error' ? 'border-red-400/40 bg-red-500/15 text-red-100' : t.kind === 'success' ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-50' : 'border-white/10 bg-panel text-ink';
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[100] flex justify-center px-4" style={{ bottom: 'calc(var(--sab) + 84px)' }} role="status" aria-live="polite">
      <div className={`pointer-events-auto max-w-sm rounded-xl border px-4 py-2.5 text-sm shadow-2xl backdrop-blur ${tone}`}>{tr(t.msg)}</div>
    </div>
  );
}
