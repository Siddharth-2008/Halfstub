import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { addListing, deleteListing, readListings, updateListing } from '../core/services/listings';
import { hasErrors, validateListing, type ListingErrors } from '../core/services/listingRules';
import { readBookings } from '../core/services/booking';
import { now } from '../core/services/storage';
import { CITIES, type City } from '../core/types/domain';
import { groupBy, inr } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useAnnounce } from '../context/AnnounceContext';
import { useStorageVersion } from '../hooks/useStorageVersion';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate } from '../components/common/States';
import { RoleGate } from './RoleGate';

const ORGANIZER = 'Demo Organizer';
export const OrganizerPage = () => <RoleGate role="organizer"><CatalogGate>{() => <Organizer />}</CatalogGate></RoleGate>;

function Organizer() {
  useDocumentTitle('Organizer dashboard');
  const { load } = useApp();
  const announce = useAnnounce();
  const [version, bump] = useStorageVersion(['bookings', 'listings']);
  const bookings = useMemo(() => readBookings().filter((b) => b.status === 'confirmed'), [version]);     // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => readListings().filter((l) => l.organizer === ORGANIZER), [version]);          // eslint-disable-line react-hooks/exhaustive-deps
  const byTitle = groupBy(bookings, (b) => b.snapshot.title);
  const venues = (load.catalog?.venues ?? []).filter((v) => v.kind === 'Event venue');
  const sold = (list: typeof bookings) => list.reduce((n, b) => n + b.lines.reduce((m, l) => m + l.qty, 0), 0);

  const [f, setF] = useState({ title: '', category: 'Music', city: 'Hyderabad' as City, venueId: '', date: '', time: '19:00', price: '', qty: '', description: '' });
  const [errors, setErrors] = useState<ListingErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const cityVenues = venues.filter((v) => v.city === f.city);
  const venueId = cityVenues.some((v) => v.id === f.venueId) ? f.venueId : cityVenues[0]?.id ?? '';
  const up = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = { title: f.title, category: f.category, venueId, date: f.date, time: f.time, price: f.price, qty: f.qty, description: f.description };
    const found = validateListing(input, new Date(now()).toISOString().slice(0, 10));
    setErrors(found);
    if (hasErrors(found)) { setSummary('Please fix the highlighted fields.'); document.getElementById(Object.keys(found)[0] === 'venueId' ? 'l-venue' : `l-${Object.keys(found)[0]}`)?.focus(); return; }
    setSummary('');
    const data = { title: f.title.trim(), category: f.category, city: f.city, venueId, date: f.date, time: f.time, price: Number(f.price), quantity: Number(f.qty), description: f.description.trim() };
    if (editingId) { updateListing(editingId, data); setEditingId(null); announce('Your listing was updated.'); }
    else { addListing({ ...data, organizer: ORGANIZER }, now()); announce('Your listing was submitted. It will appear to customers after an admin approves it.'); }
    setF({ title: '', category: 'Music', city: 'Hyderabad' as City, venueId: '', date: '', time: '19:00', price: '', qty: '', description: '' }); setErrors({}); bump();
  };
  const startEdit = (l: { id: string; title: string; category: string; city: City; venueId: string; date: string; time: string; price: number; quantity: number; description: string }) => {
    setEditingId(l.id); setErrors({}); setSummary('');
    setF({ title: l.title, category: l.category, city: l.city, venueId: l.venueId, date: l.date, time: l.time, price: String(l.price), qty: String(l.quantity), description: l.description });
    document.getElementById('l-title')?.focus();
  };
  const cancelEdit = () => { setEditingId(null); setErrors({}); setSummary(''); setF({ title: '', category: 'Music', city: 'Hyderabad' as City, venueId: '', date: '', time: '19:00', price: '', qty: '', description: '' }); };
  const remove = (l: { id: string; title: string }) => { if (window.confirm(`Delete "${l.title}"? This cannot be undone.`)) { deleteListing(l.id); if (editingId === l.id) cancelEdit(); bump(); announce(`${l.title} deleted.`); } };
  const field = (id: string, label: string, control: ReactNode, key?: keyof ListingErrors) => <div className="field"><label htmlFor={id}>{label}</label>{control}{key && errors[key] ? <p className="field-error" id={`${id}-err`}>{errors[key]}</p> : null}</div>;
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Organizer dashboard</h1><p>Demonstration role. Create a listing, then approve it from the Admin console to see it appear in Events.</p></div></div>
      <div className="wrap stack">
        <section className="panel" aria-labelledby="sales-title"><h2 id="sales-title">Sales on this device</h2><p className="help">Totals come from bookings made in this browser. Nothing here is real sales data.</p>
          <dl className="stats"><div className="stat"><dt>Bookings</dt><dd>{bookings.length}</dd></div><div className="stat"><dt>Tickets sold</dt><dd>{sold(bookings)}</dd></div><div className="stat"><dt>Ticket revenue</dt><dd>{inr(bookings.reduce((s, b) => s + b.totals.subtotal, 0))}</dd></div></dl>
          {bookings.length ? <div className="table-scroll" role="region" aria-label="Sales by title" tabIndex={0}><table className="table"><caption>Sales by title</caption>
            <thead><tr><th scope="col">Title</th><th scope="col">Bookings</th><th scope="col">Tickets</th><th scope="col">Revenue</th></tr></thead>
            <tbody>{Object.entries(byTitle).map(([title, list]) => <tr key={title}><th scope="row">{title}</th><td>{list.length}</td><td>{sold(list)}</td><td>{inr(list.reduce((s, b) => s + b.totals.subtotal, 0))}</td></tr>)}</tbody></table></div> : <p>No bookings yet. Book a ticket as a customer to see it here.</p>}
        </section>
        <section className="panel" aria-labelledby="new-title"><h2 id="new-title">Create a listing</h2>
          <form className="form-grid" noValidate onSubmit={submit}>
            {field('l-title', 'Event title', <input id="l-title" type="text" maxLength={80} required value={f.title} onChange={(e) => up({ title: e.target.value })} aria-invalid={errors.title ? true : undefined} aria-describedby={errors.title ? "l-title-err" : undefined} />, 'title')}
            {field('l-category', 'Category', <select id="l-category" value={f.category} onChange={(e) => up({ category: e.target.value })} aria-invalid={errors.category ? true : undefined} aria-describedby={errors.category ? 'l-category-err' : undefined}>{['Music', 'Comedy', 'Culture', 'Food and culture', 'Sports'].map((c) => <option key={c}>{c}</option>)}</select>, 'category')}
            {field('l-city', 'City', <select id="l-city" value={f.city} onChange={(e) => up({ city: e.target.value as City })}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>)}
            {field('l-venue', 'Venue', <select id="l-venue" value={venueId} onChange={(e) => up({ venueId: e.target.value })} aria-invalid={errors.venueId ? true : undefined} aria-describedby={errors.venueId ? 'l-venue-err' : undefined}>{cityVenues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>, 'venueId')}
            {field('l-date', 'Date', <input id="l-date" type="date" required min={new Date(now()).toISOString().slice(0, 10)} value={f.date} onChange={(e) => up({ date: e.target.value })} aria-invalid={errors.date ? true : undefined} aria-describedby={errors.date ? "l-date-err" : undefined} />, 'date')}
            {field('l-time', 'Start time', <input id="l-time" type="time" required value={f.time} onChange={(e) => up({ time: e.target.value })} aria-invalid={errors.time ? true : undefined} aria-describedby={errors.time ? "l-time-err" : undefined} />, 'time')}
            {field('l-price', 'Ticket price (₹)', <input id="l-price" type="number" min={0} max={50000} inputMode="numeric" required value={f.price} onChange={(e) => up({ price: e.target.value })} aria-invalid={errors.price ? true : undefined} aria-describedby={errors.price ? "l-price-err" : undefined} />, 'price')}
            {field('l-qty', 'Number of tickets', <input id="l-qty" type="number" min={1} max={10000} inputMode="numeric" required value={f.qty} onChange={(e) => up({ qty: e.target.value })} aria-invalid={errors.qty ? true : undefined} aria-describedby={errors.qty ? "l-qty-err" : undefined} />, 'qty')}
            <div className="field field--wide"><label htmlFor="l-desc">Description</label><textarea id="l-desc" rows={4} maxLength={400} required value={f.description} onChange={(e) => up({ description: e.target.value })} aria-invalid={errors.description ? true : undefined} aria-describedby={errors.description ? "l-desc-err" : undefined} /><p className="help">30 to 400 characters, plain text.</p>{errors.description ? <p className="field-error" id="l-desc-err">{errors.description}</p> : null}</div>
            <p className="form-error" role="alert">{summary}</p><div className="checkout-form__actions"><button type="submit" className="btn btn--primary">{editingId ? 'Save changes' : 'Submit for review'}</button>{editingId ? <button type="button" className="btn btn--ghost" onClick={cancelEdit}>Cancel edit</button> : null}</div>
          </form></section>
        <section className="panel" aria-labelledby="mine-title"><h2 id="mine-title">Your listings</h2>
          {mine.length ? <ul className="listing-list">{mine.map((l) => <li key={l.id}><div><strong>{l.title}</strong><p>{l.city}, {l.date} at {l.time}, {inr(l.price)}, {l.quantity} tickets</p></div><div className="row-actions"><span className={`status status--${l.status}`}>{l.status === 'pending' ? 'Waiting for admin review' : l.status === 'published' ? 'Published' : 'Rejected'}</span><button type="button" className="btn btn--small btn--ghost" aria-label={`Edit ${l.title}`} onClick={() => startEdit(l)}>Edit</button><button type="button" className="btn btn--small btn--danger" aria-label={`Delete ${l.title}`} onClick={() => remove(l)}>Delete</button></div></li>)}</ul> : <p>You have not created a listing yet.</p>}
        </section>
      </div>
    </>
  );
}
