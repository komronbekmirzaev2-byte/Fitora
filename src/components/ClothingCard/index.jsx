import React, { useEffect, useRef, useState, memo } from 'react';
import { Heart, Plus, Check, Shirt, ShoppingBag } from 'lucide-react';
import { attrsOf, featureLabel, seasonLabel } from '../../data/attributes.js';
import { garmentThumbnail } from '../../services/ThumbnailRenderer/index.js';
import { blobURL } from '../../services/Storage/index.js';
import { t } from '../../i18n/index.js';

/** Thumbnail of the actual 3D model of an item. Rendered lazily when scrolled into view, cached in IndexedDB. */
export function ProductImage({ item, slot, category, size = 320, className = '', alt = '' }) {
  const ref = useRef(null);
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    let alive = true;
    setFailed(false);
    garmentThumbnail(item, slot, category, size)
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [seen, item.type, item.color, item.fabric, slot, category, size, JSON.stringify(item.partColors || {}), JSON.stringify(item.partMaterials || {}), item.length, item.fit, item.sleeve, item.printText, item.printColor]);
  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`} style={{ background: `radial-gradient(circle at 50% 40%, ${item.color}22, transparent 70%), #1b1d23` }}>
      {src ? (
        <img src={src} alt={alt} loading="lazy" draggable={false} className="h-full w-full object-contain" />
      ) : failed ? (
        <div className="grid h-full w-full place-items-center">
          <span className="h-10 w-10 rounded-full border border-white/10" style={{ background: item.color }} />
        </div>
      ) : (
        <div className="skeleton absolute inset-0 opacity-60" />
      )}
    </div>
  );
}

/** Thumbnail for an uploaded item (the user's own cut-out photo). */
export function UploadImage({ id, className = '', alt = '' }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    blobURL(`uploadThumb:${id}`).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <div className={`relative overflow-hidden bg-[#1b1d23] ${className}`}>
      {src ? <img src={src} alt={alt} draggable={false} className="h-full w-full object-contain p-2" /> : <div className="skeleton absolute inset-0 opacity-60" />}
    </div>
  );
}

function ClothingCard({ product, fav, inWardrobe, worn, onWear, onFav, onAdd, onDetails, compact = false }) {
  const item = { type: product.type, color: product.color, fabric: product.fabric, attrs: product.attrs };
  const a = attrsOf(item);
  return (
    <article className={`card group relative flex flex-col overflow-hidden transition ${worn ? 'shadow-glow !border-violet/60' : 'hover:border-white/15'}`}>
      <button type="button" onClick={() => onWear && onWear(product)} className="block text-left" aria-label={`${t('Try on')} ${t(product.name)}`}>
        <ProductImage item={item} slot={product.slot} category={product.category} className="aspect-square w-full" alt={t(product.name)} size={compact ? 256 : 320} />
      </button>
      <button
        type="button"
        aria-pressed={!!fav}
        aria-label={fav ? t('Remove from favourites') : t('Add to favourites')}
        onClick={() => onFav && onFav(product.id)}
        className={`absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur transition active:scale-90 ${fav ? 'text-pink-400' : 'text-ink/80'}`}
      >
        <Heart size={17} fill={fav ? 'currentColor' : 'none'} />
      </button>
      {worn && <span className="absolute left-2 top-2 rounded-full bg-violet px-2 py-0.5 text-[10px] font-bold text-bg">{t('WORN')}</span>}
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug">{t(product.name)}</h3>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <span className="h-3 w-3 rounded-full border border-white/20" style={{ background: product.color }} />
          <span className="truncate">{t(product.colorName)}</span>
          {a.seasons.length === 1 && <span className="ml-auto shrink-0 text-ink/80">{t(seasonLabel(a.seasons[0]))}</span>}
        </div>
        {!compact && <p className="line-clamp-2 text-[11px] leading-snug text-muted">{t(product.description)}</p>}
        {!compact && product.category === 'footwear' && a.features.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {a.features.filter((f) => f !== 'uninsulated').slice(0, 3).map((f) => (
              <span key={f} className="rounded-full bg-cyan/10 px-2 py-0.5 text-[10px] text-cyan">{t(featureLabel(f))}</span>
            ))}
          </div>
        )}
        <div className="mt-auto flex gap-2 pt-2">
          <button type="button" className="btn-primary !min-h-[40px] flex-1 !px-3 !py-2 text-xs" onClick={() => onWear && onWear(product)}>
            <Shirt size={14} /> {t('Try on')}
          </button>
          {onDetails && (
            <button type="button" className="btn-icon !h-10 !w-10" aria-label={t('Find in a shop')} title={t('Find in a shop')} onClick={() => onDetails(product)}>
              <ShoppingBag size={16} />
            </button>
          )}
          <button
            type="button"
            className="btn-icon !h-10 !w-10"
            aria-label={inWardrobe ? t('In wardrobe') : t('Add to wardrobe')}
            title={inWardrobe ? t('In your wardrobe') : t('Add to wardrobe')}
            onClick={() => onAdd && onAdd(product)}
          >
            {inWardrobe ? <Check size={16} className="text-emerald-400" /> : <Plus size={16} />}
          </button>
        </div>
      </div>
    </article>
  );
}
export default memo(ClothingCard);
