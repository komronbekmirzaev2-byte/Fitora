import React, { useRef, useState } from 'react';
import { Download, Upload, Trash2, Cloud, LogIn } from 'lucide-react';
import { useStore, exportableState } from '../../hooks/useStore.js';
import { Database, cloudConfigured } from '../../services/Database/index.js';
import { t } from '../../i18n/index.js';

export default function Profile() {
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const saved = useStore((s) => s.saved.length);
  const wardrobe = useStore((s) => s.wardrobe.length);
  const favs = useStore((s) => s.favourites.length);
  const importState = useStore((s) => s.importState);
  const resetAll = useStore((s) => s.resetAll);
  const toast = useStore((s) => s.toast);
  const file = useRef(null);
  const [cloud, setCloud] = useState({ email: '', password: '', user: null, busy: false });
  const [confirm, setConfirm] = useState(false);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(exportableState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fitora-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importJSON = async (f) => {
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object' || !data.avatar) throw new Error(t('This file is not a FITORA backup.'));
      importState(data);
      toast('Backup restored (uploaded photos are not part of the JSON backup)', 'success');
    } catch (e) {
      toast(e.message || t('Could not read backup'), 'error');
    }
  };
  const run = async (fn, ok) => {
    setCloud((c) => ({ ...c, busy: true }));
    const r = await fn();
    setCloud((c) => ({ ...c, busy: false, user: r.user ?? c.user }));
    toast(r.ok ? ok : r.error, r.ok ? 'success' : 'error');
    return r;
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 pb-10 pt-6">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('Profile')}</h1>

      <section className="panel p-5">
        <div className="mb-4 flex items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-2xl font-display text-2xl font-extrabold text-bg" style={{ background: 'linear-gradient(135deg,#A78BFA,#79D6FF)' }}>
            {(profile.name || 'G').trim().charAt(0).toUpperCase()}
          </div>
          <div className="grid flex-1 grid-cols-3 gap-2 text-center">
            {[[t('Outfits'), saved], [t('Wardrobe'), wardrobe], [t('Favourites'), favs]].map(([l, n]) => (
              <div key={l} className="rounded-xl bg-white/5 py-2"><div className="font-display text-xl font-bold">{n}</div><div className="text-[11px] text-muted">{l}</div></div>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="pn">{t('Name')}</label><input id="pn" className="field" maxLength={40} value={profile.name} onChange={(e) => setProfile({ name: e.target.value })} /></div>
          <div><label className="label" htmlFor="ph">{t('Handle')}</label><input id="ph" className="field" maxLength={30} placeholder={t('@yourname')} value={profile.handle} onChange={(e) => setProfile({ handle: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="pb">{t('About')}</label><textarea id="pb" className="field !py-3" rows={3} maxLength={200} value={profile.bio} onChange={(e) => setProfile({ bio: e.target.value })} /></div>
        </div>
        <p className="mt-2 text-xs text-muted">{t('Profile data is saved in this browser automatically.')}</p>
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 font-display text-lg font-bold">{t('Display')}</h2>
        <label className="label" htmlFor="q">{t('3D quality')}</label>
        <select id="q" className="field" value={settings.quality} onChange={(e) => setSettings({ quality: e.target.value })}>
          <option value="auto">{t('Auto (recommended)')}</option>
          <option value="high">{t('High')}</option>
          <option value="medium">{t('Medium')}</option>
          <option value="low">{t('Low (best for weak phones)')}</option>
        </select>
        <p className="mt-2 text-xs text-muted">{t('Lowers geometry detail, texture size and pixel ratio. Applies on the next rebuild of the figure.')}</p>
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold"><Cloud size={18} /> {t('Account & cloud sync')}</h2>
        {!cloudConfigured ? (
          <p className="text-sm text-muted">{t('Cloud sync is optional and not configured in this build, so FITORA stores everything locally on this device (localStorage + IndexedDB). To enable accounts, set')} <code className="rounded bg-white/10 px-1">VITE_SUPABASE_URL</code> {t('and')} <code className="rounded bg-white/10 px-1">VITE_SUPABASE_ANON_KEY</code> (see README).</p>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="field" type="email" placeholder={t('Email')} autoComplete="email" value={cloud.email} onChange={(e) => setCloud({ ...cloud, email: e.target.value })} />
              <input className="field" type="password" placeholder={t('Password')} autoComplete="current-password" value={cloud.password} onChange={(e) => setCloud({ ...cloud, password: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={cloud.busy} onClick={() => run(() => Database.signIn(cloud.email, cloud.password), t('Signed in'))}><LogIn size={16} /> {t('Sign in')}</button>
              <button className="btn-ghost" disabled={cloud.busy} onClick={() => run(() => Database.signUp(cloud.email, cloud.password), t('Check your email to confirm'))}>{t('Create account')}</button>
              <button className="btn-ghost" disabled={cloud.busy} onClick={() => run(() => Database.push(exportableState()), t('Synced to the cloud'))}>{t('Upload to cloud')}</button>
              <button className="btn-ghost" disabled={cloud.busy} onClick={async () => { const r = await run(() => Database.pull(), t('Downloaded from the cloud')); if (r.ok && r.state) importState(r.state); }}>{t('Download from cloud')}</button>
              <button className="btn-ghost" onClick={() => run(() => Database.signOut(), t('Signed out'))}>{t('Sign out')}</button>
            </div>
          </div>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 font-display text-lg font-bold">{t('Your data')}</h2>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={exportJSON}><Download size={16} /> {t('Export backup (JSON)')}</button>
          <button className="btn-ghost" onClick={() => file.current.click()}><Upload size={16} /> {t('Import backup')}</button>
          <input ref={file} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => e.target.files[0] && importJSON(e.target.files[0])} />
          {confirm ? (
            <button className="btn border border-red-400/40 bg-red-500/20 text-red-100" onClick={resetAll}>{t('Really erase everything?')}</button>
          ) : (
            <button className="btn-ghost text-red-300" onClick={() => (setConfirm(true), setTimeout(() => setConfirm(false), 4000))}><Trash2 size={16} /> {t('Erase all local data')}</button>
          )}
        </div>
      </section>
    </div>
  );
}
