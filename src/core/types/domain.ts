// Domain types for HALFSTUB. This file is the "contract" every other file relies on.
// TypeScript only checks these at build time; the compiled JavaScript contains none of them.

/* ----- primitives, literal types and unions ----- */
export type UserRole = 'customer' | 'organizer' | 'admin';
export const CITIES = ['Vijayawada', 'Guntur', 'Hyderabad', 'Bengaluru'] as const;
export type City = (typeof CITIES)[number];          // derived literal union: 'Vijayawada' | 'Guntur' | ...
export type MovieStatus = 'now-showing' | 'upcoming';
export type BookingMode = 'tickets' | 'seats';        // general-admission tickets or reserved seats
export type ListingStatus = 'published' | 'pending' | 'rejected';
export type SeatStatus = 'available' | 'selected' | 'held' | 'booked' | 'unavailable';
export type SeatKind = 'standard' | 'accessible';
export type SeatFocus = 'centre' | 'balanced' | 'front' | 'back';
export type BookingStatus = 'confirmed' | 'cancelled';

/* ----- catalogue ----- */
export interface Movie {
  id: string; slug: string; title: string; language: string; genres: string[];
  runtimeMinutes: number; certificate: string; releaseDate: string; status: MovieStatus;
  cities: City[]; priceFrom: number; synopsis: string; director: string; cast: string[];
  poster: string; posterAlt: string;
  rating: number;                                    // demonstration rating out of 5
}
export interface TicketTier { id: string; label: string; price: number; note: string }
export interface EventListing {
  id: string; slug: string; title: string; category: string; type: string; city: City; venueId: string;
  start: string; end: string; dateLabel: string; language: string; priceFrom: number; priceTo: number;
  seating: string; organizer: string; summary: string; image: string; imageAlt: string;
  booking: BookingMode;
  tiers?: TicketTier[];                              // optional: only general-admission events have tiers
  layoutId?: string;                                 // optional: only reserved-seating events have a hall layout
  status?: ListingStatus;                            // optional: listings made in the organizer area carry a status
}
export interface Venue {
  id: string; name: string; city: City; kind: 'Cinema' | 'Event venue';
  screens?: number; capacity?: number; address: string; accessible: boolean;
}
/** A listing created in the organizer area (kept in localStorage). It starts as 'pending' until an admin approves it. */
export interface Listing {
  id: string; title: string; category: string; city: City; venueId: string; date: string; time: string;
  price: number; quantity: number; description: string; organizer: string; status: ListingStatus; createdAt: number;
}
export interface Review { id: string; movieId: string; title: string; rating: number; author: string; body: string; date: string; demo: boolean }
export interface DemoUser { id: string; name: string; email: string; role: UserRole; status: 'active' | 'suspended'; joined: string }

/* ----- seat halls ----- */
export interface SeatCategory { label: string; price: number }
export interface LayoutRow { label: string; seats: number; aisleAfter: number[]; category: string }
export interface SeatLayout {
  id: string; name: string; stageLabel: string;
  categories: Record<string, SeatCategory>;          // index signature: any category id maps to a SeatCategory
  rows: LayoutRow[]; accessibleSeats: string[]; blockedSeats: string[];
}
export interface Schedule {
  cinemas: Record<string, { screens: Record<string, string> }>;   // cinema id -> screen number -> layout id
  movies: Record<string, Record<string, string[]>>;              // movie id -> cinema id -> ["10:30@1", ...]
}

/* ----- a screening or event with seats ----- */
export interface Showtime {
  id: string; kind: 'movie' | 'event'; subjectId: string; venueId: string; screen: number;
  layoutId: string; startsAt: string; surcharge: number;
}

/* ----- seats ----- */
export type SeatPosition = readonly [index: number, rowSize: number];   // a tuple: exactly two numbers
export interface Seat {
  id: string; row: string; number: number; rowIndex: number; rowCount: number;
  block: number;                                     // which block of the row (blocks are separated by aisles)
  position: SeatPosition; category: string; categoryLabel: string; price: number; kind: SeatKind;
}
export interface SeatView extends Seat { status: SeatStatus }

/* ----- booking ----- */
export interface PriceLine { label: string; qty: number; unitPrice: number }
export interface Totals { subtotal: number; fee: number; total: number }
export interface BookingSnapshot {
  kind: 'movie' | 'event'; title: string; venueName: string; city: string; startsAt: string;
  screenLabel: string; image: string; imageAlt: string;
}
export interface Hold {
  id: string; ownerTab: string; showId: string; seatIds: string[]; lines: PriceLine[];
  createdAt: number; expiresAt: number; snapshot: BookingSnapshot;
}
export interface Booking {
  ref: string; status: BookingStatus; showId: string; seatIds: string[]; lines: PriceLine[]; totals: Totals;
  snapshot: BookingSnapshot; customer: { name: string; email: string }; method: string;
  createdAt: number; qrPayload: string; demo?: boolean;
}

/* ----- a generic result type: either a value or an error, never both ----- */
export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const fail = <E>(error: E): Result<never, E> => ({ ok: false, error });
