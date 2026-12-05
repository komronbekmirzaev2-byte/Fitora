import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Compass, Shirt, Archive, Sparkles, Search } from 'lucide-react';
import { t } from '../../i18n/index.js';

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/create', label: 'Create', icon: Shirt },
  { to: '/wardrobe', label: 'Wardrobe', icon: Archive },
  { to: '/stylist', label: 'Stylist', icon: Sparkles },
  { to: '/find', label: 'Find', icon: Search },
];

export default function MobileNavigation() {
  return (
    <nav
      aria-label={t('Tabs')}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/5 bg-bg/92 backdrop-blur-xl"
      style={{ paddingBottom: 'var(--sab)', paddingLeft: 'var(--sal)', paddingRight: 'var(--sar)' }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-6" style={{ height: 'var(--tab-h)' }}>
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="min-w-0">
            <NavLink to={to} end={end} className={({ isActive }) => `flex h-full flex-col items-center justify-center gap-0.5 transition ${isActive ? 'text-violet' : 'text-muted'}`}>
              <Icon size={20} strokeWidth={1.9} />
              <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">{t(label)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
