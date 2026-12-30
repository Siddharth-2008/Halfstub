// Show identity. A show id is built from its parts, for example:
//   sh~mv-night-mail~vn-kanaka~2026-12-12~1930~2   (movie ~ cinema ~ date ~ time ~ screen)
// so no huge table of shows is needed: the id itself says what the show is, and we check it against the schedule.
import type { Catalog } from './catalog.js';
import { findEvent, findMovie } from './catalog.js';
import type { Showtime, Venue } from '../types/domain.js';
import { dateKey } from '../utils.js';

const SEP = '~';
export interface ShowParts { subjectId: string; venueId: string; date: string; time: string; screen: number }

export const makeShowId = (p: ShowParts): string => ['sh', p.subjectId, p.venueId, p.date, p.time, String(p.screen)].join(SEP);

export function parseShowId(id: string): ShowParts | null {
  const parts = id.split(SEP);
  if (parts.length !== 6 || parts[0] !== 'sh') return null;
  const [, subjectId = '', venueId = '', date = '', time = '', screen = ''] = parts;
  if (!subjectId || !venueId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}$/.test(time) || !/^\d+$/.test(screen)) return null;
  return { subjectId, venueId, date, time, screen: Number(screen) };
}

const EVENING_SURCHARGE = 20;                                        // evening shows (6 pm onwards) cost ₹20 more per seat
const surchargeFor = (time: string): number => (Number(time) >= 1800 ? EVENING_SURCHARGE : 0);
const toIso = (date: string, time: string): string => `${date}T${time.slice(0, 2)}:${time.slice(2)}:00+05:30`;

/** Turn an id into a full Showtime, or null if it does not match the schedule (so made-up ids are rejected). */
export function resolveShow(catalog: Catalog, id: string): Showtime | null {
  const p = parseShowId(id);
  if (!p) return null;

  if (p.subjectId.startsWith('mv-')) {
    const movie = findMovie(catalog, p.subjectId);
    const slots = catalog.schedule.movies[p.subjectId]?.[p.venueId];
    const layoutId = catalog.schedule.cinemas[p.venueId]?.screens[String(p.screen)];
    const slot = `${p.time.slice(0, 2)}:${p.time.slice(2)}@${p.screen}`;
    if (!movie || !slots?.includes(slot) || !layoutId || p.date < movie.releaseDate) return null;
    return { id, kind: 'movie', subjectId: movie.id, venueId: p.venueId, screen: p.screen, layoutId, startsAt: toIso(p.date, p.time), surcharge: surchargeFor(p.time) };
  }

  const event = findEvent(catalog, p.subjectId);
  if (!event || event.booking !== 'seats' || !event.layoutId || event.venueId !== p.venueId) return null;
  const hhmm = new Date(event.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).replace(':', '');
  if (dateKey(event.start) !== p.date || hhmm !== p.time) return null;
  return { id, kind: 'event', subjectId: event.id, venueId: event.venueId, screen: 1, layoutId: event.layoutId, startsAt: event.start, surcharge: 0 };
}

export function eventShowId(event: { id: string; venueId: string; start: string }): string {
  const hhmm = new Date(event.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).replace(':', '');
  return makeShowId({ subjectId: event.id, venueId: event.venueId, date: dateKey(event.start), time: hhmm, screen: 1 });
}

/** The next `count` calendar dates (IST), starting from today. */
export function nextDates(nowMs: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => new Date(nowMs + 5.5 * 3600_000 + i * 86_400_000).toISOString().slice(0, 10));
}

export interface ShowGroup { venue: Venue; shows: Showtime[] }

/** All shows of one movie in one city on one date, grouped by cinema. */
export function showsForMovie(catalog: Catalog, movieId: string, city: string, date: string): ShowGroup[] {
  const perCinema = catalog.schedule.movies[movieId] ?? {};
  return Object.entries(perCinema)
    .map(([venueId, slots]) => {
      const venue = catalog.venues.find((v) => v.id === venueId);
      if (!venue || venue.city !== city) return null;
      const shows = slots
        .map((slot) => { const [t = '', s = '1'] = slot.split('@'); return resolveShow(catalog, makeShowId({ subjectId: movieId, venueId, date, time: t.replace(':', ''), screen: Number(s) })); })
        .filter((s): s is Showtime => s !== null)                    // a type guard in filter() narrows (Showtime | null)[] to Showtime[]
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      return shows.length ? { venue, shows } : null;
    })
    .filter((g): g is ShowGroup => g !== null);
}

export const hasStarted = (show: Showtime, nowMs: number): boolean => Date.parse(show.startsAt) <= nowMs;

/* ---------- what the interface needs to describe a show ---------- */
import type { BookingSnapshot } from '../types/domain.js';
import { findVenue } from './catalog.js';

export interface ShowInfo { title: string; venue: Venue; backHref: string; snapshot: BookingSnapshot }

export function describeShow(catalog: Catalog, show: Showtime): ShowInfo | null {
  const venue = findVenue(catalog, show.venueId);
  if (!venue) return null;
  if (show.kind === 'movie') {
    const movie = findMovie(catalog, show.subjectId);
    if (!movie) return null;
    return { title: movie.title, venue, backHref: `movie.html?id=${encodeURIComponent(movie.id)}`,
      snapshot: { kind: 'movie', title: movie.title, venueName: venue.name, city: venue.city, startsAt: show.startsAt, screenLabel: `Screen ${show.screen}`, image: movie.poster, imageAlt: movie.posterAlt } };
  }
  const event = findEvent(catalog, show.subjectId);
  if (!event) return null;
  return { title: event.title, venue, backHref: `event.html?id=${encodeURIComponent(event.id)}`,
    snapshot: { kind: 'event', title: event.title, venueName: venue.name, city: venue.city, startsAt: show.startsAt, screenLabel: 'Reserved seating', image: event.image, imageAlt: event.imageAlt } };
}
