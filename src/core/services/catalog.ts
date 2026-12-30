// The loaded catalogue plus the "type guards" that check raw JSON before we trust it.
// A type guard has the form  (value: unknown) => value is Something.  If it returns true, TypeScript narrows the type.
import type { DemoUser, EventListing, Movie, Review, Schedule, SeatLayout, Venue } from '../types/domain.js';

export interface Catalog {
  movies: Movie[]; events: EventListing[]; venues: Venue[]; layouts: SeatLayout[];
  schedule: Schedule; reviews: Review[]; users: DemoUser[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const arrayOf = <T>(guard: (v: unknown) => v is T) => (v: unknown): v is T[] => Array.isArray(v) && v.every(guard);

export const isMovie = (v: unknown): v is Movie =>
  isObj(v) && isStr(v.id) && isStr(v.title) && isStr(v.language) && arrayOf(isStr)(v.genres) && isNum(v.runtimeMinutes) && isNum(v.rating) && isStr(v.poster) && arrayOf(isStr)(v.cities);
export const isEvent = (v: unknown): v is EventListing =>
  isObj(v) && isStr(v.id) && isStr(v.title) && isStr(v.city) && isStr(v.start) && isNum(v.priceFrom) && (v.booking === 'tickets' || v.booking === 'seats');
export const isVenue = (v: unknown): v is Venue => isObj(v) && isStr(v.id) && isStr(v.name) && isStr(v.city) && isStr(v.kind);
export const isLayout = (v: unknown): v is SeatLayout => isObj(v) && isStr(v.id) && isObj(v.categories) && Array.isArray(v.rows) && v.rows.every((r) => isObj(r) && isStr(r.label) && isNum(r.seats));
export const isSchedule = (v: unknown): v is Schedule => isObj(v) && isObj(v.cinemas) && isObj(v.movies);
export const isReview = (v: unknown): v is Review => isObj(v) && isStr(v.id) && isStr(v.movieId) && isNum(v.rating) && isStr(v.body);
export const isUser = (v: unknown): v is DemoUser => isObj(v) && isStr(v.id) && isStr(v.name) && isStr(v.role);

export function isCatalogParts(v: Obj): v is Obj & Catalog {
  return arrayOf(isMovie)(v.movies) && arrayOf(isEvent)(v.events) && arrayOf(isVenue)(v.venues) && arrayOf(isLayout)(v.layouts)
    && isSchedule(v.schedule) && arrayOf(isReview)(v.reviews) && arrayOf(isUser)(v.users);
}

/* Handy lookups. They return undefined when nothing matches, and the caller must handle that. */
export const findMovie = (c: Catalog, id: string): Movie | undefined => c.movies.find((m) => m.id === id);
export const findEvent = (c: Catalog, id: string): EventListing | undefined => c.events.find((e) => e.id === id);
export const findVenue = (c: Catalog, id: string): Venue | undefined => c.venues.find((v) => v.id === id);
export const findLayout = (c: Catalog, id: string): SeatLayout | undefined => c.layouts.find((l) => l.id === id);
