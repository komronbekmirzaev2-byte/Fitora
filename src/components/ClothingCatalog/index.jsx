import React, { useMemo, useState, useEffect, useDeferredValue } from 'react';
import { Search, X, SlidersHorizontal, Heart } from 'lucide-react';
import ClothingCard from '../ClothingCard/index.jsx';
import ItemDetails from '../ItemDetails/index.jsx';
import { SEASONS, FEATURES, SHOE_MATERIALS, SHOE_KINDS, matchesShoeFilter } from '../../data/attributes.js';
import { itemFromProduct } from '../../data/catalog.js';
import { PRODUCTS, CATEGORIES, COLOR_FILTERS, ACC_TABS } from '../../data/catalog.js';
import { useStore } from '../../hooks/useStore.js';
import { t } from '../../i18n/index.js';

const inCat = (p, cat) => cat === 'all' || p.category === cat || (p.category === 'accessories' && ACC_TABS.some(([id, , slot]) => id === cat && slot === p.slot));

const SORTS = [
  ['popular', 'Popular'],
  ['new', 'Newest'],
  ['name', 'Name A–Z'],
];

/**
 * Product catalogue with search, category tabs, family / colour filters, sorting and favourites.
 * layout 'grid' = vertical grid, 'row' = single horizontally scrolling row (mobile peek sheet).
 */
