import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Shirt, Trash2 } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { useLang, t, getLang, dateLong, monthYear, weekdayShort } from '../../i18n/index.js';
import { idb } from '../../services/Storage/index.js';
import { todayKey } from '../../engine/OutfitGenerator/index.js';

const key = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function Thumb({ id }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let ok = true;
    idb.get(`preview:${id}`).then((u) => ok && setSrc(typeof u === 'string' ? u : null));
    return () => (ok = false);
  }, [id]);
  return src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="skeleton block h-full w-full opacity-60" />;
}

/** Outfit Calendar: plan saved looks for specific days. Stored with the rest of your data. */
export default function Calendar() {
  useLang();
  const loc = getLang() === 'uz' ? 'uz-UZ' : 'ru-RU';
  const calendar = useStore((s) => s.calendar);
  const setCalendar = useStore((s) => s.setCalendar);
  const saved = useStore((s) => s.saved);
  const openOutfit = useStore((s) => s.openOutfit);
  const navigate = useNavigate();
  const now = new Date();
  const [ym, setYm] = useState([now.getFullYear(), now.getMonth()]);
  const [sel, setSel] = useState(todayKey());
  const [y, m] = ym;
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7; // week starts on Monday
  const days = new Date(y, m + 1, 0).getDate();
  const cells = useMemo(() => [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)], [lead, days]);
  const month = monthYear(first);
  const wd = useMemo(() => Array.from({ length: 7 }, (_, i) => weekdayShort((i + 1) % 7)), [loc]);
  const byId = (id) => saved.find((o) => o.id === id);
  const selOutfit = byId(calendar[sel]);
  const go = (d) => setYm(([yy, mm]) => { const n = new Date(yy, mm + d, 1); return [n.getFullYear(), n.getMonth()]; });

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-10 pt-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('Outfit Calendar')}</h1>
      <p className="mt-1 text-sm text-muted">{t('Plan your saved looks for specific days.')}</p>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="panel p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between">
            <button className="btn-icon" aria-label={t('Previous month')} onClick={() => go(-1)}><ChevronLeft size={18} /></button>
            <h2 className="font-display text-lg font-bold capitalize">{month}</h2>
            <button className="btn-icon" aria-label={t('Next month')} onClick={() => go(1)}><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">{wd.map((w, i) => <span key={i} className="py-1 capitalize">{w}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={i} />;
              const k = key(y, m, d);
              const o = byId(calendar[k]);
              return (
                <button key={i} aria-pressed={sel === k} aria-label={`${d} ${month}${o ? ' – ' + t(o.name) : ''}`} onClick={() => setSel(k)} className={`relative aspect-square overflow-hidden rounded-xl border text-xs font-semibold transition ${sel === k ? 'border-violet shadow-glow' : 'border-white/10 hover:border-white/25'} ${k === todayKey() ? 'bg-violet/15' : 'bg-card'}`}>
                  {o && <span className="absolute inset-0 opacity-70"><Thumb id={o.id} /></span>}
                  <span className={`absolute left-1 top-0.5 z-10 ${o ? 'rounded bg-black/55 px-1' : ''}`}>{d}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel space-y-3 p-4">
          <h3 className="font-display text-base font-bold">{dateLong(new Date(sel + 'T12:00:00'))}</h3>
          {saved.length === 0 ? (
            <div className="text-sm text-muted">
              <p>{t('No saved outfits yet')}</p>
              <Link to="/create" className="btn-primary mt-3">{t('Create outfit')}</Link>
            </div>
          ) : (
            <>
              {selOutfit && (
                <div className="flex gap-3 rounded-xl bg-black/20 p-2.5">
                  <div className="h-24 w-[72px] shrink-0 overflow-hidden rounded-lg"><Thumb id={selOutfit.id} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t(selOutfit.name)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button className="btn-primary !min-h-[38px] text-xs" onClick={() => { openOutfit(selOutfit.id); navigate('/create'); }}><Shirt size={14} /> {t('Wear')}</button>
                      <button className="btn-ghost !min-h-[38px] text-xs" onClick={() => setCalendar(sel, null)}><Trash2 size={14} /> {t('Clear day')}</button>
                    </div>
                  </div>
                </div>
              )}
              <div>
                <label className="label" htmlFor="co">{selOutfit ? t('Change outfit for this day') : t('Choose an outfit for this day')}</label>
                <select id="co" className="field" value={calendar[sel] || ''} onChange={(e) => setCalendar(sel, e.target.value || null)}>
                  <option value="">{t('— none —')}</option>
                  {saved.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
                </select>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
