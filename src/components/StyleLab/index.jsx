import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Wand2, Check, X, CloudSun, Dices, Snowflake, Sun, Columns2, Type, Layers, RefreshCw, Shirt, Search, Thermometer, Umbrella, Wind } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { t, useLang } from '../../i18n/index.js';
import { buildPool, fetchWeather } from '../../services/StylistAPI/index.js';
import { improveLook, weatherNeeds, seasonOfDate, seasonOfTemp, generateOutfits, seasonalSet, buildFromText } from '../../engine/StyleAdvisor/index.js';
import { analyseOutfit } from '../../engine/StyleAnalysis/index.js';
import { outfitImage } from '../../services/ThumbnailRenderer/index.js';
import { attrsOf, featureLabel, seasonLabel } from '../../data/attributes.js';
import { SLOT_LABEL, SLOT_OF } from '../../data/catalog.js';
import { ProductImage } from '../ClothingCard/index.jsx';
import { specOf } from '../ItemDetails/index.jsx';
import { FABRICS } from '../../engine/FabricMaterials/index.js';

const AvatarViewer = lazy(() => import('../AvatarViewer/index.jsx'));
const FabricViewCanvas = lazy(() => import('./FabricViewCanvas.jsx'));
import ItemDetails from '../ItemDetails/index.jsx';
const ORDER = ['outer', 'mid', 'inner', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];

const nameOf = (it) => (!it ? '' : t(it.name || (specOf(it.type) && specOf(it.type).label) || it.type));
const merge = (outfit, patch) => {
  const o = { ...outfit };
  for (const [k, v] of Object.entries(patch)) {
    if (v) o[k] = v;
    else delete o[k];
  }
  return o;
};

/** Shared state of the Style Lab: item pool (wardrobe ± catalogue) and live weather. */
export function useStyleLab() {
  const wardrobe = useStore((s) => s.wardrobe);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const [useCatalog, setUseCatalog] = useState(wardrobe.length < 6);
  const pool = useMemo(() => buildPool(wardrobe, useCatalog || wardrobe.length < 3), [wardrobe, useCatalog]);
  const [weather, setWeather] = useState(settings.weather && Date.now() - settings.weather.at < 3 * 3600e3 ? settings.weather : null);
  const saveWeather = (w) => {
    setWeather(w);
    setSettings({ weather: w ? { ...w, at: Date.now() } : null, city: w ? w.city : settings.city });
  };
  return { pool, useCatalog, setUseCatalog, wardrobeCount: wardrobe.length, weather, setWeather: saveWeather, city: settings.city || '' };
}

function OutfitThumb({ outfit, className = '', alt = '' }) {
  const avatar = useStore((s) => s.avatar);
  const textures = useStore((s) => s.textures);
  const [img, setImg] = useState(null);
  const key = JSON.stringify(outfit);
  useEffect(() => {
    let ok = true;
    setImg(null);
    outfitImage({ avatar, outfit, uploads: textures, width: 300, height: 375, quality: 'medium' }).then((u) => ok && setImg(u)).catch(() => {});
    return () => (ok = false);
  }, [key, avatar.gender, avatar.build, avatar.height, avatar.skin, avatar.hairStyle]);
  return (
    <div className={`overflow-hidden rounded-xl bg-[#17181d] ${className}`}>
      {img ? <img src={img} alt={alt} className="h-full w-full object-cover" /> : <div className="skeleton h-full w-full opacity-60" />}
    </div>
  );
}

function ItemList({ outfit }) {
  return (
    <ul className="space-y-1 text-[12px]">
      {ORDER.filter((s) => outfit[s]).map((s) => (
        <li key={s} className="flex min-w-0 items-center gap-1.5">
          <i className="h-3 w-3 shrink-0 rounded-full border border-white/20" style={{ background: outfit[s].color }} />
          <span className="truncate">{nameOf(outfit[s])}</span>
        </li>
      ))}
    </ul>
  );
}

