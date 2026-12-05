// Render quality tiers. Decided once from the device (cores, memory, pointer type, screen), overridable in Profile settings.
import { useMemo, useEffect } from 'react';
import { setTextureQuality } from '../engine/FabricMaterials/index.js';
import { useStore } from './useStore.js';

export function detectTier() {
  if (typeof navigator === 'undefined') return 'high';
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 700;
  if (mem <= 2 || cores <= 2) return 'low';
  if ((coarse || small) && (mem <= 4 || cores <= 4)) return 'low';
  if (coarse || small) return 'medium';
  if (mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}

export const TIERS = {
  high: { geo: 'high', dprMax: 2, tex: 512, aniso: 8, env: 256 },
  medium: { geo: 'medium', dprMax: 1.5, tex: 256, aniso: 4, env: 128 },
  low: { geo: 'low', dprMax: 1, tex: 128, aniso: 2, env: 64 },
};

export function useQuality() {
  const setting = useStore((s) => s.settings.quality);
  const tier = useMemo(() => (setting && setting !== 'auto' ? setting : detectTier()), [setting]);
  const cfg = TIERS[tier] || TIERS.high;
  // texture settings must be in place before any material is created
  setTextureQuality(cfg.tex, cfg.aniso);
  useEffect(() => {
    setTextureQuality(cfg.tex, cfg.aniso);
  }, [cfg.tex, cfg.aniso]);
  return { tier, ...cfg };
}
