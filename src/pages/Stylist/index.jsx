import React, { useState } from 'react';
import { useLang, t } from '../../i18n/index.js';
import StylistPanel from '../../components/StylistPanel/index.jsx';
import StyleScore from '../../components/StyleScore/index.jsx';
import OutfitOfDay from '../../components/OutfitOfDay/index.jsx';
import AvatarViewer from '../../components/AvatarViewer/index.jsx';
import { useStore } from '../../hooks/useStore.js';
import { Link } from 'react-router-dom';
import { Columns2 } from 'lucide-react';
import { useStyleLab, SmartWeather, ImproveLook, OutfitGeneratorPanel, StyleBuilder, CompareOutfits, FabricView } from '../../components/StyleLab/index.jsx';

export default function Stylist() {
  useLang();
  const avatar = useStore((s) => s.avatar);
  const outfit = useStore((s) => s.outfit);
  const lab = useStyleLab();
  const [cmp, setCmp] = useState(null); // { outfit, title } | true (pick a saved one)
  const compare = (o, title) => setCmp({ outfit: o, title });
  return (
    <div className="mx-auto w-full max-w-[1300px] flex-1 px-4 pb-10 pt-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('AI Stylist')}</h1>
      <p className="mt-1 text-sm text-muted">{t('Your personal stylist builds looks from your wardrobe, weather and occasion.')}</p>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-5">
          <div className="relative h-[min(60dvh,520px)] overflow-hidden rounded-3xl border border-white/5">
            <AvatarViewer avatar={avatar} outfit={outfit} className="h-full w-full" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link to="/create" className="btn-ghost">{t('Open in builder')}</Link>
            <button className="btn-ghost" onClick={() => setCmp(true)}><Columns2 size={16} /> {t('Compare outfits')}</button>
          </div>
          <SmartWeather lab={lab} />
        </div>
        <div className="space-y-5">
          <ImproveLook lab={lab} onCompare={compare} />
          <section className="panel p-4"><StyleScore /></section>
          <OutfitOfDay />
        </div>
        <section className="panel p-4"><StylistPanel /></section>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <OutfitGeneratorPanel lab={lab} onCompare={compare} />
        <div className="space-y-5">
          <StyleBuilder lab={lab} onCompare={compare} />
          <FabricView />
        </div>
      </div>
      <label className="mt-4 flex items-start gap-2 text-xs text-muted">
        <input type="checkbox" className="mt-0.5" checked={lab.useCatalog} onChange={(e) => lab.setUseCatalog(e.target.checked)} />
        <span>{t('Also use items from the catalogue (your wardrobe has {n} pieces)', { n: lab.wardrobeCount })}</span>
      </label>
      {cmp && <CompareOutfits right={cmp === true ? null : cmp.outfit} title={cmp === true ? '' : cmp.title} onClose={() => setCmp(null)} />}
    </div>
  );
}
