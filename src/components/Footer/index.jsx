import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../Navbar/index.jsx';
import { t } from '../../i18n/index.js';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-white/5 bg-panel/60">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div>
          <Logo />
          <p className="mt-2 text-xs font-semibold tracking-[.2em] text-muted">{t('YOUR STYLE. YOUR RULES.')}</p>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted" aria-label={t('Footer')}>
          <Link to="/explore" className="hover:text-ink">{t('Explore')}</Link>
          <Link to="/create" className="hover:text-ink">{t('Create Outfit')}</Link>
          <Link to="/wardrobe" className="hover:text-ink">{t('My Wardrobe')}</Link>
          <Link to="/stylist" className="hover:text-ink">{t('AI Stylist')}</Link>
          <Link to="/find" className="hover:text-ink">{t('Find clothes')}</Link>
          <Link to="/calendar" className="hover:text-ink">{t('Calendar')}</Link>
          <Link to="/profile" className="hover:text-ink">{t('Profile')}</Link>
        </nav>
        <p className="text-xs text-muted">© {new Date().getFullYear()} FITORA · {t('All 3D is generated procedurally in your browser.')}</p>
      </div>
    </footer>
  );
}
