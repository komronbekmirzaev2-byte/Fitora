import React from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Footprints } from 'lucide-react';
import ClothingCatalog from '../../components/ClothingCatalog/index.jsx';
import { useMedia } from '../../hooks/useMedia.js';
import { useStore } from '../../hooks/useStore.js';
import { t } from '../../i18n/index.js';

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const cat = params.get('cat') || 'all';
  const wide = useMedia('(min-width: 1280px)');
  const mid = useMedia('(min-width: 768px)');
  const toast = useStore((s) => s.toast);
  const cols = wide ? 5 : mid ? 4 : 2;
  return (
    <div className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-10 pt-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('Explore collection')}</h1>
          <p className="mt-1 text-sm text-muted">{t('75 pieces, each one a real 3D model. Tap “Try on” to dress your avatar.')}</p>
        </div>
        <Link to="/create?mode=sneakers" className="btn-ghost"><Footprints size={16} /> {t('Shoe Studio')}</Link>
      </div>
      <ClothingCatalog
        category={cat}
        onCategory={(c) => setParams(c === 'all' ? {} : { cat: c }, { replace: true })}
        columns={cols}
        onWear={(p) => {
          toast(`${t(p.baseName)} — ${t('is on your avatar')}`, 'success');
          navigate('/create');
        }}
      />
    </div>
  );
}
