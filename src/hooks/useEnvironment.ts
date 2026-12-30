import { useEffect, useState, useSyncExternalStore } from 'react';

/** Subscribe to a CSS media query, for example useMediaQuery('(max-width: 48rem)'). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => { const m = window.matchMedia(query); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export const useReducedMotion = (): boolean => useMediaQuery('(prefers-reduced-motion: reduce)');

/** True when this browser can create a WebGL context, which the 3D auditorium needs. Checked once, before the first render. */
export function useWebGL(): boolean {
  const [ok] = useState(() => {
    try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') ?? c.getContext('webgl')); } catch { return false; }
  });
  return ok;
}

export function useDocumentTitle(title: string): void {
  useEffect(() => { document.title = `${title} | Halfstub`; }, [title]);
}
