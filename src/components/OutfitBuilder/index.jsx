import React, { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Save, RotateCcw, Download, Footprints, Shirt, Layers, User, SlidersHorizontal, Watch, Columns2, Sparkles } from 'lucide-react';
import AvatarViewer from '../AvatarViewer/index.jsx';
import ClothingCatalog from '../ClothingCatalog/index.jsx';
import ClothingEditor from '../ClothingEditor/index.jsx';
import AvatarControls from '../AvatarControls/index.jsx';
import MobileBottomSheet from '../MobileBottomSheet/index.jsx';
import SneakerCustomizer from '../SneakerCustomizer/index.jsx';
import { useStore } from '../../hooks/useStore.js';
import { useIsMobile } from '../../hooks/useMedia.js';
import { outfitImage } from '../../services/ThumbnailRenderer/index.js';
import { downloadDataURL } from '../../services/ImageProcessing/index.js';
import { idb } from '../../services/Storage/index.js';
import { t, useLang } from '../../i18n/index.js';
import StylistPanel from '../StylistPanel/index.jsx';
import StyleScore from '../StyleScore/index.jsx';
import BeforeAfter from '../BeforeAfter/index.jsx';

const SLOT_BY_CAT = { tops: 'mid', bottoms: 'bottom', footwear: 'shoes', accessories: 'headwear', hats: 'headwear', bags: 'bag', watches: 'wrist', glasses: 'eyewear' };

