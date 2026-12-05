import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { t, useLang, setLang, LANGS } from '../../i18n/index.js';

export const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/explore', label: 'Explore' },
  { to: '/create', label: 'Create Outfit' },
  { to: '/wardrobe', label: 'My Wardrobe' },
  { to: '/stylist', label: 'AI Stylist' },
  { to: '/find', label: 'Find clothes' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/profile', label: 'Profile' },
];

export function LangSwitch() {
  const lang = useLang();
  return (
    <div className="flex items-center rounded-lg border border-white/10 p-0.5" role="group" aria-label={t('Language')}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`rounded-md px-2.5 py-1 text-xs font-bold tracking-wide transition ${lang === l ? 'bg-violet text-bg' : 'text-muted hover:text-ink'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function Logo({ size = 'md' }) {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label={t('FITORA home')}>
      <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: 'linear-gradient(135deg,#A78BFA,#79D6FF)' }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="#101114">
          <path d="M2 1h12v3.2H5.4v2.5h6.4v3.2H5.4V15H2z" />
        </svg>
      </span>
      <span className={`font-display font-extrabold tracking-[.18em] ${size === 'lg' ? 'text-xl' : 'text-[15px]'}`}>{t('FITORA')}</span>
    </Link>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-bg/85 backdrop-blur-xl pt-safe">
      <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between px-4 lg:px-8" style={{ paddingLeft: 'max(1rem, var(--sal))', paddingRight: 'max(1rem, var(--sar))' }}>
        <Logo />
        <nav className="hidden items-center gap-1 xl:flex" aria-label={t('Main')}>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-white/10 text-ink' : 'text-muted hover:text-ink'}`}
            >
              {t(n.label)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
        <LangSwitch />
        <button className="btn-icon xl:hidden" aria-label={open ? t('Close menu') : t('Open menu')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-white/5 bg-bg px-4 pb-4 pt-2 xl:hidden" aria-label={t('Mobile menu')}>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `block rounded-xl px-3 py-3 text-[15px] font-medium ${isActive ? 'bg-white/10 text-ink' : 'text-muted'}`}
            >
              {t(n.label)}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
