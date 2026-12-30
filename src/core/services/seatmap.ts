// The seat model. Pure functions: they take data in and return data out, and never touch the page.
// Module 4's 3D auditorium will reuse these exact functions.
import type { Seat, SeatLayout, SeatStatus, SeatView, Showtime } from '../types/domain.js';
import { hashString, seededRandom } from '../utils.js';

/** Turn a layout (rows and rules) into a grid of Seat objects for one show. */
export function buildSeats(layout: SeatLayout, show: Showtime): Seat[][] {
  return layout.rows.map((row, rowIndex) => {
    const category = layout.categories[row.category];
    return Array.from({ length: row.seats }, (_, i): Seat => {
      const number = i + 1;
      const id = `${row.label}${number}`;
      return {
        id, row: row.label, number, rowIndex, rowCount: layout.rows.length,
        block: row.aisleAfter.filter((after) => after < number).length,      // how many aisles are to the left of this seat
        position: [i, row.seats],
        category: row.category, categoryLabel: category?.label ?? row.category,
        price: (category?.price ?? 0) + show.surcharge,
        kind: layout.accessibleSeats.includes(id) ? 'accessible' : 'standard',
      };
    });
  });
}

export interface Unavailable { booked: Set<string>; blocked: Set<string> }

/**
 * Pretend other customers have already booked some seats. The numbers come from a seeded random generator,
 * so the same show always looks the same. This is demonstration data, not real bookings.
 */
export function simulatedAvailability(show: Showtime, layout: SeatLayout, seats: Seat[][]): Unavailable {
  const random = seededRandom(hashString(show.id));
  const base = 0.14 + random() * 0.2;
  const evening = Number(show.startsAt.slice(11, 13)) >= 18 ? 0.08 : 0;
  const blocked = new Set(layout.blockedSeats);
  const booked = new Set<string>();
  for (const row of seats) {
    for (const seat of row) {
      const roll = random();                                          // always draw one number per seat, so results stay stable
      if (blocked.has(seat.id)) continue;
      const [i, n] = seat.position;
      const centre = n > 1 ? 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) : 1;
      const chance = seat.kind === 'accessible' ? 0.06 : base + 0.2 * centre + evening;   // central seats sell first
      if (roll < chance) booked.add(seat.id);
    }
  }
  return { booked, blocked };
}

export interface SeatContext {
  booked: ReadonlySet<string>;      // sold (simulated + real bookings made in this browser)
  blocked: ReadonlySet<string>;     // not on sale
  held: ReadonlySet<string>;        // held by checkout in another tab
  selected: ReadonlySet<string>;    // chosen by this customer right now
}

/** Work out the status of every seat. Order matters: a blocked seat stays blocked even if something else claims it. */
export function toViews(seats: Seat[][], ctx: SeatContext): SeatView[][] {
  const statusOf = (seat: Seat): SeatStatus => {
    if (ctx.blocked.has(seat.id)) return 'unavailable';
    if (ctx.booked.has(seat.id)) return 'booked';
    if (ctx.held.has(seat.id)) return 'held';
    return ctx.selected.has(seat.id) ? 'selected' : 'available';
  };
  return seats.map((row) => row.map((seat) => ({ ...seat, status: statusOf(seat) })));   // spread copies: the input is never changed
}

export const isSelectable = (seat: SeatView): boolean => seat.status === 'available' || seat.status === 'selected';

export function occupancy(seats: Seat[][], unavailable: Unavailable, extraBooked: ReadonlySet<string> = new Set()): number {
  const all = seats.flat().filter((s) => !unavailable.blocked.has(s.id));
  const taken = all.filter((s) => unavailable.booked.has(s.id) || extraBooked.has(s.id)).length;
  return all.length ? taken / all.length : 0;
}

export const seatLabel = (seat: Seat): string => `Row ${seat.row}, seat ${seat.number}`;
