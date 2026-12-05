import React, { useMemo } from 'react';
import { Palette } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { analyseOutfit, colourPairs, BASE_COLOURS } from '../../engine/StyleAnalysis/index.js';
import { t } from '../../i18n/index.js';

const PART_LABEL = { complete: 'Completeness', colour: 'Colour harmony', contrast: 'Contrast', style: 'Style consistency', layers: 'Layering' };
const tone = (v) => (v >= 80 ? 'bg-emerald-400' : v >= 60 ? 'bg-amber-400' : 'bg-rose-400');

/** Style Score + Color Match for the worn outfit. Rule based and explicitly not an objective rating. */
export default function StyleScore({ outfit: outfitProp }) {
  const worn = useStore((s) => s.outfit);
  const outfit = outfitProp || worn;
  const a = useMemo(() => analyseOutfit(outfit), [outfit]);
  if (!a.count) return <p className="text-sm text-muted">{t('Put on a few items to see the style analysis.')}</p>;
  const main = a.palette.find((p) => ['mid', 'outer', 'inner', 'bottom'].includes(p.slot));
  const pairs = main ? colourPairs(main.cls) : [];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#A78BFA ${a.score * 3.6}deg, rgba(255,255,255,.08) 0)` }}>
          <div className="grid h-[68px] w-[68px] place-items-center rounded-full bg-card font-display text-2xl font-extrabold">{a.score}</div>
        </div>
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold">{t('Style Score')}</h3>
          <p className="text-[11px] leading-snug text-muted">{t('A rule-based estimate from colour, contrast and layering rules, not an objective rating of taste.')}</p>
        </div>
      </div>
      <div className="space-y-2">
        {a.parts.map((p) => (
          <div key={p.id}>
            <div className="mb-0.5 flex justify-between text-[11px]"><span>{t(PART_LABEL[p.id])}</span><span className="text-muted">{p.score}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${tone(p.score)}`} style={{ width: `${p.score}%` }} /></div>
          </div>
        ))}
      </div>
      <div>
        <span className="label flex items-center gap-1.5"><Palette size={13} /> {t('Color Match')}</span>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {a.palette.map((p, i) => (
            <span key={i} className="h-6 w-6 rounded-full border border-white/20" style={{ background: p.hex }} title={t(p.cls)} />
          ))}
        </div>
        {pairs.length > 0 && (
          <p className="text-xs text-muted">
            {t('Goes well with {c}:', { c: t(main.cls) })}{' '}
            {pairs.map((c) => (
              <span key={c} className="mr-1.5 inline-flex items-center gap-1 align-middle text-ink"><i className="inline-block h-3 w-3 rounded-full border border-white/20" style={{ background: BASE_COLOURS[c] }} />{t(c)}</span>
            ))}
          </p>
        )}
      </div>
      <ul className="space-y-1.5 text-[13px] leading-snug">
        {a.tips.map((tip) => (
          <li key={tip.key} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet" />{t(tip.key)}</li>
        ))}
      </ul>
    </div>
  );
}
