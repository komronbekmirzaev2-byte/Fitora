import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Pencil, Copy, Trash2, Download, FolderOpen, Check, Heart, FolderPlus, ShoppingBag, Plus, X } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { idb } from '../../services/Storage/index.js';
import { outfitImage } from '../../services/ThumbnailRenderer/index.js';
import { downloadDataURL } from '../../services/ImageProcessing/index.js';
import { t, getLang, dateNumeric } from '../../i18n/index.js';

function Preview({ id, rev }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    idb.get(`preview:${id}`).then((u) => alive && setSrc(typeof u === 'string' ? u : null));
    return () => {
      alive = false;
    };
  }, [id, rev]);
  return (
    <div className="aspect-[4/5] w-full bg-[#1b1d23]">
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <div className="skeleton h-full w-full opacity-60" />}
    </div>
  );
}

function OutfitCard({ o }) {
  const st = useStore();
  const navigate = useNavigate();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(o.name);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coll, setColl] = useState(false);
  const open = () => {
    st.openOutfit(o.id);
    navigate('/create');
  };
  const exportPng = async () => {
    setBusy(true);
    try {
      const url = await outfitImage({ avatar: o.avatar, outfit: o.outfit, uploads: st.textures, width: 1080, height: 1350 });
      downloadDataURL(url, `${o.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'outfit'}.png`);
    } catch (e) {
      st.toast(t('Export failed: ') + e.message, 'error');
    }
    setBusy(false);
  };
  const count = Object.values(o.outfit).filter(Boolean).length;
  return (
    <article className="card overflow-hidden">
      <div className="relative">
        <button className="block w-full" onClick={open} aria-label={`${t('Open')} ${t(o.name)}`}>
          <Preview id={o.id} rev={o.updatedAt} />
        </button>
        <button className={`absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur ${o.favorite ? 'text-pink-400' : 'text-ink/80'}`} aria-pressed={!!o.favorite} aria-label={t('Favourite')} onClick={() => st.toggleOutfitFavourite(o.id)}>
          <Heart size={17} fill={o.favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="space-y-3 p-3">
        {edit ? (
          <div className="flex gap-1.5">
            <input className="field !min-h-[40px]" autoFocus maxLength={60} value={name} aria-label={t('Outfit name')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (st.renameOutfit(o.id, name), setEdit(false))} />
            <button className="btn-icon !h-10 !w-10" aria-label={t('Save name')} onClick={() => (st.renameOutfit(o.id, name), setEdit(false))}><Check size={16} /></button>
          </div>
        ) : (
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-display text-[15px] font-bold">{t(o.name)}</h3>
              <p className="text-[11px] text-muted">{t('{n} pieces', { n: count })} · {dateNumeric(new Date(o.updatedAt))}</p>
            </div>
            <button className="grid h-8 w-8 place-items-center text-muted hover:text-ink" aria-label={t('Rename')} onClick={() => setEdit(true)}><Pencil size={14} /></button>
          </div>
        )}
        <div className="grid grid-cols-4 gap-2">
          <button className="btn-primary !min-h-[40px] !px-2 text-xs" title={t('Open / edit')} aria-label={t('Open and edit')} onClick={open}><FolderOpen size={16} /></button>
          <button className="btn-ghost !min-h-[40px] !px-2" title={t('Duplicate')} aria-label={t('Duplicate')} onClick={async () => (await st.duplicateOutfit(o.id), st.toast('Outfit duplicated', 'success'))}><Copy size={16} /></button>
          <button className="btn-ghost !min-h-[40px] !px-2" title={t('Export PNG')} aria-label={t('Export PNG')} disabled={busy} onClick={exportPng}>{busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet border-t-transparent" /> : <Download size={16} />}</button>
          {confirm ? (
            <button className="btn !min-h-[40px] !px-2 border border-red-400/40 bg-red-500/20 text-xs text-red-100" onClick={() => st.deleteOutfit(o.id)}>{t('Sure?')}</button>
          ) : (
            <button className="btn-ghost !min-h-[40px] !px-2" title={t('Delete')} aria-label={t('Delete')} onClick={() => (setConfirm(true), setTimeout(() => setConfirm(false), 3000))}><Trash2 size={16} /></button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link to={`/find?outfit=${o.id}`} className="btn-ghost !min-h-[40px] !px-2 text-xs"><ShoppingBag size={14} /> {t('Find clothes')}</Link>
          <button className="btn-ghost !min-h-[40px] !px-2 text-xs" aria-expanded={coll} onClick={() => setColl((v) => !v)}><FolderPlus size={14} /> {t('Collections')}</button>
        </div>
        {coll && (
          <div className="rounded-xl bg-black/20 p-2.5 text-xs">
            {st.collections.length === 0 && <p className="mb-1.5 text-muted">{t('No collections yet')}</p>}
            {st.collections.map((c) => {
              const on = (o.collections || []).includes(c.id);
              return (
                <label key={c.id} className="flex items-center gap-2 py-1">
                  <input type="checkbox" checked={on} onChange={() => st.setOutfitCollections(o.id, on ? o.collections.filter((x) => x !== c.id) : [...(o.collections || []), c.id])} />
                  <span className="truncate">{t(c.name)}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}

export default function SavedOutfits({ embedded = false }) {
  const saved = useStore((s) => s.saved);
  const collections = useStore((s) => s.collections);
  const addCollection = useStore((s) => s.addCollection);
  const renameCollection = useStore((s) => s.renameCollection);
  const deleteCollection = useStore((s) => s.deleteCollection);
  const [filter, setFilter] = useState('all'); // all | fav | collection id
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [rn, setRn] = useState('');
  const activeColl = collections.find((c) => c.id === filter);
  const list = saved.filter((o) => (filter === 'all' ? true : filter === 'fav' ? o.favorite : (o.collections || []).includes(filter)));
  const create = () => {
    const id = addCollection(newName);
    if (id) setFilter(id);
    setNewName('');
    setAdding(false);
  };
  useEffect(() => {
    if (filter !== 'all' && filter !== 'fav' && !activeColl) setFilter('all');
  }, [filter, activeColl]);
  return (
    <div className={embedded ? '' : 'mx-auto w-full max-w-[1500px] flex-1 px-4 pb-10 pt-6 lg:px-8'}>
      {!embedded && <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('Saved Outfits')}</h1>}
      <p className="mb-4 mt-1 text-sm text-muted">{t('Open one to restore the avatar, every garment, colour, material and size.')}</p>
      <div className="no-scrollbar -mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4" role="tablist" aria-label={t('Collections')}>
        <button role="tab" aria-selected={filter === 'all'} className="chip" data-on={filter === 'all'} onClick={() => setFilter('all')}>{t('All')} <span className="opacity-60">{saved.length}</span></button>
        <button role="tab" aria-selected={filter === 'fav'} className="chip" data-on={filter === 'fav'} onClick={() => setFilter('fav')}><Heart size={13} /> {t('Favourites')} <span className="opacity-60">{saved.filter((o) => o.favorite).length}</span></button>
        {collections.map((c) => (
          <button key={c.id} role="tab" aria-selected={filter === c.id} className="chip" data-on={filter === c.id} onClick={() => setFilter(c.id)}>{t(c.name)} <span className="opacity-60">{saved.filter((o) => (o.collections || []).includes(c.id)).length}</span></button>
        ))}
        {adding ? (
          <span className="flex shrink-0 items-center gap-1.5">
            <input className="field !min-h-[38px] !w-40" autoFocus maxLength={40} value={newName} placeholder={t('Collection name')} aria-label={t('Collection name')} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' ? create() : e.key === 'Escape' && setAdding(false))} />
            <button className="btn-icon !h-[38px] !w-[38px]" aria-label={t('Create collection')} onClick={create}><Check size={15} /></button>
            <button className="btn-icon !h-[38px] !w-[38px]" aria-label={t('Cancel')} onClick={() => setAdding(false)}><X size={15} /></button>
          </span>
        ) : (
          <button className="chip shrink-0" onClick={() => setAdding(true)}><Plus size={14} /> {t('New collection')}</button>
        )}
      </div>
      <p className="-mt-2 mb-3 text-[11px] text-muted">{t('Ideas: School, Summer, Winter, Everyday style')}</p>
      {activeColl && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {renaming ? (
            <>
              <input className="field !min-h-[38px] !w-48" autoFocus maxLength={40} value={rn} aria-label={t('Collection name')} onChange={(e) => setRn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (renameCollection(activeColl.id, rn), setRenaming(false))} />
              <button className="btn-ghost !min-h-[38px]" onClick={() => (renameCollection(activeColl.id, rn), setRenaming(false))}>{t('Save name')}</button>
            </>
          ) : (
            <>
              <button className="btn-ghost !min-h-[38px] text-xs" onClick={() => (setRn(t(activeColl.name)), setRenaming(true))}><Pencil size={13} /> {t('Rename collection')}</button>
              {confirmDel ? (
                <button className="btn !min-h-[38px] border border-red-400/40 bg-red-500/20 text-xs text-red-100" onClick={() => (deleteCollection(activeColl.id), setConfirmDel(false))}>{t('Delete collection? Outfits stay saved.')}</button>
              ) : (
                <button className="btn-ghost !min-h-[38px] text-xs" onClick={() => (setConfirmDel(true), setTimeout(() => setConfirmDel(false), 3500))}><Trash2 size={13} /> {t('Delete collection')}</button>
              )}
            </>
          )}
        </div>
      )}
      {list.length ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {list.map((o) => (
            <OutfitCard key={o.id} o={o} />
          ))}
        </div>
      ) : (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <h2 className="font-display text-xl font-bold">{saved.length ? t('Nothing in this tab yet') : t('No saved outfits yet')}</h2>
          <p className="mt-1 text-sm text-muted">{saved.length ? t('Add outfits to this collection with the Collections button on a card.') : t('Build a look and press Save in the builder.')}</p>
          <Link to="/create" className="btn-primary mt-4">{t('Create outfit')}</Link>
        </div>
      )}
    </div>
  );
}
