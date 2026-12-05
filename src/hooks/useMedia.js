import { useEffect, useState } from 'react';

/** Reactive media query. */
export function useMedia(query) {
  const get = () => (typeof matchMedia !== 'undefined' ? matchMedia(query).matches : false);
  const [v, setV] = useState(get);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setV(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return v;
}
/** < 1024px -> mobile layout (bottom sheet, bottom nav). */
export const useIsMobile = () => useMedia('(max-width: 1023px)');

export function useDebounced(value, ms = 150) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
