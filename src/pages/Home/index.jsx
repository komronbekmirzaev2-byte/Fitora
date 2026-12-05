import React, { useLayoutEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ArrowRight, Shirt, Layers, Footprints } from 'lucide-react';
import AvatarViewer from '../../components/AvatarViewer/index.jsx';
import { ProductImage } from '../../components/ClothingCard/index.jsx';
import { useStore } from '../../hooks/useStore.js';
import { useIsMobile } from '../../hooks/useMedia.js';
import { PRESETS } from '../../data/presets.js';
import { PRODUCTS } from '../../data/catalog.js';
import { t } from '../../i18n/index.js';

const CATS = [
  { id: 'tops', label: 'TOP WEAR', pick: 'hoodie-classic', icon: Shirt },
  { id: 'bottoms', label: 'BOTTOM WEAR', pick: 'straight-jeans', icon: Layers },
  { id: 'footwear', label: 'FOOTWEAR', pick: 'chunky', icon: Footprints },
];

export default function Home() {
  const avatar = useStore((s) => s.avatar);
  const outfit = useStore((s) => s.outfit);
  const baseRef = useStore((s) => s.baseRef);
  const loadPreset = useStore((s) => s.loadPreset);
  const navigate = useNavigate();
  const root = useRef(null);
  const mobile = useIsMobile();

  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('[data-hero]', { y: 26, autoAlpha: 0, duration: 0.7, stagger: 0.09, ease: 'power3.out', delay: 0.05 });
      gsap.from('[data-cat]', { y: 22, autoAlpha: 0, duration: 0.6, stagger: 0.08, ease: 'power3.out', delay: 0.4 });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-8 pt-4 lg:px-8 lg:pt-8">
      <section className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10">
        <div className="order-2 flex min-w-0 flex-col justify-center lg:order-1">
          <p data-hero className="mb-3 text-[11px] font-bold uppercase tracking-[.28em] text-violet">{t('Your style. Your rules.')}</p>
          <h1 data-hero className="font-display text-[clamp(2.1rem,6.4vw,4.6rem)] font-extrabold leading-[1.02] tracking-tight">
            {t('CREATE YOUR')}
            <br />
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(90deg,#A78BFA,#79D6FF)' }}>
              {t('OWN STYLE.')}
            </span>
          </h1>
          <p data-hero className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
            {t('Build your outfit. Choose your clothes. Express yourself.')}
          </p>
          <div data-hero className="mt-6 flex flex-wrap gap-3">
            <button className="btn-primary px-6" onClick={() => navigate('/create')}>
              {t('CREATE OUTFIT')} <ArrowRight size={16} />
            </button>
            <Link to="/explore" className="btn-ghost px-6">
              {t('EXPLORE')}
            </Link>
          </div>

          <div data-hero className="mt-7">
            <span className="label">{t('Ready-made looks')}</span>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
              {PRESETS.map((p) => (
                <button key={p.id} className="chip" data-on={baseRef.kind === 'preset' && baseRef.id === p.id} onClick={() => loadPreset(p.id)}>
                  {t(p.name)}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-3">
            {CATS.map((c) => {
              const prod = PRODUCTS.find((p) => p.type === c.pick);
              return (
                <Link key={c.id} data-cat to={`/explore?cat=${c.id}`} className="card group overflow-hidden transition hover:border-violet/50">
                  <ProductImage item={{ type: prod.type, color: prod.color, fabric: prod.fabric }} slot={prod.slot} category={prod.category} size={256} className="aspect-[4/3] w-full" />
                  <div className="flex items-center justify-between gap-1 px-2.5 py-2.5 sm:px-3">
                    <span className="truncate text-[10px] font-bold tracking-[.12em] sm:text-[11px]">{t(c.label)}</span>
                    <ArrowRight size={14} className="shrink-0 text-violet transition group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="order-1 min-w-0 lg:order-2">
          <AvatarViewer
            avatar={avatar}
            outfit={outfit}
            autoRotate
            className="h-[min(62dvh,560px)] w-full rounded-3xl border border-white/5 lg:h-[min(78dvh,760px)]"
            onBuilt={() => {}}
          />
          <p className="mt-2 text-center text-[11px] text-muted">{mobile ? t('Drag to rotate · pinch to zoom') : t('Drag to rotate · scroll to zoom')}</p>
        </div>
      </section>
    </div>
  );
}
