import React, { useState } from 'react';
import ItemDetails from '../ItemDetails/index.jsx';
import { Heart, Trash2, Footprints, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import ColorPicker from '../ColorPicker/index.jsx';
import MaterialPicker from '../MaterialPicker/index.jsx';
import { FABRIC_KEYS, SHOE_MATERIAL_KEYS } from '../../engine/FabricMaterials/index.js';
import { SIZES } from '../../engine/ClothingGenerator/kit.js';
import { PRODUCTS, SLOT_LABEL } from '../../data/catalog.js';
import { TOP_SPECS } from '../../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../../engine/ClothingGenerator/accessories.js';
import { t } from '../../i18n/index.js';

export const ALL_SLOTS = ['inner', 'mid', 'outer', 'bottom', 'shoes', 'headwear', 'eyewear', 'wrist', 'bag'];
const SPECS = { ...TOP_SPECS, ...BOTTOM_SPECS, ...SHOE_SPECS, ...ACCESSORY_SPECS };

const slotTypes = (slot) =>
  Object.keys(SPECS).filter((k) => {
    const sp = SPECS[k];
    if (sp.slot === 'base') return false;
    if (slot === 'bottom') return !!BOTTOM_SPECS[k];
    if (slot === 'shoes') return !!SHOE_SPECS[k];
    if (['headwear', 'eyewear', 'wrist', 'bag'].includes(slot)) return !!ACCESSORY_SPECS[k] && ACCESSORY_SPECS[k].slot === slot;
    return !!TOP_SPECS[k] && TOP_SPECS[k].slot === slot;
  });

export default function ClothingEditor({ slot, onSlot, onSneaker }) {
  const outfit = useStore((s) => s.outfit);
  const updateSlot = useStore((s) => s.updateSlot);
  const removeSlot = useStore((s) => s.removeSlot);
  const favourites = useStore((s) => s.favourites);
  const toggleFavourite = useStore((s) => s.toggleFavourite);
  const item = outfit[slot];
  const setSlot = useStore((s) => s.setSlot);
  const [details, setDetails] = useState(null);
  const filled = ALL_SLOTS.filter((s) => outfit[s]);

  const isShoe = slot === 'shoes';
  const hasMaterial = !['eyewear', 'wrist'].includes(slot);
  const types = slotTypes(slot);
  const spec = item ? SPECS[item.type] : null;
  const isFav = item && item.productId && favourites.includes(item.productId);

  return (
    <div className="space-y-5">
      <div>
        <span className="label">{t('Layers on avatar')}</span>
        <div className="flex flex-wrap gap-2">
          {ALL_SLOTS.map((s) => (
            <button key={s} className="chip" data-on={slot === s} onClick={() => onSlot(s)}>
              <span className={`h-2 w-2 rounded-full ${outfit[s] ? 'bg-emerald-400' : 'bg-white/20'}`} />
              {t(SLOT_LABEL[s])}
            </button>
          ))}
        </div>
        {!filled.length && <p className="mt-2 text-xs text-muted">{t('Nothing worn yet – pick items in the catalogue.')}</p>}
      </div>

      {!item ? (
        <div className="card p-4 text-center text-sm text-muted">
          <p className="font-semibold text-ink">{t(SLOT_LABEL[slot])}: {t('empty')}</p>
          <p className="mt-1">{t('Choose an item from the catalogue to wear it here.')}</p>
        </div>
      ) : (
        <>
          <div className="card flex items-start gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[15px] font-bold">{t(item.name || (spec && spec.label))}</p>
              <p className="text-xs text-muted">{t(SLOT_LABEL[slot])} · {spec && t(spec.label)}</p>
            </div>
            {item.productId && (
              <button className={`btn-icon ${isFav ? '!text-pink-400' : ''}`} aria-pressed={isFav} aria-label={t('Favourite')} onClick={() => toggleFavourite(item.productId)}>
                <Heart size={18} fill={isFav ? 'currentColor' : 'none'} />
              </button>
            )}
            <button className="btn-icon" aria-label={`${t('Remove')} ${t(SLOT_LABEL[slot])}`} onClick={() => removeSlot(slot)}>
              <Trash2 size={18} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button className="btn-primary !px-3 text-xs" onClick={() => setDetails('shop')}>
              <ShoppingBag size={16} /> {t('Find in a shop')}
            </button>
            <button className="btn-ghost !px-3 text-xs" onClick={() => setDetails('edit')}>
              <SlidersHorizontal size={16} /> {t('Length, fit, print')}
            </button>
          </div>
          {details && (
            <ItemDetails
              entry={{ ...item, item, slot, name: item.name }}
              initialTab={details}
              onClose={() => setDetails(null)}
              onLive={(it) => setSlot(slot, it)}
            />
          )}

          <ColorPicker value={item.color} onChange={(c) => updateSlot(slot, { color: c })} />

          {hasMaterial && !isShoe && (
            <MaterialPicker value={item.fabric} options={slot === 'headwear' ? ['cotton', 'wool', 'denim', 'nylon', 'leather', 'polyester'] : slot === 'bag' ? ['nylon', 'leather', 'polyester', 'cotton', 'denim', 'nubuck', 'carbon', 'glossy'] : FABRIC_KEYS} color={item.color} onChange={(f) => updateSlot(slot, { fabric: f })} />
          )}
          {isShoe && (
            <>
              <MaterialPicker label="Upper material" value={item.partMaterials?.upper || item.fabric || 'leather'} options={SHOE_MATERIAL_KEYS} color={item.color} onChange={(f) => updateSlot(slot, { fabric: f, partMaterials: { ...(item.partMaterials || {}), upper: f, toe: f, heel: f } })} />
              <button className="btn-ghost w-full" onClick={onSneaker}>
                <Footprints size={16} /> {t('Open Shoe Studio (9 parts)')}
              </button>
            </>
          )}

          {types.length > 1 && (
            <div>
              <label className="label" htmlFor="cut">{t('Cut / model')}</label>
              <select id="cut" className="field" value={item.type} onChange={(e) => updateSlot(slot, { type: e.target.value, productId: undefined, name: SPECS[e.target.value].label })}>
                {types.map((k) => (
                  <option key={k} value={k}>
                    {t(SPECS[k].label)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!['eyewear', 'wrist', 'headwear', 'bag'].includes(slot) && !isShoe && (
            <div>
              <span className="label">{t('Size (fit)')}</span>
              <div className="flex flex-wrap gap-2">
                {SIZES.map((sz) => (
                  <button key={sz} className="chip min-w-[48px] justify-center" data-on={(item.size || 'M') === sz} onClick={() => updateSlot(slot, { size: sz })}>
                    {sz}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{t('Size changes how loose the garment sits on the body.')}</p>
            </div>
          )}
          {isShoe && (
            <div>
              <span className="label">{t('Shoe size (EU)')}</span>
              <div className="flex flex-wrap gap-2">
                {['38', '39', '40', '41', '42', '43', '44', '45'].map((sz) => (
                  <button key={sz} className="chip min-w-[44px] justify-center" data-on={(item.eu || '42') === sz} onClick={() => updateSlot(slot, { eu: sz })}>
                    {sz}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{t('Shoes always scale to the avatar\'s foot; EU size is saved with the outfit.')}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
void PRODUCTS;
