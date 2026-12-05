// Persistence layer: small JSON in localStorage, large binary data (photos, thumbnails, previews) in IndexedDB.
// Both fall back to memory if the browser blocks storage (private mode, quota), and every call reports failures instead of throwing.
const DB_NAME = 'fitora';
const STORE = 'blobs';
let dbPromise = null;
const memory = new Map();
const urlCache = new Map();
let idbBroken = false;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  }).catch((e) => {
    idbBroken = true;
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

function tx(mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const r = fn(store);
        t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('transaction aborted'));
      })
  );
}

export const idb = {
  async get(key) {
    if (idbBroken) return memory.get(key);
    try {
      return await tx('readonly', (s) => s.get(key));
    } catch {
      return memory.get(key);
    }
  },
  async set(key, value) {
    memory.set(key, value);
    if (idbBroken) return false;
    try {
      await tx('readwrite', (s) => s.put(value, key));
      return true;
    } catch (e) {
      console.warn('[storage] IndexedDB write failed, kept in memory only', e);
      return false;
    }
  },
  async del(key) {
    memory.delete(key);
    revokeURL(key);
    if (idbBroken) return;
    try {
      await tx('readwrite', (s) => s.delete(key));
    } catch {
      /* ignore */
    }
  },
  async keys(prefix = '') {
    const out = new Set([...memory.keys()].filter((k) => k.startsWith(prefix)));
    if (!idbBroken) {
      try {
        const ks = await tx('readonly', (s) => s.getAllKeys());
        (ks || []).forEach((k) => String(k).startsWith(prefix) && out.add(k));
      } catch {
        /* ignore */
      }
    }
    return [...out];
  },
};

function revokeURL(key) {
  const u = urlCache.get(key);
  if (u) {
    URL.revokeObjectURL(u);
    urlCache.delete(key);
  }
}

/** Store a Blob and return its key. */
export async function saveBlob(key, blob) {
  revokeURL(key);
  return idb.set(key, blob);
}
export async function loadBlob(key) {
  return idb.get(key);
}
/** Object URL for a stored blob (cached; revoked on delete). */
export async function blobURL(key) {
  if (urlCache.has(key)) return urlCache.get(key);
  const b = await idb.get(key);
  if (!b) return null;
  const u = b instanceof Blob ? URL.createObjectURL(b) : String(b);
  urlCache.set(key, u);
  return u;
}

export const ls = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[storage] localStorage write failed', e);
      return false;
    }
  },
  del(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
