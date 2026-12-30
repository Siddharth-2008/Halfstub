// Loading HALFSTUB's data with Fetch.
// The flow for every file is:  fetch -> check the HTTP status -> response.json() -> check the shape.
// Each step can fail in a different way, so each failure gets its own error "kind" for the UI to explain.
import type { Catalog } from './catalog.js';
import { isCatalogParts } from './catalog.js';

export type LoadErrorKind = 'network' | 'http' | 'parse' | 'shape' | 'empty';

export class DataLoadError extends Error {
  constructor(readonly kind: LoadErrorKind, message: string, readonly url: string, readonly status?: number) {
    super(message);
    this.name = 'DataLoadError';
  }
}

export type Fetcher = (input: string) => Promise<Response>;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** For demos and tests: adding ?delay=800 to the page address slows every request so loading states are visible. */
function artificialDelay(): number {
  if (typeof location === 'undefined') return 0;
  const n = Number(new URLSearchParams(location.search).get('delay'));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 5000) : 0;
}

/**
 * Load one JSON file and prove it has the shape we expect.
 * `guard` is a "type guard": a function that returns true only when the data really is a T.
 */
export async function loadJson<T>(url: string, guard: (value: unknown) => value is T, fetcher: Fetcher = (u) => fetch(u)): Promise<T> {
  const wait = artificialDelay();
  if (wait) await sleep(wait);

  let response: Response;
  try {
    response = await fetcher(url);                                   // fails only when the request cannot be made at all
  } catch {
    throw new DataLoadError('network', `Could not reach ${url}. Check that the site is served over HTTP.`, url);
  }
  if (!response.ok) throw new DataLoadError('http', `${url} answered with HTTP ${response.status}.`, url, response.status);

  let data: unknown;
  try {
    data = await response.json();                                    // fails when the text is not valid JSON
  } catch {
    throw new DataLoadError('parse', `${url} is not valid JSON.`, url, response.status);
  }
  if (!guard(data)) throw new DataLoadError('shape', `${url} parsed, but its contents are not what HALFSTUB expects.`, url, response.status);
  return data;
}

let catalogPromise: Promise<Catalog> | undefined;

/** Load every data file at once with Promise.all. The result is cached, so each page asks only once. */
export function loadCatalog(base = 'data/', fetcher?: Fetcher): Promise<Catalog> {
  if (fetcher) return fetchCatalog(base, fetcher);                   // tests pass their own fetcher and skip the cache
  catalogPromise ??= fetchCatalog(base, undefined).catch((error: unknown) => { catalogPromise = undefined; throw error; });
  return catalogPromise;
}

async function fetchCatalog(base: string, fetcher?: Fetcher): Promise<Catalog> {
  const names = ['movies', 'events', 'venues', 'layouts', 'schedules', 'reviews', 'users'] as const;
  const [movies, events, venues, layouts, schedule, reviews, users] = await Promise.all(
    names.map((name) => loadJson<unknown>(`${base}${name}.json`, (v): v is unknown => v !== undefined, fetcher)),
  );
  const parts = { movies, events, venues, layouts, schedule, reviews, users };
  if (!isCatalogParts(parts)) throw new DataLoadError('shape', 'The data files loaded, but their contents do not match the expected types.', base);
  if (parts.movies.length === 0 && parts.events.length === 0) throw new DataLoadError('empty', 'The catalogue is empty.', base);
  return parts;
}
