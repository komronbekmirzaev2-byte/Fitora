import React, { useMemo } from 'react';
import { FABRICS, fabricSwatch } from '../../engine/FabricMaterials/index.js';
import { t } from '../../i18n/index.js';

export default function MaterialPicker({ value, options, onChange, color = '#8a8d95', label = t('Material') }) {
  const swatches = useMemo(() => Object.fromEntries(options.map((k) => [k, fabricSwatch(k, color)])), [options.join(','), color]);
  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div className="grid grid-cols-4 gap-2">
        {options.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            title={FABRICS[k] ? t(FABRICS[k].desc) : k}
            onClick={() => onChange(k)}
            className={`overflow-hidden rounded-xl border text-center transition active:scale-95 ${value === k ? 'border-violet shadow-glow' : 'border-white/10 hover:border-white/25'}`}
          >
            <div className="aspect-[4/3] w-full bg-cover" style={{ backgroundImage: swatches[k] ? `url(${swatches[k]})` : undefined, backgroundColor: color, imageRendering: 'auto' }} />
            <div className="truncate px-1 py-1.5 text-[10px] font-medium">{FABRICS[k] ? t(FABRICS[k].label.replace('Translucent ', '')) : k}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
