import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Shirt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../hooks/useStore.js';
import { useLang, t, getLang, dateLong } from '../../i18n/index.js';
import { getAiStatus, askStylist, buildPool } from '../../services/StylistAPI/index.js';
import { randomOutfit, seedFromString, todayKey } from '../../engine/OutfitGenerator/index.js';
import { outfitImage } from '../../services/ThumbnailRenderer/index.js';
import { SLOT_LABEL } from '../../data/catalog.js';

const ORDER = ['outer', 'mid', 'inner', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];

/** One fresh look per day from the user's own pieces: by the AI when it is configured, otherwise by the local rules. */
export default function OutfitOfDay() {
  useLang();
  const ootd = useStore((s) => s.ootd);
  const setOotd = useStore((s) => s.setOotd);
  const wardrobe = useStore((s) => s.wardrobe);
  const avatar = useStore((s) => s.avatar);
  const textures = useStore((s) => s.textures);
  const applyOutfit = useStore((s) => s.applyOutfit);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [img, setImg] = useState(null);
  const started = useRef(false);
  const today = todayKey();

  const generate = async (fresh = false) => {
    setBusy(true);
    try {
      const pool = buildPool(wardrobe, wardrobe.length < 6);
      let outfit = null;
      let note = '';
      let source = 'rules';
      const st = await getAiStatus();
      if (st.ai) {
        try {
          const r = await askStylist({ task: 'ootd', text: `Outfit of the day for ${today}${fresh ? ' (different from the previous suggestion)' : ''}`, lang: getLang(), pool, outfit: {} });
          outfit = r.outfit;
          note = r.reply;
          source = 'ai';
        } catch {
          /* fall back to the local rules below */
        }
      }
      if (!outfit) outfit = randomOutfit(pool, { seed: seedFromString(today + (fresh ? Date.now() : '')) });
      if (!outfit) {
        toast(t('Your wardrobe is empty'), 'info');
        return;
      }
      setOotd({ date: today, outfit, note, source });
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!ootd || ootd.date !== today) generate(false);
  }, []);
  useEffect(() => {
    if (!ootd) return;
    let ok = true;
    setImg(null);
    outfitImage({ avatar, outfit: ootd.outfit, uploads: textures, width: 360, height: 450, quality: 'medium' }).then((u) => ok && setImg(u)).catch(() => {});
    return () => {
      ok = false;
    };
  }, [ootd && JSON.stringify(ootd.outfit), avatar.gender, avatar.build, avatar.height]);

  const items = ootd ? ORDER.map((s) => [s, ootd.outfit[s]]).filter(([, it]) => it) : [];
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold">{t('Outfit of the Day')}</h2>
          <p className="text-[11px] text-muted">{dateLong(new Date())}{ootd ? ' · ' + (ootd.source === 'ai' ? t('picked by AI') : t('picked by rules, no AI')) : ''}</p>
        </div>
        <button className="btn-ghost !min-h-[40px] text-xs" disabled={busy} onClick={() => generate(true)}><RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {t('Another one')}</button>
      </div>
      {ootd ? (
        <div className="flex gap-4">
          <div className="aspect-[4/5] w-[38%] max-w-[170px] shrink-0 overflow-hidden rounded-xl bg-[#17181d]">
            {img ? <img src={img} alt={t('Outfit of the Day')} className="h-full w-full object-cover" /> : <div className="skeleton h-full w-full opacity-60" />}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <ul className="space-y-1 text-[13px]">
              {items.map(([slot, it]) => (
                <li key={slot} className="flex items-center gap-2"><i className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20" style={{ background: it.color }} /><span className="truncate">{t(it.name || it.type)}</span><span className="ml-auto shrink-0 text-[10px] text-muted">{t(SLOT_LABEL[slot])}</span></li>
              ))}
            </ul>
            {ootd.note && <p className="text-xs leading-snug text-muted">{ootd.note}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <button className="btn-primary !min-h-[40px] text-xs" onClick={() => { applyOutfit(ootd.outfit); navigate('/create'); }}><Shirt size={14} /> {t('Wear it')}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="skeleton h-40 w-full rounded-xl opacity-60" />
      )}
    </section>
  );
}
