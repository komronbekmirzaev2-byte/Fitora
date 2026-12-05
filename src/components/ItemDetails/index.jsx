import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, ExternalLink, Camera, Shirt, Plus, Save, Info, ShoppingBag } from 'lucide-react';
import { ProductImage, UploadImage } from '../ClothingCard/index.jsx';
import ColorPicker from '../ColorPicker/index.jsx';
import MaterialPicker from '../MaterialPicker/index.jsx';
import { useStore, slotForType } from '../../hooks/useStore.js';
import { t, getLang, useLang } from '../../i18n/index.js';
import { SLOT_OF, SLOT_LABEL } from '../../data/catalog.js';
import { searchQuery, colourClassOf, shopUrl } from '../../data/searchTerms.js';
import { attrsOf, SEASONS, FEATURES, SHOE_ONLY_FEATURES, SHOE_MATERIALS, SHOE_KINDS, sanitizeFeatures, isShoeType, featureLabel, seasonLabel, kindLabel, MATERIAL_LABELS } from '../../data/attributes.js';
import { FABRIC_KEYS, SHOE_MATERIAL_KEYS, FABRICS } from '../../engine/FabricMaterials/index.js';
import { TOP_SPECS } from '../../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../../engine/ClothingGenerator/accessories.js';
import { SIZES } from '../../engine/ClothingGenerator/kit.js';
import { garmentThumbnail } from '../../services/ThumbnailRenderer/index.js';
import { blobURL } from '../../services/Storage/index.js';

const SPECS = { ...TOP_SPECS, ...BOTTOM_SPECS, ...SHOE_SPECS, ...ACCESSORY_SPECS };
export const specOf = (type) => SPECS[type];

const MAIN_SHOPS = [
  { id: 'uzum', name: 'Uzum Market', hint: 'Marketplace in Uzbekistan' },
  { id: 'google', name: 'Google Shopping', hint: 'Offers from many online shops' },
  { id: 'google-search', name: 'Google Search', hint: 'Shops, reviews and pictures' },
];
const LENGTHS = [['cropped', 'Cropped'], ['regular', 'Regular'], ['long', 'Long']];
const FITS = [['slim', 'Slim'], ['regular', 'Regular'], ['relaxed', 'Relaxed'], ['oversize', 'Oversize']];
const SLEEVES = [['short', 'Short sleeves'], ['long', 'Long sleeves']];

/** Which customisations make sense for an item type. */
export function customOptions(type) {
  const top = TOP_SPECS[type];
  const bottom = BOTTOM_SPECS[type];
  const shoe = SHOE_SPECS[type];
  const opening = top && ((top.features || []).some((f) => f === 'zipper' || f === 'buttons') || top.neck === 'lapel');
  return {
    length: !!(top || bottom),
    fit: !!(top || bottom),
    sleeve: !!(top && top.sleeve && top.slot === 'inner'),
    print: !!(top && !opening && !(top.features || []).includes('kangaroo')),
    size: !!(top || bottom),
    material: !ACCESSORY_SPECS[type] || ['headwear', 'bag'].includes(ACCESSORY_SPECS[type].slot),
    shoe: !!shoe,
    features: !!shoe || ['outer'].includes(top && top.slot),
  };
}

