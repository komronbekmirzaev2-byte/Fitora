// Account + sync layer.  Without configuration FITORA runs fully local (localStorage + IndexedDB) – that is the default
// and the whole app works that way.  If VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set, sign-in and cloud sync via
// Supabase are enabled (see README for the one-table SQL).  Every call returns { ok, error? } and never throws.
import { idb } from '../Storage/index.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY_ = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloudConfigured = !!(URL_ && KEY_);
let client = null;

async function getClient() {
  if (!cloudConfigured) return null;
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL_, KEY_);
  }
  return client;
}

const wrap = async (fn) => {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
};

export const Database = {
  cloudConfigured,
  getUser: () =>
    wrap(async () => {
      const c = await getClient();
      if (!c) return { user: null };
      const { data, error } = await c.auth.getUser();
      if (error) return { user: null };
      return { user: data.user };
    }),
  signUp: (email, password) =>
    wrap(async () => {
      const c = await getClient();
      if (!c) throw new Error('Cloud sync is not configured');
      const { data, error } = await c.auth.signUp({ email, password });
      if (error) throw error;
      return { user: data.user };
    }),
  signIn: (email, password) =>
    wrap(async () => {
      const c = await getClient();
      if (!c) throw new Error('Cloud sync is not configured');
      const { data, error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return { user: data.user };
    }),
  signOut: () =>
    wrap(async () => {
      const c = await getClient();
      if (c) await c.auth.signOut();
      return {};
    }),

  /** Upload the portable part of the state (JSON) plus every uploaded photo that is not in the cloud yet. */
  push: (state) =>
    wrap(async () => {
      const c = await getClient();
      if (!c) throw new Error('Cloud sync is not configured');
      const { data: u } = await c.auth.getUser();
      if (!u.user) throw new Error('Sign in first');
      for (const it of state.wardrobe.filter((w) => w.kind === 'upload')) {
        const blob = await idb.get(`upload:${it.id}`);
        if (blob instanceof Blob) {
          const { error } = await c.storage.from('wardrobe').upload(`${u.user.id}/${it.id}.png`, blob, { upsert: true, contentType: 'image/png' });
          if (error) throw error;
        }
      }
      const { error } = await c.from('fitora_state').upsert({ user_id: u.user.id, data: state, updated_at: new Date().toISOString() });
      if (error) throw error;
      return { at: Date.now() };
    }),

  pull: () =>
    wrap(async () => {
      const c = await getClient();
      if (!c) throw new Error('Cloud sync is not configured');
      const { data: u } = await c.auth.getUser();
      if (!u.user) throw new Error('Sign in first');
      const { data, error } = await c.from('fitora_state').select('data').eq('user_id', u.user.id).maybeSingle();
      if (error) throw error;
      if (!data) return { state: null };
      for (const it of (data.data.wardrobe || []).filter((w) => w.kind === 'upload')) {
        const { data: blob } = await c.storage.from('wardrobe').download(`${u.user.id}/${it.id}.png`);
        if (blob) await idb.set(`upload:${it.id}`, blob);
      }
      return { state: data.data };
    }),
};
