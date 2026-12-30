import { useCallback, useEffect, useState } from 'react';
import { store } from '../core/services/storage';

/** Like useState, but the value is remembered in localStorage (and follows changes made in other tabs). */
export function useStoredState<T>(key: string, fallback: T, guard?: (v: unknown) => v is T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => store.get<T>(key, fallback, guard));
  const set = useCallback((next: T) => { setValue(next); store.set(key, next); }, [key]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === `halfstub.${key}`) setValue(store.get<T>(key, fallback, guard)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);                                                    // eslint-disable-line react-hooks/exhaustive-deps
  return [value, set];
}
