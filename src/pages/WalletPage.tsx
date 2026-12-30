import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { buildQrPayload, calcTotals, cancelBooking, isUpcoming, readBookings, seatLines, writeBookings } from '../core/services/booking';
import { describeShow, makeShowId, nextDates, resolveShow } from '../core/services/shows';
import { buildSeats } from '../core/services/seatmap';
import { now } from '../core/services/storage';
import type { Booking } from '../core/types/domain';
import { useAnnounce } from '../context/AnnounceContext';
import { useStorageVersion } from '../hooks/useStorageVersion';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { TicketCard } from '../components/common/Cards';

export const WalletPage = () => <CatalogGate>{(catalog) => <Wallet catalog={catalog} />}</CatalogGate>;

function Wallet({ catalog }: { catalog: Catalog }) {
  useDocumentTitle('My tickets');
  const announce = useAnnounce();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [version, bump] = useStorageVersion(['bookings']);
  const all = useMemo(() => readBookings(), [version]);             // eslint-disable-line react-hooks/exhaustive-deps
  const t = now();
  const upcoming = all.filter((b) => isUpcoming(b, t)).sort((a, b) => a.snapshot.startsAt.localeCompare(b.snapshot.startsAt));
  const past = all.filter((b) => !isUpcoming(b, t));
  const shown = tab === 'upcoming' ? upcoming : past;

  const addDemo = () => { writeBookings([...demoBookings(catalog, now()), ...readBookings()]); bump(); announce('Two demo tickets were added.'); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tab === 'upcoming' ? 'past' : 'upcoming';
    setTab(next); document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>My tickets</h1><p>Every ticket you book is kept here on this device, with its QR code.</p></div></div>
      <div className="wrap">
        <div className="tabs" role="tablist" aria-label="Ticket groups">
          {(['upcoming', 'past'] as const).map((k) => (
            <button key={k} type="button" role="tab" id={`tab-${k}`} className="tab" aria-selected={tab === k} aria-controls="tickets-panel" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} onKeyDown={onKey}>
              {k === 'upcoming' ? `Upcoming (${upcoming.length})` : `Past and cancelled (${past.length})`}
            </button>))}
        </div>
        <p className="result-count" role="status">{shown.length} {shown.length === 1 ? 'ticket' : 'tickets'}</p>
        <div className="ticket-list" role="tabpanel" id="tickets-panel" aria-labelledby={`tab-${tab}`}>
          {shown.length === 0 ? (
            <EmptyPanel title={tab === 'upcoming' ? 'No upcoming tickets' : 'No past tickets'} text={tab === 'upcoming' ? 'Book a movie or an event and your ticket will appear here with its QR code.' : 'Finished and cancelled bookings appear here.'}>
              <Link className="btn btn--primary" to="/movies">Browse movies</Link><Link className="btn" to="/events">Browse events</Link>
              {all.length === 0 ? <button type="button" className="btn btn--ghost" onClick={addDemo}>Add two demo tickets</button> : null}
            </EmptyPanel>
          ) : shown.map((b) => <TicketCard key={b.ref} booking={b} level="h2">{tab === 'upcoming' ? <CancelControl booking={b} onDone={() => { bump(); announce(`Booking ${b.ref} was cancelled. The refund is simulated.`); }} /> : null}</TicketCard>)}
        </div>
      </div>
    </>
  );
}

/** A two-step cancel: the first click asks, the second one does it. */
function CancelControl({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <div className="ticket__actions"><button type="button" className="link-button" onClick={() => setAsking(true)}>Cancel this booking</button></div>;
  return (
    <div className="ticket__actions"><span>Cancel and release these seats? </span>
      <button type="button" className="btn btn--small btn--danger" autoFocus onClick={() => { cancelBooking(booking.ref); onDone(); }}>Yes, cancel it</button>
      <button type="button" className="btn btn--small btn--ghost" onClick={() => setAsking(false)}>Keep it</button></div>
  );
}

/** Two clearly labelled demo tickets (one upcoming, one past) so the wallet can be explored without booking first. */
function demoBookings(catalog: Catalog, nowMs: number): Booking[] {
  const make = (movieId: string, date: string, ref: string, seatIds: string[]): Booking | null => {
    const venueId = Object.keys(catalog.schedule.movies[movieId] ?? {})[0];
    const slot = venueId ? catalog.schedule.movies[movieId]?.[venueId]?.[0] : undefined;
    if (!venueId || !slot) return null;
    const [time = '', screen = '1'] = slot.split('@');
    const show = resolveShow(catalog, makeShowId({ subjectId: movieId, venueId, date, time: time.replace(':', ''), screen: Number(screen) }));
    const info = show ? describeShow(catalog, show) : null;
    const layout = show ? catalog.layouts.find((l) => l.id === show.layoutId) : undefined;
    if (!show || !info || !layout) return null;
    const lines = seatLines(buildSeats(layout, show).flat().filter((s) => seatIds.includes(s.id)));
    return { ref, status: 'confirmed', showId: show.id, seatIds, lines, totals: calcTotals(lines), snapshot: info.snapshot, customer: { name: 'Demo customer', email: 'demo@example.invalid' }, method: 'upi', createdAt: nowMs, demo: true, qrPayload: buildQrPayload(ref, info.snapshot, seatIds) };
  };
  const ahead = nextDates(nowMs, 3);
  const past = new Date(nowMs - 3 * 86_400_000 + 5.5 * 3600_000).toISOString().slice(0, 10);
  return [make('mv-night-mail', ahead[2] ?? ahead[0] ?? '', 'HS-DEMO01', ['F6', 'F7']), make('mv-orbit-garage', past, 'HS-DEMO02', ['E5', 'E6'])].filter((b): b is Booking => b !== null);
}
