import React, { useState, useMemo, lazy, Suspense } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Upload, Archive, Wand2 } from 'lucide-react';
import SavedOutfits from '../SavedOutfits/index.jsx';
import WardrobeGrid from '../../components/WardrobeGrid/index.jsx';
import { useStore } from '../../hooks/useStore.js';
import { t } from '../../i18n/index.js';

const UploadModal = lazy(() => import('../../components/UploadModal/index.jsx'));
const CreateItemWizard = lazy(() => import('../../components/CreateItemWizard/index.jsx'));
const TABS = [['all', 'All'], ['tops', 'Tops'], ['bottoms', 'Bottoms'], ['footwear', 'Footwear'], ['accessories', 'Accessories'], ['uploaded', 'Uploaded'], ['fav', 'Favourites']];

function ItemsView() {
  const wardrobe = useStore((s) => s.wardrobe);
  const wear = useStore((s) => s.wearWardrobeItem);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const [upload, setUpload] = useState(false);
  const [create, setCreate] = useState(false);
  const list = useMemo(
    () =>
      wardrobe.filter((w) => (tab === 'all' ? true : tab === 'uploaded' ? w.kind === 'upload' : tab === 'fav' ? w.favorite : w.category === tab)),
    [wardrobe, tab]
  );
  const count = (id) => wardrobe.filter((w) => (id === 'all' ? true : id === 'uploaded' ? w.kind === 'upload' : id === 'fav' ? w.favorite : w.category === id)).length;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">{t('Pieces')}</h2>
          <p className="mt-1 text-sm text-muted">{t('Everything you collected, customised or uploaded. Saved on this device.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setCreate(true)}>
            <Wand2 size={16} /> {t('Create your own piece')}
          </button>
          <button className="btn-primary" onClick={() => setUpload(true)}>
            <Upload size={16} /> {t('UPLOAD YOUR CLOTHES')}
          </button>
        </div>
      </div>
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className="chip" data-on={tab === id} onClick={() => setTab(id)}>
            {t(label)} <span className="opacity-60">{count(id)}</span>
          </button>
        ))}
      </div>
      {list.length ? (
        <WardrobeGrid
          items={list}
          onUse={(w) => {
            wear(w);
            toast(`${t(w.name)} — ${t('is on your avatar')}`, 'success');
            navigate('/create');
          }}
        />
      ) : (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <Archive size={34} className="mx-auto text-violet" />
          <h2 className="mt-3 font-display text-xl font-bold">{wardrobe.length ? t('Nothing in this tab yet') : t('Your wardrobe is empty')}</h2>
          <p className="mt-1 text-sm text-muted">{t('Add pieces with the “+” button in the collection, or upload a photo of your own clothes.')}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to="/explore" className="btn-ghost">{t('Explore collection')}</Link>
            <button className="btn-primary" onClick={() => setUpload(true)}>{t('Upload clothes')}</button>
          </div>
        </div>
      )}
      {upload && (
        <Suspense fallback={null}>
          <UploadModal onClose={() => setUpload(false)} />
        </Suspense>
      )}
      {create && (
        <Suspense fallback={null}>
          <CreateItemWizard onClose={() => setCreate(false)} onDone={(wear) => (setCreate(false), wear && navigate('/create'))} />
        </Suspense>
      )}
    </div>
  );
}

export default function MyWardrobe() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'items' ? 'items' : 'outfits';
  const saved = useStore((s) => s.saved.length);
  const items = useStore((s) => s.wardrobe.length);
  return (
    <div className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-10 pt-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('My Wardrobe')}</h1>
      <div className="mb-5 mt-4 inline-flex rounded-xl border border-white/10 bg-panel p-1" role="tablist">
        {[['outfits', 'Outfits', saved], ['items', 'Pieces', items]].map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-violet text-bg' : 'text-muted hover:text-ink'}`} onClick={() => setParams(id === 'items' ? { tab: 'items' } : {}, { replace: true })}>
            {t(label)} <span className="opacity-70">{n}</span>
          </button>
        ))}
      </div>
      {tab === 'outfits' ? <SavedOutfits embedded /> : <ItemsView />}
    </div>
  );
}
