import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Environment, Lightformer, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { Dices, RotateCcw, Expand, Shrink, Plus, ArrowLeft, ShoppingBag } from 'lucide-react';
import { makeBodyModel, normalizeAvatar } from '../../engine/HumanGeometry/bodyModel.js';
import { buildShoe, SHOE_SPECS, SHOE_KEYS, SHOE_PARTS, SHOE_PART_LABELS } from '../../engine/SneakerGenerator/index.js';
import ItemDetails, { ShopSearchPanel } from '../ItemDetails/index.jsx';
import { SEASONS, FEATURES, attrsOf, sanitizeFeatures } from '../../data/attributes.js';
import { garmentThumbnail } from '../../services/ThumbnailRenderer/index.js';
import { shoeMaterial, SHOE_DEFAULTS } from '../../engine/ClothingFitting/index.js';
import { SHOE_MATERIAL_KEYS } from '../../engine/FabricMaterials/index.js';
import MaterialPicker from '../MaterialPicker/index.jsx';
import { disposeObject } from '../../engine/HumanGeometry/mesh.js';
import { useStore } from '../../hooks/useStore.js';
import { t } from '../../i18n/index.js';

// every footwear model can be designed in the Shoe Studio
export const SNEAKER_BASES = SHOE_KEYS.map((type) => ({ type, label: SHOE_SPECS[type].label }));
export const SNEAKER_PALETTE = ['#101114', '#2b2d34', '#6b6e76', '#e8e8ea', '#ffffff', '#d94f4f', '#e8833a', '#f2c744', '#c8e04a', '#4fae6a', '#2fb8b0', '#79b4e8', '#3c63c8', '#7a62c9', '#d672b6', '#8a5a34'];

// direction each part moves in the exploded view (metres)
const EXPLODE = {
  outsole: [0, -0.07, 0], midsole: [0, -0.035, 0], upper: [0, 0.015, 0], toe: [0, 0.02, 0.07], heel: [0, 0.02, -0.07],
  tongue: [0, 0.09, 0.03], laces: [0, 0.13, 0.05], eyelets: [0.07, 0.1, 0.03], swoosh: [0.09, 0.03, 0],
};

let shoeModel = null;
const model = () => (shoeModel ||= Object.assign(makeBodyModel(normalizeAvatar({ gender: 'male', height: 180, build: 'regular' })), { q: 0.75 }));

function ShoeStage({ item, exploded, selected, onSelect, spin }) {
  const invalidate = useThree((s) => s.invalidate);
  const root = useRef();
  const groups = useRef({});
  const spec = SHOE_SPECS[item.type] || SHOE_SPECS.lowtop;
  const built = useMemo(() => {
    const parts = buildShoe(model(), spec, 1, { quality: 0.75 });
    const box = new THREE.Box3();
    parts.forEach((p) => {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
    });
    return { parts, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) };
  }, [item.type]);
  useEffect(() => () => built.parts.forEach((p) => p.geometry.dispose()), [built]);

  useEffect(() => {
    SHOE_PARTS.forEach((k) => {
      const g = groups.current[k];
      if (!g) return;
      const e = exploded ? EXPLODE[k] : [0, 0, 0];
      gsap.to(g.position, { x: e[0], y: e[1], z: e[2], duration: 0.7, ease: 'power3.inOut', onUpdate: invalidate });
    });
  }, [exploded, invalidate]);
  useEffect(() => {
    const g = groups.current[selected];
    if (!g) return;
    gsap.fromTo(g.scale, { x: 1, y: 1, z: 1 }, { x: 1.03, y: 1.03, z: 1.03, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out', onUpdate: invalidate });
  }, [selected, invalidate]);
  useEffect(() => {
    invalidate();
  }, [item, invalidate]);

  const mats = useMemo(() => Object.fromEntries(SHOE_PARTS.map((k) => [k, shoeMaterial(k, item, spec)])), [JSON.stringify(item), spec]);

  return (
    <group ref={root} position={[-built.center.x, -built.center.y + built.size.y / 2 - 0.0, -built.center.z]} rotation={[0, spin, 0]}>
      {SHOE_PARTS.map((k) => (
        <group key={k} ref={(g) => (groups.current[k] = g)}>
          {built.parts
            .filter((p) => p.part === k)
            .map((p, i) => (
              <mesh
                key={`${p.name}-${i}`}
                geometry={p.geometry}
                material={mats[k]}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(k);
                }}
                onPointerOver={() => (document.body.style.cursor = 'pointer')}
                onPointerOut={() => (document.body.style.cursor = '')}
              />
            ))}
        </group>
      ))}
    </group>
  );
}

