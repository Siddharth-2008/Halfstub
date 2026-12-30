// Listings made by organizers, approved by admins, and shown to customers.
// This is the whole "organizer -> admin -> customer" loop, kept in localStorage for the demonstration.
import type { Catalog } from './catalog.js';
import type { EventListing, Listing, ListingStatus } from '../types/domain.js';
import { store } from './storage.js';
import { isCity } from '../utils.js';

const isListing = (v: unknown): v is Listing => typeof v === 'object' && v !== null && typeof (v as Listing).id === 'string' && isCity((v as Listing).city) && typeof (v as Listing).title === 'string';
export const readListings = (): Listing[] => store.get<Listing[]>('listings', [], (v): v is Listing[] => Array.isArray(v) && v.every(isListing));
export const writeListings = (list: Listing[]): boolean => store.set('listings', list);

export function addListing(input: Omit<Listing, 'id' | 'status' | 'createdAt'>, nowMs: number): Listing {
  const listing: Listing = { ...input, id: 'ls-' + nowMs.toString(36) + Math.random().toString(36).slice(2, 5), status: 'pending', createdAt: nowMs };
  writeListings([listing, ...readListings()]);
  return listing;
}
export function setListingStatus(id: string, status: ListingStatus): void {
  writeListings(readListings().map((l) => (l.id === id ? { ...l, status } : l)));          // map returns a new array; nothing is mutated
}

/** Turn an approved listing into the same shape as the built-in events so the rest of the app can treat them alike. */
export function toEvent(l: Listing): EventListing {
  const start = `${l.date}T${l.time}:00+05:30`;
  return {
    id: l.id, slug: l.id, title: l.title, category: l.category, type: 'Community event', city: l.city, venueId: l.venueId, start,
    end: `${l.date}T23:59:00+05:30`, dateLabel: l.date, language: 'Any', priceFrom: l.price, priceTo: l.price, seating: 'General admission', organizer: l.organizer,
    summary: l.description, image: 'assets/artwork/events/community-listing.svg', imageAlt: 'Generic HALFSTUB artwork: two ticket halves on a warm background.',
    booking: 'tickets', tiers: [{ id: 'general', label: 'General entry', price: l.price, note: `${l.quantity} tickets offered by the organizer.` }], status: 'published',
  };
}

/** Built-in events plus approved listings. */
export const allEvents = (catalog: Catalog): EventListing[] => [...catalog.events, ...readListings().filter((l) => l.status === 'published').map(toEvent)];
export const findAnyEvent = (catalog: Catalog, id: string): EventListing | undefined => allEvents(catalog).find((e) => e.id === id);

/** UPDATE: change the editable fields of a listing. Returns false if the id is unknown. Other fields (status, createdAt) are kept. */
export function updateListing(id: string, patch: Partial<Pick<Listing, 'title' | 'category' | 'price' | 'quantity' | 'description' | 'date' | 'time' | 'venueId' | 'city'>>): boolean {
  const list = readListings();
  if (!list.some((l) => l.id === id)) return false;
  return writeListings(list.map((l) => (l.id === id ? { ...l, ...patch } : l)));
}

/** DELETE: remove a listing permanently from this browser. Returns false if the id is unknown. */
export function deleteListing(id: string): boolean {
  const list = readListings();
  if (!list.some((l) => l.id === id)) return false;
  return writeListings(list.filter((l) => l.id !== id));
}
