// Global app state (zustand) with persistence: JSON in localStorage, photos / previews in IndexedDB.
import { create } from 'zustand';
import { DEFAULT_AVATAR, normalizeAvatar } from '../engine/HumanGeometry/bodyModel.js';
import { PRESETS, presetById } from '../data/presets.js';
import { productById, itemFromProduct } from '../data/catalog.js';
import { TOP_SPECS } from '../engine/ClothingGenerator/tops.js';
import { BOTTOM_SPECS } from '../engine/ClothingGenerator/bottoms.js';
import { SHOE_SPECS } from '../engine/SneakerGenerator/index.js';
import { ACCESSORY_SPECS } from '../engine/ClothingGenerator/accessories.js';
import { ls, idb, uid } from '../services/Storage/index.js';

const KEY = 'fitora:v1';
const clone = (o) => JSON.parse(JSON.stringify(o));

export const slotForType = (type) => {
  if (TOP_SPECS[type]) return TOP_SPECS[type].slot === 'base' ? 'inner' : TOP_SPECS[type].slot;
  if (BOTTOM_SPECS[type]) return 'bottom';
  if (SHOE_SPECS[type]) return 'shoes';
  if (ACCESSORY_SPECS[type]) return ACCESSORY_SPECS[type].slot;
  return null;
};

function initial() {
  const saved = ls.get(KEY, null);
  const preset = PRESETS[0];
  const base = {
    profile: { name: 'Guest', handle: '', bio: '', email: '' },
    avatar: { ...DEFAULT_AVATAR, ...preset.avatar },
    outfit: clone(preset.outfit),
    outfitName: 'My outfit',
    currentOutfitId: null,
    baseRef: { kind: 'preset', id: preset.id },
    favourites: [],
    wardrobe: [],
    saved: [],
    collections: [{ id: 'col-school', name: 'School' }, { id: 'col-summer', name: 'Summer' }, { id: 'col-winter', name: 'Winter' }, { id: 'col-everyday', name: 'Everyday' }],
    calendar: {},
    ootd: null,
    chat: [],
    settings: { quality: 'auto', autoRotate: true },
  };
  if (!saved || typeof saved !== 'object') return base;
  const s = { ...base, ...saved };
  s.avatar = normalizeAvatar(s.avatar);
  if (!s.outfit || typeof s.outfit !== 'object') s.outfit = clone(preset.outfit);
  for (const k of ['favourites', 'wardrobe', 'saved', 'collections', 'chat']) if (!Array.isArray(s[k])) s[k] = [];
  if (!s.calendar || typeof s.calendar !== 'object' || Array.isArray(s.calendar)) s.calendar = {};
  return s;
}

const PERSISTED = ['profile', 'avatar', 'outfit', 'outfitName', 'currentOutfitId', 'baseRef', 'favourites', 'wardrobe', 'saved', 'collections', 'calendar', 'ootd', 'chat', 'settings'];

