// Validation rules for organizer listings. Pure functions, so they are unit-tested without a browser.
// Each rule returns a message for the field, or '' when the value is acceptable.

export interface ListingInput {
  title: string; category: string; venueId: string; date: string; time: string; price: string; qty: string; description: string;
}
export type ListingErrors = Partial<Record<keyof ListingInput, string>>;

export function validateListing(input: ListingInput, todayIso: string): ListingErrors {
  const e: ListingErrors = {};
  const title = input.title.trim();
  if (title.length < 3) e.title = 'Give the event a title of at least 3 characters.';
  else if (title.length > 80) e.title = 'Keep the title to 80 characters or fewer.';
  if (!input.category) e.category = 'Choose a category.';
  if (!input.venueId) e.venueId = 'Choose a venue.';
  if (!input.date) e.date = 'Choose a date.';
  else if (input.date < todayIso) e.date = 'The date cannot be in the past.';
  if (!input.time) e.time = 'Choose a start time.';
  const price = Number(input.price);
  if (input.price.trim() === '') e.price = 'Enter a ticket price.';
  else if (!Number.isFinite(price) || price < 0) e.price = 'The price cannot be negative.';
  else if (price > 50000) e.price = 'The price must be ₹50,000 or less.';
  const qty = Number(input.qty);
  if (input.qty.trim() === '') e.qty = 'Enter how many tickets are available.';
  else if (!Number.isInteger(qty) || qty < 1) e.qty = 'Enter a whole number of at least 1.';
  else if (qty > 10000) e.qty = 'The number of tickets must be 10,000 or fewer.';
  const desc = input.description.trim();
  if (desc.length < 30) e.description = 'The description needs at least 30 characters.';
  else if (desc.length > 400) e.description = 'Keep the description to 400 characters or fewer.';
  return e;
}

export const hasErrors = (e: ListingErrors): boolean => Object.keys(e).length > 0;
