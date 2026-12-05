import React, { Suspense, lazy, useLayoutEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import gsap from 'gsap';
import Navbar from './components/Navbar/index.jsx';
import Footer from './components/Footer/index.jsx';
import MobileNavigation from './components/MobileNavigation/index.jsx';
import Toast from './components/Toast/index.jsx';
import { useStore } from './hooks/useStore.js';
import { useIsMobile } from './hooks/useMedia.js';
import { t, useLang } from './i18n/index.js';

const Home = lazy(() => import('./pages/Home/index.jsx'));
const Explore = lazy(() => import('./pages/Explore/index.jsx'));
const CreateOutfit = lazy(() => import('./pages/CreateOutfit/index.jsx'));
const MyWardrobe = lazy(() => import('./pages/MyWardrobe/index.jsx'));
const Profile = lazy(() => import('./pages/Profile/index.jsx'));
const Find = lazy(() => import('./pages/Find/index.jsx'));
const Stylist = lazy(() => import('./pages/Stylist/index.jsx'));
const Calendar = lazy(() => import('./pages/Calendar/index.jsx'));

function PageFallback() {
  return (
    <div className="grid h-[60dvh] place-items-center">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-violet border-t-transparent" />
    </div>
  );
}

class RouteBoundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err) {
    console.error('[route]', err);
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h2 className="font-display text-xl font-bold">{t('Something went wrong on this page')}</h2>
        <p className="mt-2 text-sm text-muted">{String(this.state.err.message || this.state.err)}</p>
        <button className="btn-primary mt-5" onClick={() => this.setState({ err: null })}>
          {t('Try again')}
        </button>
      </div>
    );
  }
}

function Transition({ children }) {
  const ref = useRef(null);
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (!ref.current) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const t = gsap.fromTo(ref.current, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.38, ease: 'power2.out', clearProps: 'transform,opacity,visibility' });
    return () => t.kill();
  }, [pathname]);
  return (
    <div ref={ref} className="flex min-h-0 flex-1 flex-col">
      {children}
    </div>
  );
}

export default function App() {
  const lang = useLang();
  return <AppShell key={lang} />;
}

function AppShell() {
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  const warn = useStore((s) => s.storageWarning);
  const builder = pathname.startsWith('/create');
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <Navbar />
      {warn && (
        <div className="bg-amber-500/15 px-4 py-2 text-center text-xs text-amber-200">
          {t('Browser storage is full or blocked – your changes may not survive a reload. Export your data in Profile.')}
        </div>
      )}
      <main className="flex min-h-0 flex-1 flex-col" style={{ paddingBottom: isMobile && !builder ? 'calc(var(--tab-h) + var(--sab))' : 0 }}>
        <RouteBoundary>
          <Suspense fallback={<PageFallback />}>
            <Transition>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/explore" element={<Explore />} />
                <Route path="/create" element={<CreateOutfit />} />
                <Route path="/wardrobe" element={<MyWardrobe />} />
                <Route path="/saved" element={<Navigate to="/wardrobe" replace />} />
                <Route path="/find" element={<Find />} />
                <Route path="/stylist" element={<Stylist />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Transition>
          </Suspense>
        </RouteBoundary>
      </main>
      {!builder && <Footer />}
      {isMobile && !builder && <MobileNavigation />}
      <Toast />
    </div>
  );
}