function useActions() {
  const st = useStore();
  const [busy, setBusy] = useState(null);
  const save = async (asNew = false) => {
    const name = st.outfitName.trim() || t('Untitled outfit');
    const id = asNew ? st.saveOutfitAsNew(name) : st.saveOutfit(name);
    st.toast(`“${name}” — ${t('saved')}`, 'success');
    try {
      const url = await outfitImage({ avatar: st.avatar, outfit: st.outfit, uploads: st.textures, width: 480, height: 600, quality: 'medium' });
      idb.set(`preview:${id}`, url);
    } catch (e) {
      console.warn('preview failed', e);
    }
  };
  const exportPNG = async () => {
    setBusy('png');
    try {
      const url = await outfitImage({ avatar: st.avatar, outfit: st.outfit, uploads: st.textures, width: 1080, height: 1350 });
      downloadDataURL(url, `${(st.outfitName || 'fitora-outfit').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'fitora-outfit'}.png`);
      st.toast('PNG exported', 'success');
    } catch (e) {
      st.toast('Export failed: ' + e.message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return { save, exportPNG, busy };
}

function TopBar({ compact, onStudio }) {
  const name = useStore((s) => s.outfitName);
  const setName = useStore((s) => s.setOutfitName);
  const reset = useStore((s) => s.resetOutfit);
  const toast = useStore((s) => s.toast);
  const currentId = useStore((s) => s.currentOutfitId);
  const { save, exportPNG, busy } = useActions();
  const [ba, setBa] = useState(false);
  return (
    <div className="flex items-center gap-2 border-b border-white/5 bg-panel/70 px-3 py-2">
      <input className="field !min-h-[40px] min-w-0 flex-1" value={name === 'My outfit' ? t('My outfit') : name} maxLength={60} aria-label={t('Outfit name')} placeholder={t('Outfit name')} onChange={(e) => setName(e.target.value)} />
      <button className="btn-primary !min-h-[40px] !px-4" onClick={() => save(false)}>
        <Save size={16} /> {!compact && (currentId ? t('Update') : t('Save to wardrobe'))}
      </button>
      {currentId && !compact && (
        <button className="btn-ghost !min-h-[40px] !px-3 text-xs" onClick={() => save(true)}>{t('Save as new')}</button>
      )}
      <button className="btn-icon !h-10 !w-10" aria-label={t('Reset outfit')} title={t('Reset outfit')} onClick={() => (reset(), toast('Outfit reset'))}>
        <RotateCcw size={16} />
      </button>
      <button className="btn-icon !h-10 !w-10" aria-label={t('Before / After')} title={t('Before / After')} onClick={() => setBa(true)}>
        <Columns2 size={16} />
      </button>
      <button className="btn-icon !h-10 !w-10" aria-label={t('Export PNG')} title={t('Export PNG')} disabled={busy === 'png'} onClick={exportPNG}>
        {busy === 'png' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet border-t-transparent" /> : <Download size={16} />}
      </button>
      {!compact && (
        <button className="btn-ghost !min-h-[40px] !px-3 text-xs" onClick={onStudio}>
          <Footprints size={15} /> {t('Shoe Studio')}
        </button>
      )}
      {ba && <BeforeAfter onClose={() => setBa(false)} />}
    </div>
  );
}

export default function OutfitBuilder() {
  const avatar = useStore((s) => s.avatar);
  const outfit = useStore((s) => s.outfit);
  const mobile = useIsMobile();
  const [params, setParams] = useSearchParams();
  const studio = params.get('mode') === 'sneakers';
  const setStudio = (v) => setParams(v ? { mode: 'sneakers' } : {}, { replace: true });
  const [cat, setCat] = useState('tops');
  const [slot, setSlot] = useState('mid');
  const [tab, setTab] = useState('item'); // desktop right panel: item | avatar
  const [mTab, setMTab] = useState('tops'); // mobile bottom bar
  const [snap, setSnap] = useState('peek');
  const [vh, setVh] = useState(typeof innerHeight === 'number' ? innerHeight : 800);
  useEffect(() => {
    const on = () => setVh(window.visualViewport ? window.visualViewport.height : innerHeight);
    on();
    window.addEventListener('resize', on);
    window.visualViewport && window.visualViewport.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport && window.visualViewport.removeEventListener('resize', on);
    };
  }, []);

  const onWear = useCallback((p) => setSlot(p.slot), []);

  if (studio) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-[1500px] flex-1 overflow-y-auto">
          <SneakerCustomizer onClose={() => setStudio(false)} />
        </div>
      </div>
    );
  }

  if (!mobile) {
    return (
      <div className="grid min-h-0 shrink-0 grid-rows-[minmax(0,1fr)] overflow-hidden grid-cols-[340px_minmax(0,1fr)_350px] xl:grid-cols-[380px_minmax(0,1fr)_380px]" style={{ height: 'calc(100dvh - 56px - var(--sat))' }}>
        <aside className="min-h-0 overflow-y-auto border-r border-white/5 bg-panel/40 p-4" aria-label={t('Catalogue')}>
          <h2 className="mb-3 font-display text-lg font-extrabold tracking-tight">{t('Catalogue')}</h2>
          <ClothingCatalog category={cat} onCategory={setCat} onWear={onWear} columns={2} />
        </aside>
        <section className="flex min-h-0 flex-col">
          <TopBar onStudio={() => setStudio(true)} />
          <AvatarViewer avatar={avatar} outfit={outfit} className="min-h-0 flex-1" />
        </section>
        <aside className="min-h-0 overflow-y-auto border-l border-white/5 bg-panel/40 p-4" aria-label={t('Settings')}>
          <div className="mb-4 grid grid-cols-3 gap-1.5">
            <button className="chip justify-center !px-2" data-on={tab === 'item'} onClick={() => setTab('item')}><SlidersHorizontal size={14} /> {t('Clothing')}</button>
            <button className="chip justify-center !px-2" data-on={tab === 'avatar'} onClick={() => setTab('avatar')}><User size={14} /> {t('Avatar')}</button>
            <button className="chip justify-center !px-2" data-on={tab === 'ai'} onClick={() => setTab('ai')}><Sparkles size={14} /> {t('AI')}</button>
          </div>
          {tab === 'item' ? <ClothingEditor slot={slot} onSlot={setSlot} onSneaker={() => setStudio(true)} /> : tab === 'avatar' ? <AvatarControls /> : (
            <div className="space-y-6"><StylistPanel compact /><div className="border-t border-white/10 pt-5"><StyleScore /></div></div>
          )}
        </aside>
      </div>
    );
  }

  // ---------- mobile
  const tabH = 60;
  const topH = 56 + 56;
  const avail = vh - topH - tabH;
  const heights = { peek: 226, half: Math.round(avail * 0.55), full: Math.round(avail * 0.94) };
  const sheetH = snap === 'closed' ? 0 : snap === 'full' ? heights.half : heights[snap];
  const open = (t) => {
    if (mTab === t && snap !== 'closed') return setSnap('closed');
    setMTab(t);
    if (SLOT_BY_CAT[t]) setCat(t);
    setSnap(snap === 'closed' ? (t === 'ai' ? 'half' : 'peek') : snap);
  };
  const tabs = [
    ['tops', t('tab.tops'), Shirt],
    ['bottoms', t('tab.bottoms'), Layers],
    ['footwear', t('tab.shoes'), Footprints],
    ['accessories', t('tab.extras'), Watch],
    ['edit', t('Edit'), SlidersHorizontal],
    ['avatar', t('Avatar'), User],
    ['ai', t('Stylist'), Sparkles],
  ];
  const title = { tops: t('Top wear'), bottoms: t('Bottom wear'), footwear: t('Footwear'), accessories: t('Accessories'), edit: t('Edit item'), avatar: t('Avatar'), ai: t('AI Stylist') }[mTab];
  return (
    <div className="relative flex min-h-0 shrink-0 flex-col" style={{ height: 'calc(100dvh - 56px - var(--sat))' }}>
      <TopBar compact onStudio={() => setStudio(true)} />
      <AvatarViewer avatar={avatar} outfit={outfit} bottomInset={sheetH} className="min-h-0 flex-1" showReset />
      <MobileBottomSheet snap={snap} onSnap={setSnap} heights={heights} bottomOffset={`calc(${tabH}px + var(--sab))`} title={title}>
        {SLOT_BY_CAT[mTab] ? (
          <ClothingCatalog
            category={cat}
            hideTabs
            layout={snap === 'peek' ? 'row' : 'grid'}
            columns={2}
            showFilters={snap !== 'peek'}
            onWear={onWear}
          />
        ) : mTab === 'edit' ? (
          <ClothingEditor slot={slot} onSlot={setSlot} onSneaker={() => setStudio(true)} />
        ) : mTab === 'ai' ? (
          <div className="space-y-6 pt-1"><StylistPanel compact /><div className="border-t border-white/10 pt-5"><StyleScore /></div></div>
        ) : (
          <AvatarControls />
        )}
      </MobileBottomSheet>
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-white/5 bg-bg/95 backdrop-blur-xl" style={{ paddingBottom: 'var(--sab)' }} aria-label={t('Builder tabs')}>
        <ul className="mx-auto grid max-w-xl grid-cols-7" style={{ height: tabH }}>
          {tabs.map(([id, label, Icon]) => (
            <li key={id} className="min-w-0">
              <button className={`flex h-full w-full flex-col items-center justify-center gap-0.5 ${mTab === id && snap !== 'closed' ? 'text-violet' : 'text-muted'}`} onClick={() => open(id)} aria-pressed={mTab === id && snap !== 'closed'}>
                <Icon size={20} strokeWidth={1.9} />
                <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="h-[calc(60px+var(--sab))] shrink-0" aria-hidden />
    </div>
  );
}