export default function ClothingCatalog({ category: catProp, onCategory, layout = 'grid', columns = 2, hideTabs = false, onWear, showFilters = true }) {
  const [catLocal, setCatLocal] = useState('all');
  const category = catProp ?? catLocal;
  const setCat = onCategory || setCatLocal;
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const [family, setFamily] = useState('all');
  const [color, setColor] = useState('all');
  const [sort, setSort] = useState('popular');
  const [favOnly, setFavOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(24);
  const [details, setDetails] = useState(null);
  // footwear filters: kind, season, characteristics (all must be present), upper material
  const [shoeF, setShoeF] = useState({ kind: '', season: '', features: [], material: '' });
  const shoeFilterOn = !!(shoeF.kind || shoeF.season || shoeF.features.length || shoeF.material);

  const favourites = useStore((s) => s.favourites);
  const toggleFavourite = useStore((s) => s.toggleFavourite);
  const wardrobe = useStore((s) => s.wardrobe);
  const outfit = useStore((s) => s.outfit);
  const wearProduct = useStore((s) => s.wearProduct);
  const addToWardrobe = useStore((s) => s.addProductToWardrobe);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    setFamily('all');
    setLimit(24);
  }, [category]);
  useEffect(() => setLimit(24), [dq, color, sort, favOnly, family, shoeF]);

  const families = useMemo(() => {
    const set = new Set();
    PRODUCTS.forEach((p) => inCat(p, category) && set.add(p.family));
    return [...set];
  }, [category]);

  const list = useMemo(() => {
    const q2 = dq.trim().toLowerCase();
    let r = PRODUCTS.filter(
      (p) =>
        inCat(p, category) &&
        (family === 'all' || p.family === family) &&
        (color === 'all' || p.colorClass === color) &&
        (p.category !== 'footwear' || !shoeFilterOn || matchesShoeFilter(itemFromProduct(p), shoeF)) &&
        (!shoeFilterOn || p.category === 'footwear') &&
        (!favOnly || favourites.includes(p.id)) &&
        (!q2 || `${p.name} ${t(p.name)} ${p.family} ${t(p.family)} ${t(p.colorName)} ${p.colorName} ${p.fabric} ${t(p.description)}`.toLowerCase().includes(q2))
    );
    const cmp = {
      popular: (a, b) => b.popularity - a.popularity,
      new: (a, b) => b.addedAt - a.addedAt,
      name: (a, b) => t(a.name).localeCompare(t(b.name)),
    }[sort];
    return r.sort(cmp);
  }, [dq, category, family, color, sort, favOnly, favourites, shoeF]);

  const wornIds = new Set(Object.values(outfit).filter(Boolean).map((i) => i.productId));
  const inWardrobe = (id) => wardrobe.some((w) => w.kind === 'catalog' && w.productId === id);
  const wear = (p) => {
    wearProduct(p);
    onWear && onWear(p);
  };
  const add = (p) => {
    const ok = addToWardrobe(p);
    toast(ok ? `${t(p.baseName)} — ${t('added to your wardrobe')}` : t('Already in your wardrobe'), ok ? 'success' : 'info');
  };

  const tabs = [{ id: 'all', short: 'All' }, ...CATEGORIES, ...ACC_TABS.map(([id, short]) => ({ id, short }))];
  const row = layout === 'row';

  return (
    <div className={row ? 'flex h-full flex-col' : ''}>
      {!hideTabs && (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label={t('Categories')}>
          {tabs.map((tb) => (
            <button key={tb.id} role="tab" aria-selected={category === tb.id} className="chip" data-on={category === tb.id} onClick={() => setCat(tb.id)}>
              {t(tb.short)}
            </button>
          ))}
        </div>
      )}

      {showFilters && (
        <div className="mb-3 flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="field !pl-9 !pr-9" placeholder={t('Search clothes…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search clothes')} />
            {q && (
              <button className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-muted" aria-label={t('Clear search')} onClick={() => setQ('')}>
                <X size={15} />
              </button>
            )}
          </div>
          <button className={`btn-icon ${open ? '!border-violet/60 !text-violet' : ''}`} aria-expanded={open} aria-label={t('Filters')} onClick={() => setOpen((v) => !v)}>
            <SlidersHorizontal size={18} />
          </button>
          <button className={`btn-icon ${favOnly ? '!border-pink-400/50 !text-pink-400' : ''}`} aria-pressed={favOnly} aria-label={t('Favourites only')} onClick={() => setFavOnly((v) => !v)}>
            <Heart size={18} fill={favOnly ? 'currentColor' : 'none'} />
          </button>
        </div>
      )}

      {showFilters && open && (
        <div className="card mb-3 space-y-3 p-3">
          <div>
            <label className="label" htmlFor="sort">{t('Sort by')}</label>
            <select id="sort" className="field" value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map(([k, l]) => (
                <option key={k} value={k}>{t(l)}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="label">{t('Type')}</span>
            <div className="flex flex-wrap gap-1.5">
              <button className="chip" data-on={family === 'all'} onClick={() => setFamily('all')}>{t('All')}</button>
              {families.map((f) => (
                <button key={f} className="chip" data-on={family === f} onClick={() => setFamily(f)}>{t(f)}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">{t('Colour')}</span>
            <div className="flex flex-wrap gap-2">
              <button className="chip" data-on={color === 'all'} onClick={() => setColor('all')}>{t('Any')}</button>
              {COLOR_FILTERS.map(([n, hex]) => (
                <button key={n} aria-label={t(n)} aria-pressed={color === n} title={t(n)} onClick={() => setColor(color === n ? 'all' : n)} className={`h-9 w-9 rounded-full border-2 ${color === n ? 'border-violet' : 'border-white/15'}`} style={{ background: hex }} />
              ))}
            </div>
          </div>
        </div>
      )}

      {showFilters && category === 'footwear' && (
        <div className="card mb-3 space-y-2.5 p-3" aria-label={t('Footwear filters')}>
          {[
            ['Type', SHOE_KINDS, 'kind'],
            ['Season', SEASONS, 'season'],
            ['Material', SHOE_MATERIALS, 'material'],
          ].map(([label, opts, key]) => (
            <div key={key}>
              <span className="label !mb-1.5">{t(label)}</span>
              <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                <button className="chip !min-h-[32px]" data-on={!shoeF[key]} onClick={() => setShoeF({ ...shoeF, [key]: '' })}>{t('Any')}</button>
                {opts.map(([k, l]) => (
                  <button key={k} className="chip !min-h-[32px]" data-on={shoeF[key] === k} aria-pressed={shoeF[key] === k} onClick={() => setShoeF({ ...shoeF, [key]: shoeF[key] === k ? '' : k })}>{t(l)}</button>
                ))}
              </div>
            </div>
          ))}
          <div>
            <span className="label !mb-1.5">{t('Characteristics')}</span>
            <div className="flex flex-wrap gap-1.5">
              {FEATURES.map(([k, l]) => {
                const on = shoeF.features.includes(k);
                return (
                  <button key={k} className="chip !min-h-[32px]" data-on={on} aria-pressed={on} onClick={() => setShoeF({ ...shoeF, features: on ? shoeF.features.filter((x) => x !== k) : [...shoeF.features, k] })}>{t(l)}</button>
                );
              })}
            </div>
          </div>
          {shoeFilterOn && (
            <button className="text-xs text-violet underline" onClick={() => setShoeF({ kind: '', season: '', features: [], material: '' })}>{t('Clear filters')}</button>
          )}
        </div>
      )}

      <p className="mb-2 text-[11px] text-muted" aria-live="polite">{t('{n} items', { n: list.length })}</p>

      {list.length === 0 ? (
        <div className="card p-6 text-center text-sm text-muted">
          <p className="font-semibold text-ink">{t('Nothing matches')}</p>
          <p className="mt-1">{t('Try another search or clear the filters.')}</p>
          <button className="btn-ghost mt-3" onClick={() => (setQ(''), setFamily('all'), setColor('all'), setFavOnly(false), setShoeF({ kind: '', season: '', features: [], material: '' }))}>{t('Clear filters')}</button>
        </div>
      ) : row ? (
        <div className="no-scrollbar -mx-4 flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto px-4 pb-1" style={{ touchAction: 'pan-x' }}>
          {list.slice(0, 60).map((p) => (
            <div key={p.id} className="w-[132px] shrink-0 snap-start">
              <ClothingCard compact product={p} fav={favourites.includes(p.id)} inWardrobe={inWardrobe(p.id)} worn={wornIds.has(p.id)} onWear={wear} onFav={toggleFavourite} onAdd={add} onDetails={setDetails} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {list.slice(0, limit).map((p) => (
              <ClothingCard key={p.id} compact={columns > 3 ? false : columns >= 2 && layout === 'grid' && columns <= 2} product={p} fav={favourites.includes(p.id)} inWardrobe={inWardrobe(p.id)} worn={wornIds.has(p.id)} onWear={wear} onFav={toggleFavourite} onAdd={add} onDetails={setDetails} />
            ))}
          </div>
          {list.length > limit && (
            <button className="btn-ghost mx-auto mt-4" onClick={() => setLimit((l) => l + 24)}>
              {t('Show more')} ({list.length - limit})
            </button>
          )}
        </>
      )}
      {details && (
        <ItemDetails
          entry={details}
          initialTab="shop"
          onClose={() => setDetails(null)}
          onUse={(it) => {
            wearProduct(details, { ...it });
            onWear && onWear(details);
            setDetails(null);
          }}
        />
      )}
    </div>
  );
}
