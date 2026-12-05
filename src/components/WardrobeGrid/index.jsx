import React, { useState } from 'react';
import { Heart, Trash2, Shirt, Pencil, Check, ShoppingBag } from 'lucide-react';
import { ProductImage, UploadImage } from '../ClothingCard/index.jsx';
import { useStore, slotForType } from '../../hooks/useStore.js';
import ItemDetails from '../ItemDetails/index.jsx';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES } from '../../data/catalog.js';
import { t } from '../../i18n/index.js';

function Item({ w, onUse, onDetails }) {
  const update = useStore((s) => s.updateWardrobeItem);
  const remove = useStore((s) => s.removeWardrobeItem);
  const toast = useStore((s) => s.toast);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(w.name);
  const [confirm, setConfirm] = useState(false);
  const slotInfo = (() => {
    const it = w.kind === 'custom' ? w.item : { type: w.type, color: w.color, fabric: w.fabric };
    return it;
  })();
  const commit = () => {
    const n = name.trim().slice(0, 60);
    if (n) update(w.id, { name: n });
    else setName(w.name);
    setEditing(false);
  };
  return (
    <article className="card flex flex-col overflow-hidden">
      <div className="relative">
        <button type="button" className="block w-full text-left" aria-label={`${t('Details')}: ${t(w.name)}`} onClick={() => onDetails(w, 'info')}>
        {w.kind === 'upload' ? (
          <UploadImage id={w.id} alt={t(w.name)} className="aspect-square w-full" />
        ) : (
          <ProductImage item={slotInfo} slot={slotForType(slotInfo.type) || (w.category === 'footwear' ? 'shoes' : w.category === 'bottoms' ? 'bottom' : w.category === 'tops' ? 'mid' : 'headwear')} category={w.category} className="aspect-square w-full" alt={t(w.name)} size={256} />
        )}
        </button>
        <button className={`absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur ${w.favorite ? 'text-pink-400' : 'text-ink/80'}`} aria-pressed={!!w.favorite} aria-label={t('Favourite')} onClick={() => update(w.id, { favorite: !w.favorite })}>
          <Heart size={17} fill={w.favorite ? 'currentColor' : 'none'} />
        </button>
        {w.kind === 'upload' && <span className="absolute left-2 top-2 rounded-full bg-cyan px-2 py-0.5 text-[10px] font-bold text-bg">{t('UPLOADED')}</span>}
        {w.kind === 'custom' && <span className="absolute left-2 top-2 rounded-full bg-violet px-2 py-0.5 text-[10px] font-bold text-bg">{t('CUSTOM')}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {editing ? (
          <div className="flex gap-1.5">
            <input className="field !min-h-[40px]" autoFocus value={name} maxLength={60} aria-label={t('Item name')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit()} />
            <button className="btn-icon !h-10 !w-10" aria-label={t('Save name')} onClick={commit}><Check size={16} /></button>
          </div>
        ) : (
          <div className="flex items-start gap-1">
            <h3 className="line-clamp-2 flex-1 text-[13px] font-semibold leading-snug">{t(w.name)}</h3>
            <button className="grid h-8 w-8 shrink-0 place-items-center text-muted hover:text-ink" aria-label={t('Rename')} onClick={() => setEditing(true)}><Pencil size={14} /></button>
          </div>
        )}
        <select className="field !min-h-[38px] !py-1 text-xs" value={w.category} aria-label={t('Category')} onChange={(e) => update(w.id, { category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
        </select>
        <button className="btn !min-h-[40px] w-full !px-3 !py-2 text-xs border border-violet/40 bg-violet/15 text-ink hover:bg-violet/25" onClick={() => onDetails(w, 'shop')}>
          <ShoppingBag size={14} /> {t('Find in a shop')}
        </button>
        <div className="mt-auto flex gap-2 pt-1">
          <button className="btn-primary !min-h-[40px] flex-1 !px-3 !py-2 text-xs" onClick={() => onUse(w)}>
            <Shirt size={14} /> {t('Use in builder')}
          </button>
          {confirm ? (
            <button className="btn !min-h-[40px] !px-3 border border-red-400/40 bg-red-500/20 text-xs text-red-100" onClick={() => (remove(w.id), toast('Removed from wardrobe'))}>{t('Delete?')}</button>
          ) : (
            <button className="btn-icon !h-10 !w-10" aria-label={t('Delete')} onClick={() => (setConfirm(true), setTimeout(() => setConfirm(false), 3000))}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function WardrobeGrid({ items, onUse }) {
  const [details, setDetails] = useState(null);
  const setSlot = useStore((s) => s.setSlot);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        {items.map((w) => (
          <Item key={w.id} w={w} onUse={onUse} onDetails={(entry, tab) => setDetails({ entry, tab })} />
        ))}
      </div>
      {details && (
        <ItemDetails
          entry={details.entry}
          initialTab={details.tab}
          onClose={() => setDetails(null)}
          onUse={(it) => {
            const slot = slotForType(it.type);
            if (!slot) return;
            if (details.entry.kind === 'upload') onUse(details.entry);
            else {
              setSlot(slot, { ...it, name: details.entry.name, wardrobeId: details.entry.id });
              toast(`${t(details.entry.name)} — ${t('is on your avatar')}`, 'success');
              navigate('/create');
            }
            setDetails(null);
          }}
        />
      )}
    </>
  );
}
