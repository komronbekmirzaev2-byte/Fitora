import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ExternalLink, Search, ShoppingBag, Info } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { useLang, t, getLang } from '../../i18n/index.js';
import { SHOPS, searchQuery, shopUrl, uzumViaGoogle } from '../../data/searchTerms.js';
import { SLOT_LABEL } from '../../data/catalog.js';
import { TOP_SPECS } from '../../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../../engine/ClothingGenerator/accessories.js';

const ORDER = ['outer', 'mid', 'inner', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];
const specOf = (type) => TOP_SPECS[type] || BOTTOM_SPECS[type] || SHOE_SPECS[type] || ACCESSORY_SPECS[type];
const QLANG = [['ru', 'RU'], ['uz', 'UZ'], ['en', 'EN']];

/** Opens the real search page of an online shop with a prepared query. Nothing is scraped or invented. */
export default function Find() {
  useLang();
  const [params, setParams] = useSearchParams();
  const saved = useStore((s) => s.saved);
  const current = useStore((s) => s.outfit);
  const toast = useStore((s) => s.toast);
  const gender = useStore((s) => s.avatar.gender);
  const outfitId = params.get('outfit') || 'current';
  const source = outfitId === 'current' ? current : (saved.find((o) => o.id === outfitId) || { outfit: current }).outfit;
  const [shop, setShop] = useState(params.get('shop') || 'uzum');
  const [qlang, setQlang] = useState(getLang());
  const items = useMemo(() => ORDER.map((slot) => ({ slot, it: source[slot] })).filter((x) => x.it && x.it.type && specOf(x.it.type) && !String(x.it.type).startsWith('base-')), [source]);
  const [custom, setCustom] = useState({});
  useEffect(() => setCustom({}), [outfitId, qlang, gender]);
  const q = (slot, it) => (custom[slot] ?? searchQuery(it, qlang, { gender }));
  const open = (slot, it, shopId = shop) => {
    const w = window.open(shopUrl(shopId, q(slot, it), qlang), '_blank', 'noopener');
    return w;
  };
  const openAll = () => {
    let blocked = false;
    items.forEach(({ slot, it }) => {
      if (!open(slot, it)) blocked = true;
    });
    if (blocked) toast(t('Your browser blocked some tabs. Allow pop-ups for this site, or open the items one by one.'), 'info');
  };
  const shopName = SHOPS.find((s) => s.id === shop).name;

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-4 pb-10 pt-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('Find clothes')}</h1>
      <p className="mt-1 text-sm text-muted">{t('FITORA turns the pieces of your look into search queries and opens the shop’s own search page. No made-up products or prices.')}</p>

      <div className="panel mt-5 space-y-4 p-4">
        <div>
          <label className="label" htmlFor="fo">{t('Outfit')}</label>
          <select id="fo" className="field" value={outfitId} onChange={(e) => setParams({ outfit: e.target.value, shop }, { replace: true })}>
            <option value="current">{t('Current look in the builder')}</option>
            {saved.map((o) => <option key={o.id} value={o.id}>{t(o.name)}</option>)}
          </select>
        </div>
        <div>
          <span className="label">{t('Shop')}</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Shop')}>
            {SHOPS.map((s) => <button key={s.id} role="radio" aria-checked={shop === s.id} className="chip" data-on={shop === s.id} onClick={() => setShop(s.id)}>{s.name}</button>)}
          </div>
        </div>
        <div>
          <span className="label">{t('Query language')}</span>
          <div className="flex gap-2">{QLANG.map(([id, l]) => <button key={id} className="chip" data-on={qlang === id} onClick={() => setQlang(id)}>{l}</button>)}</div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card mx-auto mt-6 max-w-lg p-8 text-center">
          <ShoppingBag size={32} className="mx-auto text-violet" />
          <h2 className="mt-3 font-display text-xl font-bold">{t('Nothing to search for yet')}</h2>
          <p className="mt-1 text-sm text-muted">{t('Dress your avatar first, then come back to find the real clothes.')}</p>
          <Link to="/create" className="btn-primary mt-4">{t('Create outfit')}</Link>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">{t('{n} pieces in this look', { n: items.length })}</h2>
            <button className="btn-primary" onClick={openAll}><ExternalLink size={16} /> {t('Search the whole look in {shop}', { shop: shopName })}</button>
          </div>
          <ul className="mt-3 space-y-2.5">
            {items.map(({ slot, it }) => {
              const href = shopUrl(shop, q(slot, it), qlang);
              return (
                <li key={slot} className="card flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-center gap-3 sm:w-[38%]">
                    <span className="h-9 w-9 shrink-0 rounded-lg border border-white/15" style={{ background: it.color }} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{t(it.name || specOf(it.type).label)}</p>
                      <p className="text-[11px] text-muted">{t(SLOT_LABEL[slot])}</p>
                    </div>
                  </div>
                  <div className="relative min-w-0 flex-1">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input className="field !min-h-[42px] !pl-9" value={q(slot, it)} aria-label={t('Search query')} onChange={(e) => setCustom({ ...custom, [slot]: e.target.value })} />
                  </div>
                  <a className="btn-ghost !min-h-[42px] shrink-0 justify-center" href={href} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={15} /> {t('Search')}
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="mt-6 flex gap-2 rounded-xl border border-white/10 p-3 text-xs leading-relaxed text-muted">
        <Info size={16} className="mt-0.5 shrink-0 text-violet" />
        <p>
          {t('Results come from the shop itself and may differ from the 3D model. Opening a shop never changes your saved looks.')}{' '}
          {shop === 'uzum' && (
            <>
              {t('If Uzum’s search page does not open, use')}{' '}
              <a className="text-violet underline" href={uzumViaGoogle(items[0] ? q(items[0].slot, items[0].it) : '')} target="_blank" rel="noopener noreferrer">{t('the same query through Google')}</a>.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