/** Customisation controls for one item (colour, material, length, fit, sleeves, print, season, characteristics). */
export function CustomizePanel({ item, onChange }) {
  useLang();
  const o = customOptions(item.type);
  const a = attrsOf(item);
  const set = (patch) => onChange({ ...item, ...patch });
  const setAttrs = (patch) => onChange({ ...item, attrs: { seasons: a.seasons, features: a.features, material: a.material, ...(a.kind ? { kind: a.kind } : {}), ...(item.attrs || {}), ...patch } });
  const toggleSeason = (k) => setAttrs({ seasons: a.seasons.includes(k) ? a.seasons.filter((x) => x !== k) : [...a.seasons, k] });
  const toggleFeature = (k) => setAttrs({ features: sanitizeFeatures(a.features.includes(k) ? a.features.filter((x) => x !== k) : [...a.features, k]) });
  const featureList = FEATURES.filter(([k]) => o.shoe || !SHOE_ONLY_FEATURES.includes(k));
  const fabricOptions = o.shoe ? SHOE_MATERIAL_KEYS : FABRIC_KEYS;
  return (
    <div className="space-y-5">
      <ColorPicker value={item.color} onChange={(c) => set({ color: c })} />
      {o.material && (
        <MaterialPicker
          label={o.shoe ? t('Upper material') : t('Material')}
          value={o.shoe ? item.partMaterials?.upper || item.fabric : item.fabric}
          options={fabricOptions}
          color={item.color}
          onChange={(f) => (o.shoe ? set({ fabric: f, partMaterials: { ...(item.partMaterials || {}), upper: f, toe: f, heel: f }, attrs: { ...(item.attrs || {}), material: undefined } }) : set({ fabric: f }))}
        />
      )}
      {o.length && (
        <Choice label={t('Length')} value={item.length || 'regular'} options={LENGTHS} onPick={(v) => set({ length: v === 'regular' ? undefined : v })} />
      )}
      {o.fit && <Choice label={t('Fit')} value={item.fit || 'regular'} options={FITS} onPick={(v) => set({ fit: v === 'regular' ? undefined : v })} />}
      {o.sleeve && <Choice label={t('Sleeves')} value={item.sleeve || (TOP_SPECS[item.type].sleeve.end > 0.6 ? 'long' : 'short')} options={SLEEVES} onPick={(v) => set({ sleeve: v })} />}
      {o.size && (
        <Choice label={t('Size (fit)')} value={item.size || 'M'} options={SIZES.map((s) => [s, s])} onPick={(v) => set({ size: v })} raw />
      )}
      {o.print && (
        <div>
          <label className="label" htmlFor="ptext">{t('Print / text on the chest')}</label>
          <input id="ptext" className="field" maxLength={40} placeholder={t('Your text, e.g. a name or a date')} value={item.printText || ''} onChange={(e) => set({ printText: e.target.value })} />
          {item.printText ? (
            <div className="mt-2">
              <ColorPicker compact label={t('Print colour')} value={item.printColor || (colourClassOf(item.color) === 'White' ? '#14141a' : '#f5f5f7')} onChange={(c) => set({ printColor: c })} />
            </div>
          ) : null}
        </div>
      )}
      {o.shoe && (
        <Choice label={t('Shoe type')} value={a.kind} options={SHOE_KINDS} onPick={(v) => setAttrs({ kind: v })} />
      )}
      <div>
        <span className="label">{t('Season')}</span>
        <div className="flex flex-wrap gap-2">
          {SEASONS.map(([k, l]) => (
            <button key={k} className="chip" data-on={a.seasons.includes(k)} aria-pressed={a.seasons.includes(k)} onClick={() => toggleSeason(k)}>{t(l)}</button>
          ))}
        </div>
      </div>
      {o.features && (
        <div>
          <span className="label">{t('Characteristics')}</span>
          <div className="flex flex-wrap gap-2">
            {featureList.map(([k, l]) => (
              <button key={k} className="chip" data-on={a.features.includes(k)} aria-pressed={a.features.includes(k)} onClick={() => toggleFeature(k)}>{t(l)}</button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-muted">{t('Waterproof: water does not get in (membrane, sealed seams). Water-resistant: repels light rain for a while. Only one of them can be chosen.')}</p>
        </div>
      )}
      {o.shoe && (
        <Choice label={t('Material for search')} value={a.material} options={SHOE_MATERIALS} onPick={(v) => setAttrs({ material: v })} />
      )}
    </div>
  );
}

function Choice({ label, value, options, onPick, raw = false }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map(([k, l]) => (
          <button key={k} role="radio" aria-checked={value === k} className="chip min-w-[44px] justify-center" data-on={value === k} onClick={() => onPick(k)}>
            {raw ? l : t(l)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "Find in a shop": an exact query (editable) that opens the shop's own search results page, plus photo search. */
export function ShopSearchPanel({ item, imageSource }) {
  useLang();
  const gender = useStore((s) => s.avatar.gender);
  const toast = useStore((s) => s.toast);
  const [qlang, setQlang] = useState(getLang());
  const [detail, setDetail] = useState('full');
  const auto = useMemo(() => searchQuery(item, qlang, { gender, detail }), [item, qlang, gender, detail]);
  const [q, setQ] = useState(auto);
  useEffect(() => setQ(auto), [auto]);
  const photoSearch = async () => {
    // Google Lens has no public upload API for a web page: open Lens and download the picture to drop into it
    const w = window.open('https://lens.google.com/', '_blank', 'noopener');
    try {
      const url = await imageSource();
      if (!url) throw new Error('no image');
      const a = document.createElement('a');
      a.href = url;
      a.download = `fitora-${item.type || 'item'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(t('The picture was downloaded. In Google Lens choose “Upload a file” and select it.'), 'info');
    } catch {
      toast(t('Could not prepare the picture for photo search.'), 'error');
    }
    if (!w) toast(t('Your browser blocked the new tab. Allow pop-ups for this site.'), 'info');
  };
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="sq">{t('Search query')}</label>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-muted" />
          <textarea id="sq" rows={2} className="field resize-none !py-2.5 !pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {[['ru', 'RU'], ['uz', 'UZ'], ['en', 'EN']].map(([id, l]) => (
            <button key={id} className="chip !min-h-[32px]" data-on={qlang === id} onClick={() => setQlang(id)}>{l}</button>
          ))}
          <span className="mx-1 h-4 w-px bg-white/10" />
          <button className="chip !min-h-[32px]" data-on={detail === 'full'} onClick={() => setDetail('full')}>{t('Detailed')}</button>
          <button className="chip !min-h-[32px]" data-on={detail === 'short'} onClick={() => setDetail('short')}>{t('Short')}</button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {MAIN_SHOPS.map((s) => (
          <a key={s.id} className="btn-ghost !justify-start !px-3 text-left" href={shopUrl(s.id, q.trim(), qlang)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} className="shrink-0 text-violet" />
            <span className="min-w-0">
              <span className="block truncate font-bold">{s.name}</span>
              <span className="block truncate text-[10px] font-normal text-muted">{t(s.hint)}</span>
            </span>
          </a>
        ))}
      </div>
      <button className="btn-ghost w-full" onClick={photoSearch}>
        <Camera size={16} /> {t('Search by photo (Google Lens)')}
      </button>
      <p className="flex gap-2 text-[11px] leading-snug text-muted">
        <Info size={14} className="mt-0.5 shrink-0 text-violet" />
        {t('The shop’s own search results open in a new tab. FITORA does not show prices or stock – they are only on the shop’s page and may differ from the 3D model.')}
      </p>
    </div>
  );
}

/** Normalises a wardrobe record / catalogue product / outfit item into a wearable item. */
export function itemOfEntry(entry) {
  if (entry.item) return entry.item;
  return {
    type: entry.type,
    color: entry.color,
    fabric: entry.fabric || 'cotton',
    size: entry.size || 'M',
    name: entry.name,
    ...(entry.productId ? { productId: entry.productId } : {}),
    ...(entry.attrs ? { attrs: entry.attrs } : {}),
    ...(entry.partColors ? { partColors: entry.partColors } : {}),
  };
}

/**
 * Details of one item: picture, characteristics, a prominent "Find in a shop" action and customisation.
 * entry: wardrobe record ({id, kind, name, category, ...}) or catalogue product ({id: 'p…', type, …, slot}).
 */
export default function ItemDetails({ entry, onClose, onUse, onLive, initialTab = 'info' }) {
  useLang();
  const wardrobe = useStore((s) => s.wardrobe);
  const update = useStore((s) => s.updateWardrobeItem);
  const addCustom = useStore((s) => s.addCustomToWardrobe);
  const toast = useStore((s) => s.toast);
  const isWardrobe = !!(entry && wardrobe.some((w) => w.id === entry.id));
  const [item, setItem] = useState(() => itemOfEntry(entry));
  const [tab, setTab] = useState(initialTab);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const slot = entry.slot || slotForType(item.type) || 'mid';
  const category = SLOT_OF[slot] || entry.category || 'tops';
  const spec = specOf(item.type);
  const a = attrsOf(item);
  const isUpload = entry.kind === 'upload';
  const name = entry.name || (spec && spec.label) || '';
  const change = (it) => {
    setItem(it);
    // live mode (item worn in the builder): every change is applied to the avatar right away
    if (onLive) onLive(it);
    else setDirty(true);
  };
  const imageSource = async () => {
    if (isUpload) return (await blobURL(`upload:${entry.id}`)) || (await blobURL(`uploadThumb:${entry.id}`));
    return garmentThumbnail(item, slot, category, 640);
  };
  const save = () => {
    const clean = { ...item, name };
    if (isWardrobe && !isUpload) {
      update(entry.id, { kind: 'custom', type: clean.type, color: clean.color, fabric: clean.fabric, item: clean });
      toast(t('Changes saved'), 'success');
    } else if (isWardrobe && isUpload) {
      update(entry.id, { color: clean.color, attrs: clean.attrs });
      toast(t('Changes saved'), 'success');
    } else {
      addCustom(name, category, clean);
      toast(t('Saved to your wardrobe as your own piece'), 'success');
    }
    setDirty(false);
  };
  const facts = [
    [t('Colour'), <span key="c" className="inline-flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: item.color }} />{t(colourClassOf(item.color))}</span>],
    a.material && [t('Material'), t(MATERIAL_LABELS[a.material] || (FABRICS[item.fabric] && FABRICS[item.fabric].label) || a.material)],
    a.kind && [t('Type'), t(kindLabel(a.kind))],
    a.seasons.length > 0 && [t('Season'), a.seasons.map((k) => t(seasonLabel(k))).join(', ')],
    item.size && !isShoeType(item.type) && customOptions(item.type).size && [t('Size'), item.size],
    item.length && [t('Length'), t(LENGTHS.find(([k]) => k === item.length)?.[1] || item.length)],
    item.fit && [t('Fit'), t(FITS.find(([k]) => k === item.fit)?.[1] || item.fit)],
    item.printText && [t('Print'), `«${item.printText}»`],
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t(name)} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-panel sm:max-h-[92dvh] sm:rounded-3xl" style={{ paddingBottom: 'var(--sab)' }}>
        <header className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-extrabold">{t(name)}</h2>
            <p className="truncate text-xs text-muted">{t(SLOT_LABEL[slot] || '')}{spec ? ` · ${t(spec.label)}` : ''}</p>
          </div>
          <button className="btn-icon !h-10 !w-10" aria-label={t('Close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="flex-1 overflow-y-auto">
          <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,240px)_1fr]">
            <div>
              {isUpload ? (
                <UploadImage id={entry.id} alt={t(name)} className="aspect-square w-full rounded-2xl" />
              ) : (
                <ProductImage item={item} slot={slot} category={category} size={320} className="aspect-square w-full rounded-2xl" alt={t(name)} />
              )}
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
                {facts.map(([k, v], i) => (
                  <React.Fragment key={i}>
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </React.Fragment>
                ))}
              </dl>
              {a.features.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {a.features.map((f) => (
                    <span key={f} className="rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-[11px] font-medium text-cyan">{t(featureLabel(f))}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <button className={`w-full ${tab === 'shop' ? 'btn-ghost' : 'btn-primary'} !min-h-[52px] text-base`} onClick={() => setTab(tab === 'shop' ? 'info' : 'shop')} aria-expanded={tab === 'shop'}>
                <ShoppingBag size={18} /> {t('Find in a shop')}
              </button>
              {tab === 'shop' && (
                <div className="mt-3">
                  <ShopSearchPanel item={item} imageSource={imageSource} />
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <button className={`chip flex-1 justify-center ${tab === 'edit' ? '' : ''}`} data-on={tab === 'edit'} onClick={() => setTab(tab === 'edit' ? 'info' : 'edit')}>{t('Customise')}</button>
                {onUse && (
                  <button className="chip flex-1 justify-center" onClick={() => onUse(item)}><Shirt size={14} /> {t('Try on')}</button>
                )}
              </div>
              {tab === 'edit' && (
                <div className="mt-4">
                  <CustomizePanel item={item} onChange={change} />
                </div>
              )}
            </div>
          </div>
        </div>
        {(dirty || (!isWardrobe && tab === 'edit')) && (
          <footer className="flex gap-2 border-t border-white/5 p-3">
            <button className="btn-primary flex-1" onClick={save}>
              {isWardrobe ? <Save size={16} /> : <Plus size={16} />} {isWardrobe ? t('Save changes') : t('Save to wardrobe')}
            </button>
            {onUse && (
              <button className="btn-ghost" onClick={() => onUse(item)}><Shirt size={16} /> {t('Try on')}</button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
