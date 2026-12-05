import React from 'react';
import { Dices } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { BUILD_KEYS, BUILD_LABELS, SKIN_TONES, HAIR_COLORS } from '../../engine/HumanGeometry/bodyModel.js';
import { HAIR_STYLES, HAIR_STYLE_KEYS } from '../../engine/HairGenerator/index.js';
import { FACE_PRESETS } from '../../engine/FaceGenerator/index.js';
import { PRESETS } from '../../data/presets.js';
import { t } from '../../i18n/index.js';

export default function AvatarControls() {
  const avatar = useStore((s) => s.avatar);
  const setAvatar = useStore((s) => s.setAvatar);
  const randomAvatar = useStore((s) => s.randomAvatar);
  const loadPreset = useStore((s) => s.loadPreset);
  const baseRef = useStore((s) => s.baseRef);
  return (
    <div className="space-y-5">
      <div>
        <span className="label">{t('Ready-made characters')}</span>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.id} className="chip" data-on={baseRef.kind === 'preset' && baseRef.id === p.id} onClick={() => loadPreset(p.id)}>
              {t(p.name)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">{t('Body')}</span>
        <div className="grid grid-cols-2 gap-2">
          {['male', 'female'].map((g) => (
            <button key={g} className="chip justify-center" data-on={avatar.gender === g} onClick={() => setAvatar({ gender: g })}>
              {g === 'male' ? t('Male') : t('Female')}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="label !mb-0">{t('Height')}</span>
          <span className="font-display text-sm font-bold">{avatar.height} {t('cm')}</span>
        </div>
        <input type="range" min={145} max={205} step={1} value={avatar.height} aria-label={t('Height in centimetres')} onChange={(e) => setAvatar({ height: +e.target.value })} />
        <div className="flex justify-between text-[10px] text-muted">
          <span>145</span>
          <span>205</span>
        </div>
      </div>

      <div>
        <span className="label">{t('Build')}</span>
        <div className="flex flex-wrap gap-2">
          {BUILD_KEYS.map((b) => (
            <button key={b} className="chip" data-on={avatar.build === b} onClick={() => setAvatar({ build: b })}>
              {t(BUILD_LABELS[b])}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">{t('Skin tone')}</span>
        <div className="flex flex-wrap gap-2.5">
          {SKIN_TONES.map((c, i) => (
            <button key={c} aria-label={`${t('Skin tone')} ${i + 1}`} aria-pressed={avatar.skin === i} onClick={() => setAvatar({ skin: i })} className={`h-9 w-9 rounded-full border-2 transition active:scale-90 ${avatar.skin === i ? 'border-violet' : 'border-white/10'}`} style={{ background: c }} />
          ))}
        </div>
      </div>

      <div>
        <span className="label">{t('Face')}</span>
        <div className="flex flex-wrap gap-2">
          {FACE_PRESETS.map((f, i) => (
            <button key={t(f.name)} className="chip" data-on={avatar.face === i} onClick={() => setAvatar({ face: i })}>
              {t(f.name)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">{t('Hair style')}</span>
        <div className="flex flex-wrap gap-2">
          {HAIR_STYLE_KEYS.map((k) => (
            <button key={k} className="chip" data-on={avatar.hairStyle === k} onClick={() => setAvatar({ hairStyle: k })}>
              {t(HAIR_STYLES[k].label)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">{t('Hair colour')}</span>
        <div className="flex flex-wrap gap-2.5">
          {HAIR_COLORS.map((c, i) => (
            <button key={c} aria-label={`${t('Hair colour')} ${i + 1}`} aria-pressed={avatar.hairColor === i} onClick={() => setAvatar({ hairColor: i })} className={`h-9 w-9 rounded-full border-2 transition active:scale-90 ${avatar.hairColor === i ? 'border-violet' : 'border-white/10'}`} style={{ background: c }} />
          ))}
        </div>
      </div>

      <button className="btn-ghost w-full" onClick={randomAvatar}>
        <Dices size={16} /> {t('Randomise character')}
      </button>
    </div>
  );
}