function Section({ icon: Icon, title, hint, children, right }) {
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Icon size={18} className="shrink-0 text-violet" /> {title}</h2>
          {hint && <p className="mt-0.5 text-[11px] leading-snug text-muted">{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

// ---------------- Smart Weather ----------------
export function SmartWeather({ lab }) {
  useLang();
  const toast = useStore((s) => s.toast);
  const outfit = useStore((s) => s.outfit);
  const [city, setCity] = useState(lab.city);
  const [busy, setBusy] = useState(false);
  const get = async () => {
    if (!city.trim() || busy) return;
    setBusy(true);
    try {
      const w = await fetchWeather(city.trim());
      lab.setWeather({ ...w, city: city.trim() });
    } catch (e) {
      toast(t(e.code === 'city' ? 'City not found' : 'Could not load the weather'), 'error');
    } finally {
      setBusy(false);
    }
  };
  const w = lab.weather;
  const nd = weatherNeeds(w);
  const has = (n) => {
    const it = outfit[n.slot];
    if (!it || !it.type) return false;
    if (!n.feature) return true;
    const f = attrsOf(it).features;
    return n.feature === 'wet' ? f.includes('waterproof') || f.includes('waterResistant') : f.includes(n.feature);
  };
  return (
    <Section icon={CloudSun} title={t('Smart Weather')} hint={t('Live weather from Open-Meteo (free, no key). Advice uses the real characteristics of your pieces.')}>
      <div className="flex gap-2">
        <input className="field !min-h-[40px]" placeholder={t('City, e.g. Tashkent')} value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && get()} aria-label={t('City for live weather')} />
        <button className="btn-ghost !min-h-[40px] shrink-0" disabled={busy} onClick={get}>{busy ? <RefreshCw size={15} className="animate-spin" /> : t('Get weather')}</button>
      </div>
      {w ? (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/[.04] p-3 text-sm">
            <span className="font-semibold">{w.place}</span>
            <span className="flex items-center gap-1"><Thermometer size={14} /> {w.temp}°C</span>
            {w.rain && <span className="flex items-center gap-1 text-sky-300"><Umbrella size={14} /> {t('rain')}</span>}
            <span className="flex items-center gap-1 text-muted"><Wind size={14} /> {w.wind} {t('km/h')}</span>
            <span className="chip !min-h-0 !py-0.5 text-[11px]" data-on="true">{t(seasonLabel(nd.season))}</span>
          </div>
          {nd.needs.length + nd.avoid.length > 0 && (
            <ul className="space-y-1.5 text-[13px]">
              {nd.needs.map((n, i) => (
                <li key={i} className="flex items-center gap-2">
                  {has(n) ? <Check size={15} className="shrink-0 text-emerald-400" /> : <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full border border-amber-400 text-[10px] text-amber-300">!</span>}
                  <span className={has(n) ? 'text-muted' : ''}>{t(n.key)}</span>
                  {n.soft && <span className="ml-auto text-[10px] text-muted">{t('nice to have')}</span>}
                </li>
              ))}
              {nd.avoid.map((n, i) => (
                <li key={'a' + i} className="flex items-center gap-2">
                  {outfit[n.slot] ? <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full border border-amber-400 text-[10px] text-amber-300">!</span> : <Check size={15} className="shrink-0 text-emerald-400" />}
                  <span>{t(n.key)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted">{t('Use “Improve my look” below to fix what is missing in one tap.')}</p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">{t('Enter your city to get advice for today’s weather.')}</p>
      )}
    </Section>
  );
}

// ---------------- Improve my look ----------------
export function ImproveLook({ lab, onCompare }) {
  useLang();
  const outfit = useStore((s) => s.outfit);
  const setSlot = useStore((s) => s.setSlot);
  const removeSlot = useStore((s) => s.removeSlot);
  const toast = useStore((s) => s.toast);
  const [declined, setDeclined] = useState([]);
  const [applied, setApplied] = useState([]); // [{ id, prev }] for undo
  const [details, setDetails] = useState(null);
  const season = (lab.weather && seasonOfTemp(lab.weather.temp)) || seasonOfDate();
  const list = useMemo(() => improveLook(outfit, lab.pool, { weather: lab.weather, season, max: 8 }), [outfit, lab.pool, lab.weather, season]);
  const visible = list.filter((s) => !declined.includes(s.id + nameOf(s.item))).slice(0, 5);
  const score = analyseOutfit(outfit).score;
  const apply = (s) => {
    const prev = {};
    for (const [slot, it] of Object.entries(s.patch)) {
      prev[slot] = outfit[slot] || null;
      it ? setSlot(slot, it) : removeSlot(slot);
    }
    setApplied((a) => [{ id: s.id, prev, key: s.key, params: s.params }, ...a].slice(0, 5));
    toast(t('Applied: {s}', { s: t(s.key, { name: nameOf(s.item) }) }), 'success');
  };
  const undo = (a) => {
    for (const [slot, it] of Object.entries(a.prev)) it ? setSlot(slot, it) : removeSlot(slot);
    setApplied((x) => x.filter((y) => y !== a));
  };
  return (
    <Section
      icon={Wand2}
      title={t('Improve my look')}
      hint={t('Concrete changes from your wardrobe{c}. Nothing changes until you press Apply.', { c: lab.useCatalog ? t(' and the FITORA catalogue') : '' })}
      right={<span className="shrink-0 rounded-full bg-white/[.06] px-2.5 py-1 text-xs font-semibold" title={t('Style Score')}>{score}</span>}
    >
      {visible.length === 0 ? (
        <p className="text-sm text-muted">{t('Looks good — no changes to suggest for this season and weather.')}</p>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((s) => (
            <li key={s.id + nameOf(s.item)} className="flex gap-3 rounded-xl border border-white/5 bg-white/[.03] p-2.5">
              {s.item ? (
                <button className="h-16 w-16 shrink-0 overflow-hidden rounded-lg" onClick={() => setDetails(s.item)} aria-label={t('Details')}>
                  <ProductImage item={s.item} slot={s.slot} category={SLOT_OF[s.slot]} size={160} className="h-full w-full" alt={nameOf(s.item)} />
                </button>
              ) : (
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-white/[.04]"><X size={20} className="text-muted" /></div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-snug">{t(s.key, { name: nameOf(s.item) })}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{t(s.reason)}</p>
                {s.item && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {attrsOf(s.item).features.filter((f) => f !== 'uninsulated').slice(0, 3).map((f) => <span key={f} className="rounded-full bg-white/[.06] px-1.5 py-0.5 text-[10px]">{t(featureLabel(f))}</span>)}
                    {s.source === 'catalog' && <span className="rounded-full bg-violet/15 px-1.5 py-0.5 text-[10px] text-violet">{t('not in your wardrobe')}</span>}
                    {s.gain > 0 && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">+{s.gain}</span>}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button className="btn-primary !min-h-[34px] !px-3 text-xs" onClick={() => apply(s)}><Check size={14} /> {t('Apply')}</button>
                  <button className="btn-ghost !min-h-[34px] !px-3 text-xs" onClick={() => setDeclined((d) => [...d, s.id + nameOf(s.item)])}><X size={14} /> {t('Decline')}</button>
                  <button className="btn-ghost !min-h-[34px] !px-3 text-xs" onClick={() => onCompare(merge(outfit, s.patch), t(s.key, { name: nameOf(s.item) }))}><Columns2 size={14} /> {t('Compare')}</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {applied.length > 0 && (
        <div className="mt-3 space-y-1 border-t border-white/5 pt-2">
          {applied.map((a, i) => (
            <div key={i} className="flex items-center gap-2 text-[11px] text-muted">
              <Check size={12} className="text-emerald-400" /><span className="truncate">{t(a.key, { name: t(a.params.name) })}</span>
              <button className="ml-auto underline" onClick={() => undo(a)}>{t('Undo')}</button>
            </div>
          ))}
        </div>
      )}
      {declined.length > 0 && <button className="mt-2 text-[11px] text-muted underline" onClick={() => setDeclined([])}>{t('Show declined suggestions again')}</button>}
      {details && (
        <Suspense fallback={null}>
          <ItemDetails entry={{ item: details, name: details.name }} onClose={() => setDetails(null)} initialTab="shop" />
        </Suspense>
      )}
    </Section>
  );
}

// ---------------- Outfit generator + seasonal sets ----------------
function OutfitCard({ outfit, title, onWear, onCompare }) {
  const score = analyseOutfit(outfit).score;
  return (
    <div className="flex gap-3 rounded-xl border border-white/5 bg-white/[.03] p-2.5">
      <OutfitThumb outfit={outfit} className="aspect-[4/5] w-24 shrink-0" alt={title} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-1 flex items-center justify-between gap-2"><span className="truncate text-[13px] font-semibold">{title}</span><span className="shrink-0 text-[11px] text-muted">{score}</span></div>
        <ItemList outfit={outfit} />
        <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
          <button className="btn-primary !min-h-[34px] !px-3 text-xs" onClick={onWear}><Shirt size={14} /> {t('Wear it')}</button>
          <button className="btn-ghost !min-h-[34px] !px-3 text-xs" onClick={onCompare}><Columns2 size={14} /> {t('Compare')}</button>
        </div>
      </div>
    </div>
  );
}

export function OutfitGeneratorPanel({ lab, onCompare }) {
  useLang();
  const applyOutfit = useStore((s) => s.applyOutfit);
  const toast = useStore((s) => s.toast);
  const [mode, setMode] = useState('any');
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const items = useMemo(() => {
    if (mode === 'winter' || mode === 'summer') {
      const out = [];
      const seen = new Set();
      for (let i = 0; out.length < 3 && i < 12; i++) {
        const o = seasonalSet(lab.pool, mode, { seed: seed + i * 31, weather: null });
        if (!o) break;
        const k = JSON.stringify(o);
        if (!seen.has(k)) (seen.add(k), out.push({ outfit: o }));
      }
      return out;
    }
    return generateOutfits(lab.pool, 4, { seed, season: mode === 'weather' && lab.weather ? seasonOfTemp(lab.weather.temp) : null, weather: mode === 'weather' ? lab.weather : null });
  }, [lab.pool, mode, seed, lab.weather]);
  const wear = (o) => {
    applyOutfit(o);
    toast(t('The outfit is on your avatar'), 'success');
  };
  const MODES = [['any', 'Any', Dices], ['winter', 'Winter set', Snowflake], ['summer', 'Summer set', Sun], ...(lab.weather ? [['weather', 'For today’s weather', CloudSun]] : [])];
  return (
    <Section icon={Layers} title={t('Outfit Generator')} hint={t('Several complete looks at once. Winter sets get a warm jacket and insulated shoes; summer sets have no jacket.')}
      right={<button className="btn-ghost !min-h-[36px] shrink-0 text-xs" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}><RefreshCw size={14} /> {t('More')}</button>}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {MODES.map(([id, l, I]) => <button key={id} className="chip" data-on={mode === id} onClick={() => setMode(id)}><I size={13} /> {t(l)}</button>)}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{t('Not enough matching pieces. Turn on the catalogue or add pieces to your wardrobe.')}</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
          {items.map((x, i) => (
            <OutfitCard key={i} outfit={x.outfit} title={`${t('Look')} ${i + 1}`} onWear={() => wear(x.outfit)} onCompare={() => onCompare(x.outfit, `${t('Look')} ${i + 1}`)} />
          ))}
        </div>
      )}
    </Section>
  );
}

// ---------------- Style Builder ----------------
const EXAMPLES = ['Black winter look for the office', 'Summer sporty look with white sneakers', 'Jeans and a hoodie for a walk in the rain', 'Beige casual look for autumn'];
export function StyleBuilder({ lab, onCompare }) {
  useLang();
  const applyOutfit = useStore((s) => s.applyOutfit);
  const toast = useStore((s) => s.toast);
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [n, setN] = useState(0);
  const run = (q = text, again = false) => {
    if (!q.trim()) return;
    const r = buildFromText(q, lab.pool, again ? { seed: Date.now() & 0xffff } : {});
    if (!r) return toast(t('Your wardrobe is empty'), 'info');
    setRes({ ...r, q });
    setN((x) => x + 1);
  };
  const p = res && res.parsed;
  return (
    <Section icon={Type} title={t('Style Builder')} hint={t('Describe a look in your own words: colour, season, occasion, pieces. It is built from your wardrobe without AI.')}>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), run())}>
        <input className="field !min-h-[40px]" placeholder={t('E.g. black winter look for the office')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Describe the look')} />
        <button className="btn-primary !min-h-[40px] shrink-0" type="submit"><Wand2 size={15} /> {t('Build the look')}</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((e) => <button key={e} className="chip !h-auto !min-h-[30px] max-w-full py-1 text-left text-[11px] !whitespace-normal" onClick={() => (setText(t(e)), run(t(e)))}>{t(e)}</button>)}
      </div>
      {res && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1 text-[10px]">
            {p.season && <span className="rounded-full bg-white/[.06] px-2 py-0.5">{t(seasonLabel(p.season))}</span>}
            {p.rain && <span className="rounded-full bg-white/[.06] px-2 py-0.5">{t('rain')}</span>}
            {p.style && <span className="rounded-full bg-white/[.06] px-2 py-0.5">{t({ smart: 'Smart', sporty: 'Sporty', casual: 'Casual' }[p.style])}</span>}
            {p.colours.map((c) => <span key={c} className="rounded-full bg-white/[.06] px-2 py-0.5">{t(c)}</span>)}
          </div>
          <OutfitCard key={n} outfit={res.outfit} title={res.q} onWear={() => (applyOutfit(res.outfit), toast(t('The outfit is on your avatar'), 'success'))} onCompare={() => onCompare(res.outfit, res.q)} />
          {(res.missingTypes.length > 0 || res.missingColours.length > 0) && (
            <p className="text-[11px] text-amber-200/90">{t('Not everything was found in your pieces: you can look for the missing item in a shop from its card.')}</p>
          )}
          <button className="btn-ghost !min-h-[34px] w-full text-xs" onClick={() => run(res.q, true)}><RefreshCw size={14} /> {t('Another variant')}</button>
        </div>
      )}
    </Section>
  );
}

// ---------------- Compare outfits ----------------
export function CompareOutfits({ right, title, onClose }) {
  useLang();
  const avatar = useStore((s) => s.avatar);
  const outfit = useStore((s) => s.outfit);
  const saved = useStore((s) => s.saved);
  const applyOutfit = useStore((s) => s.applyOutfit);
  const toast = useStore((s) => s.toast);
  const [other, setOther] = useState(right ? { outfit: right, title } : saved[0] ? { outfit: saved[0].outfit, title: saved[0].name } : null);
  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const a = analyseOutfit(outfit).score;
  const b = other ? analyseOutfit(other.outfit).score : null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('Compare outfits')}>
      <div className="flex max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-panel sm:max-h-[94dvh] sm:rounded-3xl" style={{ paddingBottom: 'var(--sab)' }}>
        <header className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
          <Columns2 size={18} className="text-violet" />
          <h2 className="flex-1 truncate font-display text-lg font-extrabold">{t('Compare outfits')}</h2>
          <button className="btn-icon !h-10 !w-10" aria-label={t('Close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-2 sm:gap-4 sm:p-4">
          {[{ o: outfit, title: t('Current outfit'), score: a }, other && { o: other.outfit, title: other.title, score: b }].map((x, i) => (
            <div key={i} className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center justify-between gap-2 px-1"><span className="truncate text-sm font-semibold">{x ? x.title : t('Pick an outfit')}</span>{x && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${i === 1 && b > a ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[.06]'}`}>{x.score}</span>}</div>
              <div className="relative h-[min(58dvh,560px)] overflow-hidden rounded-2xl border border-white/5">
                {x ? (
                  <Suspense fallback={<div className="skeleton h-full w-full" />}>
                    <AvatarViewer avatar={avatar} outfit={x.o} className="h-full w-full" showReset={false} />
                  </Suspense>
                ) : (
                  <div className="grid h-full place-items-center p-4 text-center text-sm text-muted">{t('Save outfits or generate looks to compare them.')}</div>
                )}
              </div>
              {x && <div className="px-1"><ItemList outfit={x.o} /></div>}
            </div>
          ))}
        </div>
        <footer className="flex flex-wrap items-center gap-2 border-t border-white/5 p-3">
          {saved.length > 0 && (
            <select className="field !min-h-[40px] max-w-[60%] flex-1 text-sm" aria-label={t('Compare with a saved outfit')} value="" onChange={(e) => { const s = saved.find((x) => x.id === e.target.value); if (s) setOther({ outfit: s.outfit, title: s.name }); }}>
              <option value="">{t('Compare with a saved outfit…')}</option>
              {saved.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {other && <button className="btn-primary ml-auto" onClick={() => { applyOutfit(other.outfit); toast(t('The outfit is on your avatar'), 'success'); onClose(); }}><Check size={16} /> {t('Wear the right one')}</button>}
        </footer>
      </div>
    </div>
  );
}

// ---------------- Fabric View ----------------
export function FabricView() {
  useLang();
  const outfit = useStore((s) => s.outfit);
  const pieces = ORDER.filter((s) => outfit[s] && outfit[s].type && !outfit[s]._base).map((s) => ({ slot: s, it: outfit[s] }));
  const [sel, setSel] = useState(0);
  const cur = pieces[Math.min(sel, pieces.length - 1)];
  const fabric = cur ? (cur.it.partMaterials && cur.it.partMaterials.upper) || cur.it.fabric || 'cotton' : 'cotton';
  const color = cur ? (cur.it.partColors && cur.it.partColors.upper) || cur.it.color || '#888' : '#888';
  const a = cur ? attrsOf(cur.it) : null;
  return (
    <Section icon={Search} title={t('Fabric View')} hint={t('A close-up of the material of each piece you wear: weave, pile, shine. Drag to turn it.')}>
      {pieces.length === 0 ? (
        <p className="text-sm text-muted">{t('Put on a few items to see the style analysis.')}</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {pieces.map((p, i) => <button key={p.slot} className="chip !min-h-[32px] text-[11px]" data-on={i === sel} onClick={() => setSel(i)}><i className="h-3 w-3 rounded-full border border-white/20" style={{ background: p.it.color }} /> {t(SLOT_LABEL[p.slot])}</button>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
            <div className="relative aspect-square overflow-hidden rounded-2xl border border-white/5 bg-[#17181d]">
              <Suspense fallback={<div className="skeleton h-full w-full" />}>
                <FabricViewCanvas fabric={fabric} color={color} />
              </Suspense>
            </div>
            <FabricFacts fabric={fabric} item={cur.it} attrs={a} />
          </div>
        </>
      )}
    </Section>
  );
}

// General, well-known properties of each material (not claims about a particular product).
const FABRIC_INFO = {
  cotton: ['Breathable and soft', 'Absorbs moisture, dries slowly'],
  denim: ['Dense cotton twill', 'Durable, softens with wear'],
  leather: ['Wind-resistant and durable', 'Needs care against water stains'],
  calf: ['Smooth, polished finish', 'Classic for formal shoes'],
  suede: ['Velvety nap', 'Sensitive to water without impregnation'],
  nubuck: ['Fine nap, more durable than suede', 'Sensitive to water without impregnation'],
  wool: ['Warm even when slightly damp', 'Natural odour resistance'],
  fleece: ['Light and warm', 'Dries fast, blows through in wind'],
  nylon: ['Light, strong, wind-resistant', 'Repels water only with a coating'],
  down: ['Highest warmth for its weight', 'Loses warmth when soaked'],
  membrane: ['Does not let water in', 'Lets vapour out (breathable membrane)'],
  polyester: ['Holds shape, dries fast', 'Breathes worse than cotton'],
  mesh: ['Very breathable', 'Not for rain or cold'],
  glossy: ['High-gloss lacquer finish'],
  carbon: ['Rigid, light inserts'],
  rubber: ['Grippy and waterproof'],
};
function FabricFacts({ fabric, item, attrs }) {
  const f = FABRICS[fabric] || FABRICS.cotton;
  return (
    <div className="space-y-2 text-[13px]">
      <p className="font-display text-base font-bold">{t(f.label)}</p>
      <p className="text-muted">{t(f.desc)}</p>
      <ul className="space-y-1">
        {(FABRIC_INFO[fabric] || []).map((x) => <li key={x} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet" />{t(x)}</li>)}
      </ul>
      {attrs && (attrs.features.length > 0 || attrs.seasons.length > 0) && (
        <div className="border-t border-white/5 pt-2">
          <p className="mb-1 text-[11px] text-muted">{t('This piece')} — {nameOf(item)}</p>
          <div className="flex flex-wrap gap-1">
            {attrs.seasons.map((s) => <span key={s} className="rounded-full bg-white/[.06] px-2 py-0.5 text-[11px]">{t(seasonLabel(s))}</span>)}
            {attrs.features.map((x) => <span key={x} className="rounded-full bg-white/[.06] px-2 py-0.5 text-[11px]">{t(featureLabel(x))}</span>)}
          </div>
        </div>
      )}
    </div>
  );
}

export { OutfitThumb };
