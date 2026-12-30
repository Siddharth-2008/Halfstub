// Searching, filtering and sorting. Every function here is pure: it never changes its input, it returns a new array.
import type { City, EventListing, Movie } from '../types/domain.js';
import { isCity } from '../utils.js';

const includesText = (haystack: readonly string[], needle: string): boolean => haystack.some((h) => h.toLowerCase().includes(needle));

/* ---------- movies ---------- */
export type MovieSort = 'popular' | 'newest' | 'title' | 'price' | 'runtime';
export interface MovieCriteria { q: string; genre: string; language: string; city: City | ''; status: 'all' | 'now-showing' | 'upcoming'; maxPrice: number | null; sort: MovieSort }
export const defaultMovieCriteria: MovieCriteria = { q: '', genre: '', language: '', city: '', status: 'all', maxPrice: null, sort: 'popular' };

const movieComparators: Record<MovieSort, (a: Movie, b: Movie) => number> = {      // a lookup table of functions
  popular: (a, b) => b.rating - a.rating || a.title.localeCompare(b.title),
  newest: (a, b) => b.releaseDate.localeCompare(a.releaseDate),
  title: (a, b) => a.title.localeCompare(b.title),
  price: (a, b) => a.priceFrom - b.priceFrom,
  runtime: (a, b) => a.runtimeMinutes - b.runtimeMinutes,
};

export function filterMovies(movies: readonly Movie[], c: MovieCriteria): Movie[] {
  const q = c.q.trim().toLowerCase();
  return movies
    .filter((m) => !q || includesText([m.title, m.director, ...m.cast, ...m.genres, m.language], q))
    .filter((m) => !c.genre || m.genres.includes(c.genre))
    .filter((m) => !c.language || m.language === c.language)
    .filter((m) => !c.city || m.cities.includes(c.city))
    .filter((m) => c.status === 'all' || m.status === c.status)
    .filter((m) => c.maxPrice === null || m.priceFrom <= c.maxPrice)
    .sort(movieComparators[c.sort]);                                 // safe: filter() already returned a fresh array
}

/* ---------- events ---------- */
export type EventSort = 'soonest' | 'price' | 'title';
export interface EventCriteria { q: string; category: string; type: string; city: City | ''; maxPrice: number | null; booking: 'any' | 'seats' | 'tickets'; from: string; to: string; sort: EventSort }
export const defaultEventCriteria: EventCriteria = { q: '', category: '', type: '', city: '', maxPrice: null, booking: 'any', from: '', to: '', sort: 'soonest' };

const eventComparators: Record<EventSort, (a: EventListing, b: EventListing) => number> = {
  soonest: (a, b) => a.start.localeCompare(b.start),
  price: (a, b) => a.priceFrom - b.priceFrom,
  title: (a, b) => a.title.localeCompare(b.title),
};

export function filterEvents(events: readonly EventListing[], c: EventCriteria): EventListing[] {
  const q = c.q.trim().toLowerCase();
  return events
    .filter((e) => !q || includesText([e.title, e.category, e.type, e.organizer, e.city, e.summary], q))
    .filter((e) => !c.category || e.category === c.category)
    .filter((e) => !c.type || e.type === c.type)
    .filter((e) => !c.city || e.city === c.city)
    .filter((e) => c.maxPrice === null || e.priceFrom <= c.maxPrice)
    .filter((e) => c.booking === 'any' || e.booking === c.booking)
    .filter((e) => !c.from || e.start.slice(0, 10) >= c.from)
    .filter((e) => !c.to || e.start.slice(0, 10) <= c.to)
    .sort(eventComparators[c.sort]);
}

/* ---------- reading criteria from the page address (so a filtered view can be bookmarked and shared) ---------- */
const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
const numberOrNull = (value: string | null): number | null => { const n = Number(value); return value && Number.isFinite(n) && n > 0 ? n : null; };

export function movieCriteriaFrom(params: URLSearchParams): MovieCriteria {
  const city = params.get('city');
  return {
    q: params.get('q') ?? '', genre: params.get('genre') ?? '', language: params.get('language') ?? '', city: isCity(city) ? city : '',
    status: pick(params.get('status'), ['all', 'now-showing', 'upcoming'] as const, 'all'), maxPrice: numberOrNull(params.get('max')),
    sort: pick(params.get('sort'), ['popular', 'newest', 'title', 'price', 'runtime'] as const, 'popular'),
  };
}
export function eventCriteriaFrom(params: URLSearchParams): EventCriteria {
  const city = params.get('city');
  return {
    q: params.get('q') ?? '', category: params.get('category') ?? '', type: params.get('type') ?? '', city: isCity(city) ? city : '', maxPrice: numberOrNull(params.get('max')),
    booking: pick(params.get('booking'), ['any', 'seats', 'tickets'] as const, 'any'), from: params.get('from') ?? '', to: params.get('to') ?? '',
    sort: pick(params.get('sort'), ['soonest', 'price', 'title'] as const, 'soonest'),
  };
}
