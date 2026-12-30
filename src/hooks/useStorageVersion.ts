import { useCallback, useEffect, useState } from 'react';

/**
 * Returns a number that goes up whenever one of the given localStorage keys changes in ANOTHER tab (the browser's `storage` event),
 * plus a `bump` function for changes made in this tab (the browser does not fire `storage` for those).
 * Components put the number in a useMemo dependency list so they recompute when the stored data changes.
 */
export function useStorageVersion(keys: readonly string[]): [number, () => void] {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const joined = keys.join('|');
  useEffect(() => {
    const wanted = joined.split('|').map((k) => `halfstub.${k}`);
    const onStorage = (e: StorageEvent) => { if (e.key === null || wanted.includes(e.key)) bump(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [joined, bump]);
  return [version, bump];
}
