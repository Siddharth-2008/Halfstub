// A small, typed wrapper around localStorage.
// Why a wrapper? localStorage can be missing (private mode, tests), full, or contain text that is not valid JSON.
// This class handles all of that in one place, so the rest of the app can stay simple.
export interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

class MemoryStore implements KeyValueStore {                       // fallback used when localStorage is unavailable
  private data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

function pickBackend(kind: 'local' | 'session'): KeyValueStore {
  try {
    const s = kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
    s.setItem('halfstub.probe', '1'); s.removeItem('halfstub.probe');
    return s;
  } catch { return new MemoryStore(); }
}

export class Store {
  constructor(private readonly backend: KeyValueStore = pickBackend('local'), private readonly prefix = 'halfstub.') {}

  /** Read a value. If it is missing, not valid JSON, or fails the guard, return the fallback instead of crashing. */
  get<T>(key: string, fallback: T, guard?: (v: unknown) => v is T): T {
    const raw = this.backend.getItem(this.prefix + key);
    if (raw === null) return fallback;
    try {
      const parsed: unknown = JSON.parse(raw);
      return guard && !guard(parsed) ? fallback : (parsed as T);
    } catch { return fallback; }
  }
  /** Write a value. Returns false if the browser refused (for example, storage is full). */
  set<T>(key: string, value: T): boolean {
    try { this.backend.setItem(this.prefix + key, JSON.stringify(value)); return true; } catch { return false; }
  }
  remove(key: string): void { this.backend.removeItem(this.prefix + key); }
}

export const store = new Store();                                  // shared across tabs of the same browser
export const tabStore = new Store(pickBackend('session'));         // private to this tab (used for the tab id)

export function tabId(): string {
  let id = tabStore.get<string>('tab', '');
  if (!id) { id = 't' + Math.random().toString(36).slice(2, 8); tabStore.set('tab', id); }
  return id;
}

/** "Demo clock": tests can pin the current time. Normal use returns the real time. */
export function now(): number {
  const pinned = store.get<number>('demoNow', 0, (v): v is number => typeof v === 'number');
  return pinned > 0 ? pinned : Date.now();
}
