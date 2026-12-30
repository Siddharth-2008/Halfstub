// Seat recommendations. This is a RULE-BASED system: a few clear rules, each giving a score between 0 and 1.
// There is no artificial intelligence and no network call. Anyone can read the rules and predict the result.
//
//   1. Centre score: seats nearer the middle of their row score higher.
//   2. Row score:    seats near the "ideal distance back" score higher. The ideal depends on the preference.
//   3. Together:     a group must be next to each other in one row, with no aisle and no taken seat between them.
//   4. Filters:      a price cap and an optional category can remove seats before scoring.
import type { Seat, SeatFocus, SeatView } from '../types/domain.js';
import { inr, plural } from '../utils.js';

export interface SeatPrefs {
  count: number;
  focus: SeatFocus;
  together: boolean;
  maxPrice?: number;          // optional: no cap when undefined
  category?: string;          // optional: any category when undefined
}

export interface Suggestion { seatIds: string[]; score: number; total: number; summary: string; reasons: string[] }

/** 1.0 at the middle of the row, 0.0 at the very edge. */
export function centreScore(seat: Seat): number {
  const [i, n] = seat.position;
  const mid = (n - 1) / 2;
  return mid === 0 ? 1 : 1 - Math.abs(i - mid) / mid;
}

const IDEAL_DEPTH: Record<SeatFocus, number> = { centre: 0.55, balanced: 0.55, front: 0.2, back: 0.85 };   // 0 = first row, 1 = last row
export const depthOf = (seat: Seat): number => (seat.rowCount > 1 ? seat.rowIndex / (seat.rowCount - 1) : 0.5);

export function rowScore(seat: Seat, focus: SeatFocus): number {
  return 1 - Math.min(1, Math.abs(depthOf(seat) - IDEAL_DEPTH[focus]) / 0.5);
}

export function seatScore(seat: Seat, focus: SeatFocus): number {
  const centreWeight = focus === 'centre' ? 0.8 : 0.6;
  return centreWeight * centreScore(seat) + (1 - centreWeight) * rowScore(seat, focus);
}

/** A seat can be suggested when it is free (or already chosen by this customer), regular, and passes the filters. */
function eligible(seat: SeatView, prefs: SeatPrefs): boolean {
  const free = seat.status === 'available' || seat.status === 'selected';
  return free && seat.kind === 'standard'                            // wheelchair spaces are kept for people who need them
    && (prefs.maxPrice === undefined || seat.price <= prefs.maxPrice)
    && (prefs.category === undefined || seat.category === prefs.category);
}

/** Split one row into runs of eligible seats that touch each other and sit in the same block (no aisle inside a run). */
export function runsInRow(row: readonly SeatView[], prefs: SeatPrefs): SeatView[][] {
  const runs: SeatView[][] = [];
  let current: SeatView[] = [];
  for (const seat of row) {
    const last = current[current.length - 1];
    if (eligible(seat, prefs) && (!last || (seat.block === last.block && seat.number === last.number + 1))) current.push(seat);
    else { if (current.length) runs.push(current); current = eligible(seat, prefs) ? [seat] : []; }
  }
  if (current.length) runs.push(current);
  return runs;
}

export const rowWord = (depth: number): string =>
  depth < 0.25 ? 'front rows, close to the screen' : depth < 0.45 ? 'front-middle rows' : depth <= 0.7 ? 'middle rows' : 'back rows, with the whole screen in view';

export function centreWord(offset: number): string {
  const size = Math.abs(offset);
  if (size <= 0.75) return 'right at the centre of the hall';
  return `about ${plural(Math.round(size), 'seat')} ${offset < 0 ? 'left' : 'right'} of centre`;
}

function describe(group: readonly Seat[], focus: SeatFocus, score: number): Pick<Suggestion, 'summary' | 'reasons'> {
  const first = group[0] as Seat;
  const depth = depthOf(first);
  const offset = group.reduce((sum, s) => sum + (s.position[0] - (s.position[1] - 1) / 2), 0) / group.length;
  const quality = score > 0.8 ? 'Excellent' : score > 0.6 ? 'Good' : 'Decent';
  const lead = focus === 'front' ? `${quality} close view` : focus === 'back' ? `${quality} full-screen view` : `${quality} central view`;
  const reasons = [`Row ${first.row} is in the ${rowWord(depth)}.`, `These seats are ${centreWord(offset)}.`];
  return { summary: `${lead}: ${rowWord(depth).split(',')[0]}, ${centreWord(offset)}.`, reasons };
}

const range = (group: readonly Seat[]): string => (group.length === 1 ? `seat ${(group[0] as Seat).number}` : `seats ${(group[0] as Seat).number}–${(group[group.length - 1] as Seat).number}`);