function Fit({ type }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const d = size.width / size.height < 0.9 ? 1.25 : 0.95;
    camera.position.set(d * 0.72, d * 0.38, d * 0.8);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [type, size.width, size.height, camera, invalidate]);
  return null;
}

export default function SneakerCustomizer({ onClose }) {
  const outfit = useStore((s) => s.outfit);
  const setSlot = useStore((s) => s.setSlot);
  const updateSlot = useStore((s) => s.updateSlot);
  const addCustom = useStore((s) => s.addCustomToWardrobe);
  const toast = useStore((s) => s.toast);
  const item = outfit.shoes || { type: 'lowtop', color: '#e8e8ea', fabric: 'leather', size: 'M' };
  const spec = SHOE_SPECS[item.type] || SHOE_SPECS.lowtop;
  const [part, setPart] = useState('upper');
  const [exploded, setExploded] = useState(false);
  const [autoSpin, setAutoSpin] = useState(true);
  const spinRef = useRef({ v: 0 });

  const patch = useCallback((p) => (outfit.shoes ? updateSlot('shoes', p) : setSlot('shoes', { ...item, ...p })), [outfit.shoes, item, updateSlot, setSlot]);
  const defs = SHOE_DEFAULTS(item.color);
  const colorOf = (k) => (item.partColors && item.partColors[k]) || defs[k];
  const matOf = (k) => (item.partMaterials && item.partMaterials[k]) || (k === 'laces' ? 'cotton' : k === 'eyelets' ? 'leather' : ['midsole', 'outsole'].includes(k) ? 'glossy' : spec.upperFabric || 'leather');
  const setPartColor = (k, c) => patch({ partColors: { ...(item.partColors || {}), [k]: c }, ...(k === 'upper' ? { color: c } : {}) });
  const setPartMat = (k, m) => patch({ partMaterials: { ...(item.partMaterials || {}), [k]: m } });
  const [shop, setShop] = useState(false);
  // a new model brings its own default characteristics (a winter boot is insulated, an oxford is not)
  const setBase = (type) => patch({ type, productId: undefined, name: SHOE_SPECS[type].label, attrs: undefined });
  const reset = () => patch({ partColors: undefined, partMaterials: undefined, partTextureOff: undefined, text: '', color: '#e8e8ea', fabric: 'leather' });
  const random = () => {
    const pc = (a) => a[Math.floor(Math.random() * a.length)];
    const partColors = {};
    SHOE_PARTS.forEach((k) => (partColors[k] = k === 'outsole' ? pc(['#101114', '#e8e8ea', '#2b2d34']) : pc(SNEAKER_PALETTE)));
    const partMaterials = {};
    SHOE_PARTS.forEach((k) => (partMaterials[k] = k === 'eyelets' ? 'leather' : k === 'laces' ? 'cotton' : pc(SHOE_MATERIAL_KEYS)));
    partMaterials.outsole = pc(['glossy', 'rubber', 'leather']);
    patch({ partColors, partMaterials, color: partColors.upper });
  };
  const [spin, setSpin] = useState(0);
  useEffect(() => {
    if (!autoSpin) return;
    const id = setInterval(() => setSpin((s) => s + 0.012), 40);
    return () => clearInterval(id);
  }, [autoSpin]);

  return (
    <div className="grid min-h-0 flex-1 gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:p-4">
      <div className="stage viewer-canvas relative h-[48dvh] min-h-[300px] overflow-hidden rounded-3xl border border-white/5 lg:h-auto">
        <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 30, near: 0.05, far: 20 }} style={{ touchAction: 'none' }} gl={{ antialias: true }}>
          <hemisphereLight args={['#ffffff', '#2a2c36', 0.5]} />
          <directionalLight position={[2, 3, 2]} intensity={2} />
          <directionalLight position={[-2, 1.5, -2]} intensity={0.8} color="#9fb6ff" />
          <Environment resolution={128} frames={1}>
            <Lightformer form="rect" intensity={2} position={[0, 4, 2]} scale={[8, 2, 1]} />
            <Lightformer form="rect" intensity={1.2} position={[-4, 1, 1]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color="#c8d4ff" />
            <Lightformer form="rect" intensity={1} position={[4, 1, -1]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} color="#ffe7d4" />
          </Environment>
          <ShoeStage item={item} exploded={exploded} selected={part} onSelect={(k) => (setPart(k), setAutoSpin(false))} spin={spin} />
          <ContactShadows position={[0, -0.075, 0]} frames={1} key={item.type} opacity={0.5} scale={1.2} blur={2.2} far={0.5} resolution={256} />
          <Fit type={item.type} />
          <OrbitControls makeDefault enablePan={false} enableDamping minDistance={0.35} maxDistance={2.2} onStart={() => setAutoSpin(false)} />
        </Canvas>
        <div className="absolute left-3 top-3 flex gap-2">
          {onClose && (
            <button className="btn-ghost !min-h-[40px] !px-3 bg-black/30 backdrop-blur" onClick={onClose}>
              <ArrowLeft size={15} /> {t('Builder')}
            </button>
          )}
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap justify-center gap-2">
          <button className="btn-ghost !min-h-[40px] !px-3 bg-black/40 backdrop-blur text-xs" onClick={() => setExploded((v) => !v)} aria-pressed={exploded}>
            {exploded ? <Shrink size={15} /> : <Expand size={15} />} {exploded ? t('Assemble') : t('Exploded view')}
          </button>
          <button className="btn-ghost !min-h-[40px] !px-3 bg-black/40 backdrop-blur text-xs" onClick={random}>
            <Dices size={15} /> {t('Random')}
          </button>
          <button className="btn-ghost !min-h-[40px] !px-3 bg-black/40 backdrop-blur text-xs" onClick={reset}>
            <RotateCcw size={15} /> {t('Reset')}
          </button>
        </div>
      </div>

      <aside className="panel min-h-0 space-y-5 overflow-y-auto p-4 lg:max-h-[calc(100dvh-8.5rem)]">
        <div>
          <span className="label">{t('Base shape')}</span>
          <div className="grid grid-cols-2 gap-2">
            {SNEAKER_BASES.map((b) => (
              <button key={b.type} className="chip justify-center !rounded-xl py-2 text-center" data-on={item.type === b.type} onClick={() => setBase(b.type)}>
                {t(b.label)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">{t('Part to edit (tap the shoe or choose)')}</span>
          <div className="flex flex-wrap gap-2">
            {SHOE_PARTS.map((k) => (
              <button key={k} className="chip" data-on={part === k} onClick={() => setPart(k)}>
                <span className="h-3 w-3 rounded-full border border-white/30" style={{ background: colorOf(k) }} />
                {t(SHOE_PART_LABELS[k])}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">{t(SHOE_PART_LABELS[part])} {t('colour')}</span>
          <div className="grid grid-cols-8 gap-2">
            {SNEAKER_PALETTE.map((c) => (
              <button key={c} aria-label={c} aria-pressed={colorOf(part).toLowerCase() === c} onClick={() => setPartColor(part, c)} className={`aspect-square rounded-full border transition active:scale-90 ${colorOf(part).toLowerCase() === c ? 'border-violet ring-2 ring-violet/60' : 'border-white/15'}`} style={{ background: c }} />
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs text-muted">
            {t('Custom')}
            <input type="color" value={colorOf(part)} onChange={(e) => setPartColor(part, e.target.value)} className="h-9 w-14 cursor-pointer rounded border border-white/10 bg-transparent" aria-label={t('Custom colour')} />
          </label>
        </div>
        <MaterialPicker label={`${t(SHOE_PART_LABELS[part])} ${t('material')}`} value={matOf(part)} options={SHOE_MATERIAL_KEYS} color={colorOf(part)} onChange={(m) => setPartMat(part, m)} />
        <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-sm">
          <span>{t('Surface texture')}</span>
          <input type="checkbox" className="h-5 w-5 accent-violet-400" checked={!(item.partTextureOff && item.partTextureOff[part])} onChange={(e) => patch({ partTextureOff: { ...(item.partTextureOff || {}), [part]: !e.target.checked } })} aria-label={t('Surface texture on')} />
        </label>
        <div>
          <label className="label" htmlFor="sneaker-text">{t('Custom text (side of shoe)')}</label>
          <div className="flex gap-2">
            <input id="sneaker-text" className="field" maxLength={14} placeholder={t('e.g. FITORA')} value={item.text || ''} onChange={(e) => patch({ text: e.target.value })} />
            <input type="color" aria-label={t('Text colour')} value={item.textColor || '#ffffff'} onChange={(e) => patch({ textColor: e.target.value })} className="h-11 w-12 cursor-pointer rounded-xl border border-white/10 bg-transparent" />
          </div>
        </div>
        <ShoeAttrs item={item} patch={patch} />
        <button className="btn-primary w-full" onClick={() => { addCustom(`Custom ${spec.label}`, 'footwear', item); toast(t('Custom shoes saved to your wardrobe'), 'success'); }}>
          <Plus size={16} /> {t('Save shoes to wardrobe')}
        </button>
        <button className="btn-ghost w-full" onClick={() => setShop((v) => !v)} aria-expanded={shop}>
          <ShoppingBag size={16} /> {t('Find similar in a shop')}
        </button>
        {shop && <ShopSearchPanel item={item} imageSource={() => garmentThumbnail(item, 'shoes', 'footwear', 640)} />}
        <p className="text-[11px] text-muted">{t('The shoes are also worn by your avatar in the builder.')}</p>
      </aside>
    </div>
  );
}
void disposeObject;

/** Season and real characteristics of the designed shoe (used by the shop search and the stylist). */
function ShoeAttrs({ item, patch }) {
  const a = attrsOf(item);
  const set = (p) => patch({ attrs: { kind: a.kind, seasons: a.seasons, features: a.features, material: a.material, ...(item.attrs || {}), ...p } });
  return (
    <div className="space-y-3">
      <div>
        <span className="label">{t('Season')}</span>
        <div className="flex flex-wrap gap-2">
          {SEASONS.map(([k, l]) => (
            <button key={k} className="chip" data-on={a.seasons.includes(k)} aria-pressed={a.seasons.includes(k)} onClick={() => set({ seasons: a.seasons.includes(k) ? a.seasons.filter((x) => x !== k) : [...a.seasons, k] })}>{t(l)}</button>
          ))}
        </div>
      </div>
      <div>
        <span className="label">{t('Characteristics')}</span>
        <div className="flex flex-wrap gap-2">
          {FEATURES.map(([k, l]) => (
            <button key={k} className="chip" data-on={a.features.includes(k)} aria-pressed={a.features.includes(k)} onClick={() => set({ features: sanitizeFeatures(a.features.includes(k) ? a.features.filter((x) => x !== k) : [...a.features, k]) })}>{t(l)}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-muted">{t('Waterproof: water does not get in (membrane, sealed seams). Water-resistant: repels light rain for a while. Only one of them can be chosen.')}</p>
      </div>
    </div>
  );
}
void ItemDetails;
