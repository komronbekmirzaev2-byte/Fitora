import React, { useState, useEffect } from 'react';
import { t } from '../../i18n/index.js';

export const PALETTE = [
  '#101114', '#2b2d34', '#5b5f6b', '#9a9ca3', '#e8e8ea', '#ffffff',
  '#d94f4f', '#e8833a', '#e3c14a', '#c8e04a', '#5fae6a', '#3aa6a0',
  '#79b4e8', '#3c63c8', '#7a62c9', '#d672b6', '#8a5a34', '#cbb89a',
];

const norm = (v) => {
  let s = String(v || '').trim();
  if (!s.startsWith('#')) s = '#' + s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null;
};

export default function ColorPicker({ value, onChange, palette = PALETTE, label = t('Colour'), compact = false }) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div className={`grid gap-2 ${compact ? 'grid-cols-9' : 'grid-cols-6 sm:grid-cols-9'}`}>
        {palette.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            aria-pressed={value && value.toLowerCase() === c}
            onClick={() => onChange(c)}
            className={`aspect-square w-full rounded-full border transition active:scale-90 ${value && value.toLowerCase() === c ? 'border-violet ring-2 ring-violet/60' : 'border-white/15'}`}
            style={{ background: c, minWidth: 28 }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <label className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-white/10" style={{ background: value }} title={t('Custom colour')}>
          <input type="color" value={norm(value) || '#808080'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Custom colour')} />
        </label>
        <input
          className="field !font-mono uppercase"
          value={hex}
          maxLength={7}
          aria-label={t('Hex colour')}
          onChange={(e) => {
            setHex(e.target.value);
            const n = norm(e.target.value);
            if (n) onChange(n);
          }}
          onBlur={() => setHex(value)}
        />
      </div>
    </div>
  );
}
