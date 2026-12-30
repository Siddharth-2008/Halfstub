// Prices, simulated holds, bookings and tickets.
// IMPORTANT: everything here lives in this browser's localStorage. It is a demonstration of the idea, NOT real seat locking.
// Two people on two computers can never see each other's holds. A real system needs a server that reserves seats atomically.
import type { Booking, BookingSnapshot, Hold, PriceLine, Result, Seat, Totals } from '../types/domain.js';
import { fail, ok } from '../types/domain.js';
import { store, tabId } from './storage.js';

export const MAX_SEATS = 8;
export const BOOKING_FEE = 30;                                       // a fictional flat fee per booking
export const DEFAULT_HOLD_SECONDS = 8 * 60;

const isArray = (v: unknown): v is unknown[] => Array.isArray(v);

/* ---------- prices ---------- */
/** Group seats into price lines such as "Prime x 2 at ₹220", using reduce(). */
export function seatLines(seats: readonly Seat[]): PriceLine[] {
  const grouped = seats.reduce<Map<string, PriceLine>>((map, seat) => {
    const key = `${seat.categoryLabel}|${seat.price}`;
    const line = map.get(key) ?? { label: seat.categoryLabel, qty: 0, unitPrice: seat.price };
    map.set(key, { ...line, qty: line.qty + 1 });
    return map;
  }, new Map());
  return [...grouped.values()];
}

export function calcTotals(lines: readonly PriceLine[]): Totals {
  const subtotal = lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  const fee = lines.length > 0 ? BOOKING_FEE : 0;
  return { subtotal, fee, total: subtotal + fee };
}

/* ---------- holds ---------- */
export const holdSeconds = (): number => store.get<number>('holdSeconds', DEFAULT_HOLD_SECONDS, (v): v is number => typeof v === 'number' && v > 0);

const readAllHolds = (): Hold[] => store.get<Hold[]>('holds', [], (v): v is Hold[] => isArray(v));
const isLive = (h: Hold, nowMs: number): boolean => h.expiresAt > nowMs;

export interface HoldRequest { showId: string; seatIds: string[]; lines: PriceLine[]; snapshot: BookingSnapshot }

/** Start a hold. Any older hold from this tab for the same show is replaced. Dead holds are tidied away. */
export function createHold(request: HoldRequest, nowMs: number): Hold {
  const me = tabId();
  const hold: Hold = { id: 'h' + Math.random().toString(36).slice(2, 10), ownerTab: me, ...request, createdAt: nowMs, expiresAt: nowMs + holdSeconds() * 1000 };
  const kept = readAllHolds().filter((h) => isLive(h, nowMs) && !(h.ownerTab === me && h.showId === request.showId));
  store.set('holds', [...kept, hold]);
  return hold;
}

export const findHold = (id: string): Hold | undefined => readAllHolds().find((h) => h.id === id);
export const releaseHold = (id: string): void => { store.set('holds', readAllHolds().filter((h) => h.id !== id)); };
export const remainingMs = (hold: Hold, nowMs: number): number => Math.max(0, hold.expiresAt - nowMs);

/** Seats held by OTHER tabs of this browser. This tab's own hold does not count as "held". */
export function heldByOthers(showId: string, nowMs: number): Set<string> {
  const me = tabId();
  return new Set(readAllHolds().filter((h) => h.showId === showId && h.ownerTab !== me && isLive(h, nowMs)).flatMap((h) => h.seatIds));
}
export const myLiveHold = (showId: string, nowMs: number): Hold | undefined =>
  readAllHolds().find((h) => h.showId === showId && h.ownerTab === tabId() && isLive(h, nowMs));

/* ---------- bookings ---------- */
export const readBookings = (): Booking[] => store.get<Booking[]>('bookings', [], (v): v is Booking[] => isArray(v));
export const writeBookings = (list: Booking[]): boolean => store.set('bookings', list);

/** Seats that real bookings made in this browser have taken. */
export function bookedSeatIds(showId: string): Set<string> {
  return new Set(readBookings().filter((b) => b.showId === showId && b.status === 'confirmed').flatMap((b) => b.seatIds));
}

export function newRef(random: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';                // no look-alike characters such as 0/O or 1/I
  return 'HS-' + Array.from({ length: 6 }, () => alphabet[Math.floor(random() * alphabet.length)]).join('');
}

/** The text stored inside a ticket's QR code. JSON.stringify turns an object into a string. */
export function buildQrPayload(ref: string, snapshot: BookingSnapshot, items: readonly string[]): string {
  return JSON.stringify({ app: 'HALFSTUB', demo: true, ref, title: snapshot.title, venue: snapshot.venueName, starts: snapshot.startsAt, items });
}

export interface Customer { name: string; email: string }

/** Turn a hold into a confirmed booking. Fails (instead of throwing) when the hold ran out or a seat was taken meanwhile. */
export function confirmBooking(hold: Hold, customer: Customer, method: string, nowMs: number, random: () => number = Math.random): Result<Booking> {
  if (!isLive(hold, nowMs)) return fail('Your hold has expired. The seats were released.');
  const taken = bookedSeatIds(hold.showId);
  const clash = hold.seatIds.filter((id) => taken.has(id));
  if (clash.length > 0) return fail(`Seat ${clash.join(', ')} was just booked in another tab.`);

  const existing = readBookings();
  let ref = newRef(random);
  while (existing.some((b) => b.ref === ref)) ref = newRef(random);

  const totals = calcTotals(hold.lines);
  const items = hold.seatIds.length > 0 ? hold.seatIds : hold.lines.map((l) => `${l.qty} x ${l.label}`);
  const qrPayload = buildQrPayload(ref, hold.snapshot, items);
  const booking: Booking = { ref, status: 'confirmed', showId: hold.showId, seatIds: hold.seatIds, lines: hold.lines, totals, snapshot: hold.snapshot, customer, method, createdAt: nowMs, qrPayload };

  if (!writeBookings([booking, ...existing])) return fail('The browser could not save your ticket (storage is full or blocked).');
  releaseHold(hold.id);
  return ok(booking);
}

export const findBooking = (ref: string): Booking | undefined => readBookings().find((b) => b.ref === ref);
export function cancelBooking(ref: string): boolean {
  const list = readBookings();
  if (!list.some((b) => b.ref === ref)) return false;
  return writeBookings(list.map((b) => (b.ref === ref ? { ...b, status: 'cancelled' as const } : b)));   // a new array: nothing is mutated
}

export const isUpcoming = (b: Booking, nowMs: number): boolean => b.status === 'confirmed' && Date.parse(b.snapshot.startsAt) > nowMs;