/**
 * Find up to `limit` good places to sit. Higher-order functions do the work:
 * flatMap builds every possible group, map scores them, filter removes overlaps, sort ranks them.
 */
export function suggestSeats(views: readonly (readonly SeatView[])[], prefs: SeatPrefs, limit = 3): Suggestion[] {
  const count = Math.max(1, prefs.count);

  if (!prefs.together || count === 1) {
    const best = views.flat().filter((s) => eligible(s, prefs)).sort((a, b) => seatScore(b, prefs.focus) - seatScore(a, prefs.focus)).slice(0, count);
    if (best.length < count) return [];
    const score = best.reduce((sum, s) => sum + seatScore(s, prefs.focus), 0) / best.length;
    const ordered = [...best].sort((a, b) => a.rowIndex - b.rowIndex || a.number - b.number);
    const text = describe(ordered, prefs.focus, score);
    return [{ seatIds: ordered.map((s) => s.id), score, total: ordered.reduce((t, s) => t + s.price, 0),
      summary: count === 1 ? text.summary : `The ${count} best free seats. They may not be next to each other.`, reasons: count === 1 ? text.reasons : ['Chosen one by one, so they can be in different rows.'] }];
  }

  const candidates = views.flatMap((row) => runsInRow(row, prefs)).flatMap((run) =>
    Array.from({ length: run.length - count + 1 }, (_, start) => run.slice(start, start + count)));   // every window of `count` seats
  const scored = candidates
    .map((group) => ({ group, score: group.reduce((sum, s) => sum + seatScore(s, prefs.focus), 0) / group.length }))
    .sort((a, b) => b.score - a.score);

  const chosen: typeof scored = [];
  for (const option of scored) {                                       // keep the best groups, but skip ones that reuse the same seats
    const overlaps = chosen.some((c) => c.group.some((s) => option.group.some((t) => t.id === s.id)));
    if (!overlaps) chosen.push(option);
    if (chosen.length === limit) break;
  }
  return chosen.map(({ group, score }) => {
    const total = group.reduce((t, s) => t + s.price, 0);
    const text = describe(group, prefs.focus, score);
    const each = new Set(group.map((s) => s.price));
    const price = each.size === 1 ? `${inr(group[0]?.price ?? 0)} each` : `${inr(total)} in total`;
    return { seatIds: group.map((s) => s.id), score, total, summary: text.summary, reasons: [...text.reasons, `Row ${(group[0] as Seat).row}, ${range(group)}, ${price}.`] };
  });
}

/** When nothing is found, say why and what to try. */
export function explainNoResult(prefs: SeatPrefs): string {
  const tips: string[] = [];
  if (prefs.maxPrice !== undefined) tips.push('raise the price limit');
  if (prefs.category !== undefined) tips.push('allow any category');
  if (prefs.together && prefs.count > 1) tips.push('turn off "together" or ask for fewer seats');
  const tail = tips.length ? ` Try to ${tips.join(', or ')}.` : '';
  return `No ${plural(prefs.count, 'seat')} ${prefs.together && prefs.count > 1 ? 'together ' : ''}are free with these choices.${tail}`;
}

/* ---------- which events to show on the home page ---------- */
import type { Booking, City, EventListing, Movie } from '../types/domain.js';

export interface EventPick { event: EventListing; score: number; reason: string }

/**
 * Rule-based event picks. Points: +3 in your city, +2 matches the genre of a film you booked, +1 happening within 30 days.
 * The reason shown to the customer is simply the highest-scoring rule that applied.
 */
export function recommendEvents(events: readonly EventListing[], bookings: readonly Booking[], movies: readonly Movie[], city: City, nowMs: number, limit = 3): EventPick[] {
  const bookedGenres = new Set(bookings.filter((b) => b.snapshot.kind === 'movie').flatMap((b) => movies.find((m) => m.title === b.snapshot.title)?.genres ?? []).map((g) => g.toLowerCase()));
  return events
    .filter((e) => Date.parse(e.end) > nowMs)
    .map((event): EventPick => {
      const inCity = event.city === city;
      const taste = bookedGenres.has(event.category.toLowerCase());
      const soon = Date.parse(event.start) - nowMs < 30 * 86_400_000;
      const score = (inCity ? 3 : 0) + (taste ? 2 : 0) + (soon ? 1 : 0);
      const reason = taste ? `Because you booked a ${event.category.toLowerCase()} film.` : inCity ? `Happening in ${city}.` : soon ? 'Coming up soon.' : `In ${event.city}.`;
      return { event, score, reason };
    })
    .sort((a, b) => b.score - a.score || a.event.start.localeCompare(b.event.start))
    .slice(0, limit);
}