export const useStore = create((set, get) => ({
  ...initial(),
  beforeOutfit: null, // runtime only: snapshot used by Before / After
  textures: {}, // runtime only: uploaded photo textures by item id
  toastMsg: null,
  storageWarning: false,

  toast: (msg, kind = 'info') => {
    const id = Date.now();
    set({ toastMsg: { id, msg, kind } });
    setTimeout(() => get().toastMsg && get().toastMsg.id === id && set({ toastMsg: null }), 2600);
  },

  // ---- avatar
  setAvatar: (patch) => set((s) => ({ avatar: normalizeAvatar({ ...s.avatar, ...patch }) })),
  randomAvatar: () => {
    const r = (n) => Math.floor(Math.random() * n);
    const female = Math.random() < 0.5;
    set((s) => ({
      avatar: normalizeAvatar({
        ...s.avatar,
        gender: female ? 'female' : 'male',
        height: 155 + r(45),
        build: ['slim', 'regular', 'athletic', 'muscular', 'broad'][r(5)],
        skin: r(6),
        hairStyle: ['buzz', 'short', 'quiff', 'curly', 'long', 'bob', 'ponytail', 'bun'][r(8)],
        hairColor: r(8),
        face: r(5),
      }),
    }));
  },

  // ---- outfit
  setSlot: (slot, item) => set((s) => ({ outfit: { ...s.outfit, [slot]: item } })),
  removeSlot: (slot) =>
    set((s) => {
      const o = { ...s.outfit };
      delete o[slot];
      return { outfit: o };
    }),
  updateSlot: (slot, patch) =>
    set((s) => (s.outfit[slot] ? { outfit: { ...s.outfit, [slot]: { ...s.outfit[slot], ...patch } } } : {})),
  wearProduct: (product, overrides = {}) => {
    const slot = product.slot;
    set((s) => ({ outfit: { ...s.outfit, [slot]: itemFromProduct(product, overrides) } }));
  },
  wearWardrobeItem: (w) => {
    if (w.kind === 'custom' && w.item) {
      const slot = slotForType(w.item.type);
      if (slot) set((s) => ({ outfit: { ...s.outfit, [slot]: clone({ ...w.item, wardrobeId: w.id }) } }));
      return;
    }
    if (w.kind === 'catalog') {
      const p = productById(w.productId);
      if (p) return get().wearProduct(p, { color: w.color, fabric: w.fabric, size: w.size || 'M', ...(w.partColors ? { partColors: w.partColors } : {}) });
    }
    const slot = slotForType(w.type);
    if (!slot) return;
    set((s) => ({
      outfit: {
        ...s.outfit,
        [slot]: { type: w.type, color: w.color, fabric: w.fabric || 'cotton', size: w.size || 'M', name: w.name, wardrobeId: w.id, ...(w.upload && w.upload.textured ? { upload: w.id } : {}) },
      },
    }));
  },
  setOutfitName: (name) => set({ outfitName: name }),
  resetOutfit: () => {
    const { baseRef, saved } = get();
    if (baseRef.kind === 'saved') {
      const o = saved.find((x) => x.id === baseRef.id);
      if (o) return set({ beforeOutfit: clone({ avatar: normalizeAvatar(o.avatar), outfit: o.outfit }), avatar: normalizeAvatar(o.avatar), outfit: clone(o.outfit), outfitName: o.name, currentOutfitId: o.id });
    }
    const p = presetById(baseRef.id) || PRESETS[0];
    set({ beforeOutfit: clone({ avatar: normalizeAvatar(p.avatar), outfit: p.outfit }), avatar: normalizeAvatar(p.avatar), outfit: clone(p.outfit), outfitName: 'My outfit', currentOutfitId: null, baseRef: { kind: 'preset', id: p.id } });
  },
  clearOutfit: () => set({ outfit: {} }),
  loadPreset: (id) => {
    const p = presetById(id);
    if (!p) return;
    set({ beforeOutfit: clone({ avatar: normalizeAvatar(p.avatar), outfit: p.outfit }), avatar: normalizeAvatar(p.avatar), outfit: clone(p.outfit), outfitName: 'My outfit', currentOutfitId: null, baseRef: { kind: 'preset', id } });
  },

  // ---- favourites (catalogue products)
  toggleFavourite: (id) =>
    set((s) => ({ favourites: s.favourites.includes(id) ? s.favourites.filter((x) => x !== id) : [...s.favourites, id] })),

  // ---- wardrobe
  addProductToWardrobe: (product) => {
    const s = get();
    if (s.wardrobe.some((w) => w.kind === 'catalog' && w.productId === product.id)) return false;
    const item = {
      id: uid('w'),
      kind: 'catalog',
      productId: product.id,
      name: product.name,
      category: product.category,
      type: product.type,
      color: product.color,
      fabric: product.fabric,
      favorite: false,
      createdAt: Date.now(),
    };
    set({ wardrobe: [item, ...s.wardrobe] });
    return true;
  },
  addCustomToWardrobe: (name, category, item) => {
    const rec = { id: uid('w'), kind: 'custom', name, category, type: item.type, color: item.color, fabric: item.fabric, favorite: false, createdAt: Date.now(), item: clone(item) };
    set((s) => ({ wardrobe: [rec, ...s.wardrobe] }));
    return rec.id;
  },
  addUploadToWardrobe: (item) => set((s) => ({ wardrobe: [item, ...s.wardrobe] })),
  updateWardrobeItem: (id, patch) => set((s) => ({ wardrobe: s.wardrobe.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
  removeWardrobeItem: async (id) => {
    set((s) => {
      const outfit = { ...s.outfit };
      Object.keys(outfit).forEach((k) => outfit[k] && outfit[k].wardrobeId === id && delete outfit[k]);
      const textures = { ...s.textures };
      if (textures[id]) {
        textures[id].dispose && textures[id].dispose();
        delete textures[id];
      }
      return { wardrobe: s.wardrobe.filter((w) => w.id !== id), outfit, textures };
    });
    await idb.del(`upload:${id}`);
    await idb.del(`uploadThumb:${id}`);
  },
  setTexture: (id, tex) => set((s) => ({ textures: { ...s.textures, [id]: tex } })),

  // ---- saved outfits
  saveOutfit: (name, previewURL) => {
    const s = get();
    const now = Date.now();
    const nm = (name || s.outfitName || 'Untitled outfit').trim().slice(0, 60) || 'Untitled outfit';
    const existing = s.currentOutfitId && s.saved.find((o) => o.id === s.currentOutfitId);
    const id = existing ? existing.id : uid('o');
    const rec = { id, name: nm, avatar: clone(s.avatar), outfit: clone(s.outfit), createdAt: existing ? existing.createdAt : now, updatedAt: now };
    set({
      saved: existing ? s.saved.map((o) => (o.id === id ? rec : o)) : [rec, ...s.saved],
      currentOutfitId: id,
      outfitName: nm,
      baseRef: { kind: 'saved', id },
    });
    if (previewURL) idb.set(`preview:${id}`, previewURL);
    return id;
  },
  saveOutfitAsNew: (name, previewURL) => {
    set({ currentOutfitId: null });
    return get().saveOutfit(name, previewURL);
  },
  openOutfit: (id) => {
    const o = get().saved.find((x) => x.id === id);
    if (!o) return false;
    set({ beforeOutfit: clone({ avatar: normalizeAvatar(o.avatar), outfit: o.outfit }), avatar: normalizeAvatar(o.avatar), outfit: clone(o.outfit), outfitName: o.name, currentOutfitId: o.id, baseRef: { kind: 'saved', id: o.id } });
    return true;
  },
  duplicateOutfit: async (id) => {
    const o = get().saved.find((x) => x.id === id);
    if (!o) return null;
    const nid = uid('o');
    const rec = { ...clone(o), id: nid, name: `${o.name} copy`.slice(0, 60), createdAt: Date.now(), updatedAt: Date.now() };
    set((s) => ({ saved: [rec, ...s.saved] }));
    const prev = await idb.get(`preview:${id}`);
    if (prev) idb.set(`preview:${nid}`, prev);
    return nid;
  },
  renameOutfit: (id, name) => set((s) => ({ saved: s.saved.map((o) => (o.id === id ? { ...o, name: name.trim().slice(0, 60) || o.name, updatedAt: Date.now() } : o)) })),
  deleteOutfit: async (id) => {
    set((s) => ({
      saved: s.saved.filter((o) => o.id !== id),
      currentOutfitId: s.currentOutfitId === id ? null : s.currentOutfitId,
      baseRef: s.baseRef.kind === 'saved' && s.baseRef.id === id ? { kind: 'preset', id: PRESETS[0].id } : s.baseRef,
    }));
    await idb.del(`preview:${id}`);
  },

  toggleOutfitFavourite: (id) => set((s) => ({ saved: s.saved.map((o) => (o.id === id ? { ...o, favorite: !o.favorite } : o)) })),
  setOutfitCollections: (id, ids) => set((s) => ({ saved: s.saved.map((o) => (o.id === id ? { ...o, collections: ids } : o)) })),

  // ---- collections
  addCollection: (name) => {
    const nm = String(name || '').trim().slice(0, 40);
    if (!nm) return null;
    const ex = get().collections.find((c) => c.name.toLowerCase() === nm.toLowerCase());
    if (ex) return ex.id;
    const id = uid('c');
    set((s) => ({ collections: [...s.collections, { id, name: nm }] }));
    return id;
  },
  renameCollection: (id, name) => {
    const nm = String(name || '').trim().slice(0, 40);
    if (nm) set((s) => ({ collections: s.collections.map((c) => (c.id === id ? { ...c, name: nm } : c)) }));
  },
  deleteCollection: (id) =>
    set((s) => ({
      collections: s.collections.filter((c) => c.id !== id),
      saved: s.saved.map((o) => (o.collections && o.collections.includes(id) ? { ...o, collections: o.collections.filter((x) => x !== id) } : o)),
    })),

  // ---- calendar (YYYY-MM-DD -> saved outfit id)
  setCalendar: (date, outfitId) =>
    set((s) => {
      const calendar = { ...s.calendar };
      if (outfitId) calendar[date] = outfitId;
      else delete calendar[date];
      return { calendar };
    }),

  // ---- AI / generated looks
  /** Replace the worn outfit with a map { slot: item }. Avatar stays. */
  applyOutfit: (map) => set({ outfit: clone(map), currentOutfitId: null, baseRef: { kind: 'generated', id: 'gen' } }),
  setOotd: (ootd) => set({ ootd }),
  pushChat: (msg) => set((s) => ({ chat: [...s.chat, { ...msg, at: Date.now() }].slice(-40) })),
  clearChat: () => set({ chat: [] }),
  markBefore: () => set((s) => ({ beforeOutfit: clone({ avatar: s.avatar, outfit: s.outfit }) })),

  // ---- profile / settings
  setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  importState: (data) => {
    const keep = {};
    PERSISTED.forEach((k) => data[k] !== undefined && (keep[k] = data[k]));
    if (keep.avatar) keep.avatar = normalizeAvatar(keep.avatar);
    set(keep);
  },
  resetAll: async () => {
    ls.del(KEY);
    const keys = await idb.keys('');
    await Promise.all(keys.map((k) => idb.del(k)));
    location.reload();
  },
}));

// ---- persistence (debounced)
let timer = null;
let lastJSON = '';
useStore.subscribe((s) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const out = {};
    PERSISTED.forEach((k) => (out[k] = s[k]));
    const json = JSON.stringify(out);
    if (json === lastJSON) return;
    lastJSON = json;
    const ok = ls.set(KEY, out);
    if (!ok && !s.storageWarning) useStore.setState({ storageWarning: true });
  }, 350);
});

export const exportableState = () => {
  const s = useStore.getState();
  const out = {};
  PERSISTED.forEach((k) => (out[k] = s[k]));
  return out;
};
