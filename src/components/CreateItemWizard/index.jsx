import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeft, ArrowRight, Check, Shirt } from 'lucide-react';
import { ProductImage } from '../ClothingCard/index.jsx';
import { CustomizePanel, specOf } from '../ItemDetails/index.jsx';
import { useStore, slotForType } from '../../hooks/useStore.js';
import { t, useLang } from '../../i18n/index.js';
import { CATEGORIES, SLOT_OF } from '../../data/catalog.js';
import { TOP_SPECS } from '../../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS, SHOE_KEYS } from '../../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../../engine/ClothingGenerator/accessories.js';

const STEPS = ['Type', 'Design', 'Name'];
const typesOf = (cat) => {
  if (cat === 'tops') return Object.keys(TOP_SPECS).filter((k) => TOP_SPECS[k].slot !== 'base');
  if (cat === 'bottoms') return Object.keys(BOTTOM_SPECS).filter((k) => BOTTOM_SPECS[k].slot !== 'base');
  if (cat === 'footwear') return SHOE_KEYS;
  return Object.keys(ACCESSORY_SPECS);
};
const defaultFabric = (type) => {
  const sp = specOf(type);
  return (sp && (sp.upperFabric || sp.fabric)) || 'cotton';
};

/** "Create your own piece": type → colour / material / design → name, saved to the wardrobe (and worn if wanted). */
export default function CreateItemWizard({ onClose, onDone }) {
  useLang();
  const addCustom = useStore((s) => s.addCustomToWardrobe);
  const setSlot = useStore((s) => s.setSlot);
  const toast = useStore((s) => s.toast);
  const [step, setStep] = useState(0);
  const [cat, setCat] = useState('tops');
  const [item, setItem] = useState({ type: 'tshirt-regular', color: '#e8e8ea', fabric: 'cotton', size: 'M' });
  const [name, setName] = useState('');
  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const types = useMemo(() => typesOf(cat), [cat]);
  const slot = slotForType(item.type);
  const category = SLOT_OF[slot] || cat;
  const pickType = (type) => setItem({ type, color: item.color, fabric: defaultFabric(type), size: 'M' });
  const finish = (wear) => {
    const nm = (name.trim() || t('My piece: {name}', { name: t(specOf(item.type).label) })).slice(0, 60);
    const id = addCustom(nm, category, { ...item, name: nm });
    if (wear && slot) setSlot(slot, { ...item, name: nm, wardrobeId: id });
    toast(wear ? `${nm} — ${t('is on your avatar')}` : t('Saved to your wardrobe as your own piece'), 'success');
    onDone ? onDone(wear) : onClose();
  };
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t('Create your own piece')}>
      <div className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-panel sm:max-h-[92dvh] sm:rounded-3xl" style={{ paddingBottom: 'var(--sab)' }}>
        <header className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
          {step > 0 && (
            <button className="btn-icon !h-10 !w-10" aria-label={t('Back')} onClick={() => setStep(step - 1)}><ArrowLeft size={18} /></button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-extrabold">{t('Create your own piece')}</h2>
            <p className="text-xs text-muted">{t('Step {n} of {m}', { n: step + 1, m: STEPS.length })} · {t(STEPS[step])}</p>
          </div>
          <button className="btn-icon !h-10 !w-10" aria-label={t('Close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="grid flex-1 gap-4 overflow-y-auto p-4 sm:grid-cols-[220px_1fr]">
          <div className="sm:sticky sm:top-0">
            <ProductImage item={item} slot={slot || 'mid'} category={category} size={320} className="aspect-square w-full rounded-2xl" alt={t(specOf(item.type).label)} />
            <p className="mt-2 text-center text-xs text-muted">{t(specOf(item.type).label)}</p>
          </div>
          <div className="min-w-0">
            {step === 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2" role="tablist">
                  {CATEGORIES.map((c) => (
                    <button key={c.id} role="tab" aria-selected={cat === c.id} className="chip" data-on={cat === c.id} onClick={() => (setCat(c.id), pickType(typesOf(c.id)[0]))}>{t(c.short)}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {types.map((k) => (
                    <button key={k} className="chip !h-auto justify-center !rounded-xl py-2.5 text-center !whitespace-normal" data-on={item.type === k} onClick={() => pickType(k)}>{t(specOf(k).label)}</button>
                  ))}
                </div>
              </div>
            )}
            {step === 1 && <CustomizePanel item={item} onChange={setItem} />}
            {step === 2 && (
              <div className="space-y-3">
                <label className="label" htmlFor="nm">{t('Name')}</label>
                <input id="nm" className="field" maxLength={60} autoFocus placeholder={t('My piece: {name}', { name: t(specOf(item.type).label) })} value={name} onChange={(e) => setName(e.target.value)} />
                <p className="text-xs text-muted">{t('The piece is saved on this device. You can change it later from its card in the wardrobe.')}</p>
              </div>
            )}
          </div>
        </div>
        <footer className="flex gap-2 border-t border-white/5 p-3">
          {step < STEPS.length - 1 ? (
            <button className="btn-primary flex-1" onClick={() => setStep(step + 1)}>{t('Next')} <ArrowRight size={16} /></button>
          ) : (
            <>
              <button className="btn-primary flex-1" onClick={() => finish(true)}><Shirt size={16} /> {t('Save and try on')}</button>
              <button className="btn-ghost" onClick={() => finish(false)}><Check size={16} /> {t('Save')}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
