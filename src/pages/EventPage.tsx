import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { findVenue } from '../core/services/catalog';
import { eventShowId } from '../core/services/shows';
import { MAX_SEATS, calcTotals, createHold } from '../core/services/booking';
import { now } from '../core/services/storage';
import type { EventListing, PriceLine } from '../core/types/domain';
import { formatDateLong, formatTime, inr, plural } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useAnnounce } from '../context/AnnounceContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { Stepper } from '../components/common/Stepper';

export function EventPage() {
  const { id = '' } = useParams();
  const { events } = useApp();
  return <CatalogGate>{(catalog) => { const event = events.find((e) => e.id === id); return event ? <EventView catalog={catalog} event={event} /> : <div className="wrap"><EmptyPanel title="We could not find that event" text="It may have been removed or is still waiting for approval."><Link className="btn" to="/events">Browse events</Link></EmptyPanel></div>; }}</CatalogGate>;
}

function EventView({ catalog, event }: { catalog: Catalog; event: EventListing }) {
  useDocumentTitle(event.title);
  const venue = findVenue(catalog, event.venueId);
  const over = Date.parse(event.end) <= now();
  return (
    <>
      <section className="event-head"><div className="wrap event-head__inner">
        <img className="event-head__image" src={event.image} alt={event.imageAlt} width={600} height={400} />
        <div>
          <p className="kicker">{event.category}, {event.type.toLowerCase()}</p><h1>{event.title}</h1><p className="event-head__summary">{event.summary}</p>
          <dl className="detail-list detail-list--tight">
            <dt>When</dt><dd>{formatDateLong(event.start)}, {formatTime(event.start)}</dd><dt>Where</dt><dd>{venue?.name ?? 'Venue to be announced'}, {venue?.address ?? event.city}</dd>
            <dt>Language</dt><dd>{event.language}</dd><dt>Organizer</dt><dd>{event.organizer}</dd><dt>Access</dt><dd>{venue?.accessible ? 'Step-free access' : 'Step-free access not confirmed'}</dd>
          </dl>
          {event.status === 'published' ? <p className="tag">Community listing</p> : null}
        </div>
      </div></section>
      <div className="wrap"><section className="booking-panel" aria-labelledby="tickets-title">
        <h2 id="tickets-title">{event.booking === 'seats' ? 'Reserved seating' : 'Choose tickets'}</h2>
        {over ? <EmptyPanel title="This event has finished" text="Have a look at what is coming up instead."><Link className="btn" to="/events">Browse events</Link></EmptyPanel>
          : event.booking === 'seats' ? (
            <div className="seat-cta"><p>Every seat in the hall is numbered, so you choose exactly where you sit. Prices run from {inr(event.priceFrom)} to {inr(event.priceTo)}.</p>
              <Link className="btn btn--primary" to={`/seats/${encodeURIComponent(eventShowId(event))}`}>Choose your seats</Link></div>
          ) : <TicketPicker event={event} venueName={venue?.name ?? event.city} />}
      </section></div>
    </>
  );
}

function TicketPicker({ event, venueName }: { event: EventListing; venueName: string }) {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const tiers = event.tiers ?? [];
  const [qty, setQty] = useState<Record<string, number>>({});
  const lines = useMemo<PriceLine[]>(() => tiers.filter((t) => (qty[t.id] ?? 0) > 0).map((t) => ({ label: t.label, qty: qty[t.id] ?? 0, unitPrice: t.price })), [tiers, qty]);
  const count = lines.reduce((n, l) => n + l.qty, 0);

  const change = (id: string, label: string, next: number) => {
    const total = count - (qty[id] ?? 0) + next;
    if (total > MAX_SEATS) { announce(`You can buy at most ${MAX_SEATS} tickets at once.`); return; }
    setQty({ ...qty, [id]: next }); announce(`${label}: ${next}`);
  };
  const go = () => {
    const hold = createHold({ showId: `ga~${event.id}`, seatIds: [], lines, snapshot: { kind: 'event', title: event.title, venueName, city: event.city, startsAt: event.start, screenLabel: 'General admission', image: event.image, imageAlt: event.imageAlt } }, now());
    navigate(`/checkout/${encodeURIComponent(hold.id)}`);
  };
  return (
    <div>
      <ul className="tier-list">
        {tiers.map((t) => (
          <li className="tier" key={t.id}>
            <div><h3>{t.label}</h3><p>{t.note}</p></div><p className="tier__price">{inr(t.price)}</p>
            <Stepper id={`q-${t.id}`} label={t.label} value={qty[t.id] ?? 0} max={MAX_SEATS} onChange={(n) => change(t.id, t.label, n)} />
          </li>
        ))}
      </ul>
      <div className="ticket-bar">
        <p className="ticket-total" role="status">{count === 0 ? `Choose up to ${MAX_SEATS} tickets.` : `${plural(count, 'ticket')}, ${inr(calcTotals(lines).total)} with the booking fee.`}</p>
        <button type="button" className="btn btn--primary" disabled={count === 0} onClick={go}>Continue</button>
      </div>
    </div>
  );
}
