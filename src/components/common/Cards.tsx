import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Catalog } from '../../core/services/catalog';
import { findVenue } from '../../core/services/catalog';
import type { Booking, EventListing, Movie } from '../../core/types/domain';
import { dateKey, formatDate, formatTime, inr, runtimeLabel } from '../../core/utils';
import { QrCode } from './QrCode';

type Level = 'h2' | 'h3';

export function Rating({ value }: { value: number }) {
  return <span className="rating" role="img" aria-label={`Demonstration rating ${value.toFixed(1)} out of 5`}>★ {value.toFixed(1)}</span>;
}

/** A movie poster card. The title link is stretched over the whole card, so the poster is clickable without a second link. */
export function MovieCard({ movie, level = 'h3' }: { movie: Movie; level?: Level }) {
  const Heading = level;
  return (
    <article className="movie-card">
      <div className="movie-card__poster"><img src={movie.poster} alt="" width={300} height={450} loading="lazy" /></div>
      <Heading className="movie-card__title"><Link to={`/movies/${movie.id}`}>{movie.title}</Link></Heading>
      <p className="movie-card__meta">{movie.language}, {movie.genres.join(', ')}</p>
      <p className="movie-card__facts"><Rating value={movie.rating} /><span>{runtimeLabel(movie.runtimeMinutes)}</span><span>{movie.certificate}</span></p>
      {movie.status === 'upcoming' ? <p className="tag tag--soon">Opens {formatDate(`${movie.releaseDate}T00:00:00+05:30`)}</p> : null}
    </article>
  );
}

export function EventRow({ event, catalog, level = 'h3' }: { event: EventListing; catalog: Catalog; level?: Level }) {
  const Heading = level;
  const venue = findVenue(catalog, event.venueId);
  const day = new Date(`${dateKey(event.start)}T12:00:00+05:30`);
  return (
    <article className="event-row">
      <div className="event-row__date" aria-hidden="true">
        <strong>{day.toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' })}</strong><span>{day.toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })}</span>
      </div>
      <div className="event-row__image"><img src={event.image} alt="" width={300} height={200} loading="lazy" /></div>
      <div className="event-row__body">
        <p className="event-row__kicker">{event.category}, {event.type.toLowerCase()}</p>
        <Heading className="event-row__title"><Link to={`/events/${event.id}`}>{event.title}</Link></Heading>
        <p className="event-row__meta">{formatDate(event.start)}, {venue?.name ?? 'Venue to be announced'}, {event.city}</p>
        <p className="event-row__summary">{event.summary}</p>
      </div>
      <div className="event-row__side">
        <p className="event-row__price">{event.priceFrom === event.priceTo ? inr(event.priceFrom) : `From ${inr(event.priceFrom)}`}</p>
        <p className="tag">{event.booking === 'seats' ? 'Choose your seat' : 'Tickets'}</p>
        <span className="btn btn--small" aria-hidden="true">View event</span>
      </div>
    </article>
  );
}

/** A ticket stub: details on the left, QR code on the right. `children` lets a page add extra controls (such as Cancel). */
export function TicketCard({ booking, level = 'h3', children }: { booking: Booking; level?: Level; children?: ReactNode }) {
  const Heading = level;
  const { snapshot } = booking;
  const status = booking.status === 'cancelled' ? 'Cancelled' : Date.parse(snapshot.startsAt) > Date.now() ? 'Confirmed' : 'Used';
  return (
    <article className={`ticket ticket--${snapshot.kind}${booking.status === 'cancelled' ? ' ticket--cancelled' : ''}`} aria-label={`Ticket ${booking.ref}, ${snapshot.title}`}>
      <div className="ticket__main">
        <p className="ticket__status">{status}{booking.demo ? <span className="tag">Demo ticket</span> : null}</p>
        <Heading className="ticket__title">{snapshot.title}</Heading>
        <dl className="ticket__facts">
          <dt>When</dt><dd>{formatDate(snapshot.startsAt)}, {formatTime(snapshot.startsAt)}</dd>
          <dt>Where</dt><dd>{snapshot.venueName}, {snapshot.city}{snapshot.screenLabel ? `, ${snapshot.screenLabel}` : ''}</dd>
          <dt>{booking.seatIds.length ? 'Seats' : 'Tickets'}</dt><dd>{booking.seatIds.length ? booking.seatIds.join(', ') : booking.lines.map((l) => `${l.qty} x ${l.label}`).join(', ')}</dd>
          <dt>Total</dt><dd>{inr(booking.totals.total)} (simulated)</dd>
          <dt>Reference</dt><dd className="ticket__ref">{booking.ref}</dd>
        </dl>
        {children}
      </div>
      <div className="ticket__stub"><QrCode payload={booking.qrPayload} label={`QR code for booking ${booking.ref}`} /><p>Show this code at the door</p></div>
    </article>
  );
}
