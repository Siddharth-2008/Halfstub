import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Catalog } from '../core/services/catalog';
import { loadCatalog } from '../core/services/api';
import { allEvents } from '../core/services/listings';
import { store } from '../core/services/storage';
import type { City, EventListing, UserRole } from '../core/types/domain';
import { isCity } from '../core/utils';
import { useStorageVersion } from '../hooks/useStorageVersion';

export interface Settings { city: City; role: UserRole }
const DEFAULTS: Settings = { city: 'Hyderabad', role: 'customer' };
const isRole = (v: unknown): v is UserRole => v === 'customer' || v === 'organizer' || v === 'admin';
const isSettings = (v: unknown): v is Settings => typeof v === 'object' && v !== null && isCity((v as Settings).city) && isRole((v as Settings).role);

type Load = { status: 'loading'; catalog: null; error: null } | { status: 'ready'; catalog: Catalog; error: null } | { status: 'error'; catalog: null; error: Error };

interface AppValue extends Settings {
  load: Load;
  events: EventListing[];                     // built-in events plus approved organizer listings
  setCity: (city: City) => void;
  setRole: (role: UserRole) => void;
  reload: () => void;
}
const AppContext = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppProvider>');
  return value;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => store.get<Settings>('settings', DEFAULTS, isSettings));
  const [load, setLoad] = useState<Load>({ status: 'loading', catalog: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const [listingsVersion] = useStorageVersion(['listings']);

  // Fetch every JSON file once. Changing `attempt` (the "Try again" button) runs this effect again.
  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading', catalog: null, error: null });
    loadCatalog(`${import.meta.env.BASE_URL}data/`)
      .then((catalog) => { if (!cancelled) setLoad({ status: 'ready', catalog, error: null }); })
      .catch((error: unknown) => { if (!cancelled) setLoad({ status: 'error', catalog: null, error: error instanceof Error ? error : new Error(String(error)) }); });
    return () => { cancelled = true; };                       // cleanup: ignore a result that arrives after we left
  }, [attempt]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((old) => { const next = { ...old, ...patch }; store.set('settings', next); return next; }), []);
  const setCity = useCallback((city: City) => update({ city }), [update]);
  const setRole = useCallback((role: UserRole) => update({ role }), [update]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const events = useMemo(() => (load.catalog ? allEvents(load.catalog) : []), [load.catalog, listingsVersion]);   // eslint-disable-line react-hooks/exhaustive-deps
  const value = useMemo<AppValue>(() => ({ ...settings, load, events, setCity, setRole, reload }), [settings, load, events, setCity, setRole, reload]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
