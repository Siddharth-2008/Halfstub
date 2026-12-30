import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { findMovie } from '../core/services/catalog';
import { hasStarted, nextDates, showsForMovie } from '../core/services/shows';
import { buildSeats, occupancy, simulatedAvailability } from '../core/services/seatmap';
import { bookedSeatIds } from '../core/services/booking';
import { now } from '../core/services/storage';
import { CITIES, type Movie, type Review, type Showtime } from '../core/types/domain';
import { dateKey, formatDate, formatTime, inr, runtimeLabel } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useAnnounce } from '../context/AnnounceContext';
import { useStoredState } from '../hooks/useStoredState';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { Rating } from '../components/common/Cards';

export function MoviePage() {
  const { id = '' } = useParams();
  return <CatalogGate>{(catalog) => { const movie = findMovie(catalog, id); return movie ? <MovieView catalog={catalog} movie={movie} /> : <div className="wrap"><EmptyPanel title="We could not find that movie" text="It may have been removed."><Link className="btn" to="/movies">Browse movies</Link></EmptyPanel></div>; }}</CatalogGate>;
}

const isReviews = (v: unknown): v is Review[] => Array.isArray(v);

function MovieView({ catalog, movie }: { catalog: Catalog; movie: Movie }) {
  useDocumentTitle(movie.title);
  const { city, setCity } = useApp();
  const days = useMemo(() => nextDates(now(), 14).filter((d) => d >= movie.releaseDate).slice(0, 7), [movie]);
  const [chosen, setChosen] = useState('');
  const day = days.includes(chosen) ? chosen : days[0] ?? '';
  const groups = useMemo(() => showsForMovie(catalog, movie.id, city, day), [catalog, movie, city, day]);
  const today = dateKey(new Date(now()).toISOString());
  const released = movie.releaseDate <= today;

  const tag = (show: Showtime): string | null => {
    const layout = catalog.layouts.find((l) => l.id === show.layoutId); if (!layout) return null;
    const seats = buildSeats(layout, show);
    const fill = occupancy(seats, simulatedAvailability(show, layout, seats), bookedSeatIds(show.id));
    return fill >= 0.75 ? 'Almost full' : fill >= 0.55 ? 'Filling fast' : null;
  };
  const priceFrom = (show: Showtime): number => Math.min(...Object.values(catalog.layouts.find((l) => l.id === show.layoutId)?.categories ?? { x: { label: '', price: 0 } }).map((c) => c.price)) + show.surcharge;
  const elsewhere = CITIES.filter((c) => c !== city && movie.cities.includes(c));

  return (
    <>
      <section className="movie-head"><div className="wrap movie-head__inner">
        <img className="movie-head__poster" src={movie.poster} alt={movie.posterAlt} width={300} height={450} />
        <div>
          <h1>{movie.title}</h1>
          <ul className="facts"><li>{movie.language}</li><li>{movie.genres.join(', ')}</li><li>{runtimeLabel(movie.runtimeMinutes)}</li><li>Rated {movie.certificate}</li></ul>
          <p className="rating-line"><Rating value={movie.rating} /><span className="tag">Demo rating</span></p>
          <p className="movie-head__synopsis">{movie.synopsis}</p>
          {released ? null : <p className="tag tag--soon">Opens {formatDate(`${movie.releaseDate}T12:00:00+05:30`)}. Bookings open from that day.</p>}
        </div>
      </div></section>
      <div className="wrap">
        <section className="booking-panel" aria-labelledby="book-title">
          <h2 id="book-title">Showtimes in {city}</h2>
          {days.length === 0 ? <EmptyPanel title="No showtimes yet" text="Showtimes appear once the film opens." /> : (
            <div>
              <div className="date-strip" role="group" aria-label="Choose a date">
                {days.map((d) => <button key={d} type="button" className="date-chip" aria-pressed={d === day} onClick={() => setChosen(d)}>{d === today ? 'Today' : formatDate(`${d}T12:00:00+05:30`)}</button>)}
              </div>
              <div className="shows" aria-live="polite">
                {groups.length === 0 ? (
                  <EmptyPanel title={`Not showing in ${city}`} text={`${movie.title} is playing in ${movie.cities.join(', ')}.`}>
                    {elsewhere.map((c) => <button key={c} type="button" className="btn btn--small" onClick={() => setCity(c)}>Switch to {c}</button>)}
                  </EmptyPanel>
                ) : groups.map((g) => (
                  <section className="cinema" key={g.venue.id} aria-label={g.venue.name}>
                    <div className="cinema__head"><h3>{g.venue.name}</h3><p>{g.venue.address}{g.venue.accessible ? ', step-free access' : ''}</p></div>
                    <ul className="time-list">
                      {g.shows.map((s) => {
                        const t = tag(s);
                        const body = <><span className="time-chip__time">{formatTime(s.startsAt)}</span><span className="time-chip__meta">Screen {s.screen}, from {inr(priceFrom(s))}</span>{t ? <span className="time-chip__tag">{t}</span> : null}</>;
                        return <li key={s.id}>{hasStarted(s, now()) ? <span className="time-chip time-chip--past">{body}<span className="time-chip__tag">Started</span></span> : <Link className="time-chip" to={`/seats/${encodeURIComponent(s.id)}`}>{body}</Link>}</li>;
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          )}
        </section>
        <section className="section" aria-labelledby="about-title"><h2 id="about-title">About the film</h2>
          <dl className="detail-list"><dt>Director</dt><dd>{movie.director}</dd><dt>Cast</dt><dd>{movie.cast.join(', ')}</dd><dt>Now playing in</dt><dd>{movie.cities.join(', ')}</dd></dl></section>
        <Reviews catalog={catalog} movie={movie} />
      </div>
    </>
  );
}

function Reviews({ catalog, movie }: { catalog: Catalog; movie: Movie }) {
  const announce = useAnnounce();
  const [mine, setMine] = useStoredState<Review[]>('reviews', [], isReviews);
  const list = [...mine.filter((r) => r.movieId === movie.id), ...catalog.reviews.filter((r) => r.movieId === movie.id)];
  const [rating, setRating] = useState('');
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const bad = { rating: !rating, name: name.trim().length < 2, body: body.trim().length < 20 };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problems = [bad.rating && 'Choose a rating.', bad.name && 'Enter a display name of at least 2 characters.', bad.body && 'Write at least 20 characters.'].filter((p): p is string => typeof p === 'string');
    setErrors(problems);
    if (problems.length) return;
    const text = body.trim();
    setMine([{ id: `rv-local-${Date.now()}`, movieId: movie.id, title: text.slice(0, 40) + (text.length > 40 ? '…' : ''), rating: Number(rating), author: name.trim(), body: text, date: dateKey(new Date(now()).toISOString()), demo: false }, ...mine]);
    setRating(''); setName(''); setBody(''); announce('Your review was added.');
  };
  const shown = errors.length > 0;
  return (
    <section className="section" aria-labelledby="reviews-title">
      <h2 id="reviews-title">Reviews</h2>
      <p className="help">Sample reviews are demonstration data. Reviews you write stay on this device.</p>
      <ul className="review-list">
        {list.map((r) => (
          <li className="review" key={r.id}>
            <p className="review__head"><strong>{r.title}</strong><span className="rating" role="img" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}</span></p>
            <p>{r.body}</p>{/* React escapes text, so a review containing HTML is shown as plain text */}
            <p className="review__by">{r.author}, {formatDate(`${r.date}T12:00:00+05:30`)}<span className="tag">{r.demo ? 'Sample review' : 'Written on this device'}</span></p>
          </li>
        ))}
      </ul>
      <h3>Write a review</h3>
      <form className="review-form" noValidate onSubmit={submit}>
        <div className="field"><label htmlFor="rv-rating">Your rating</label>
          <select id="rv-rating" required value={rating} aria-invalid={shown && bad.rating ? true : undefined} onChange={(e) => setRating(e.target.value)}><option value="">Choose</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}</select></div>
        <div className="field"><label htmlFor="rv-name">Display name</label>
          <input id="rv-name" type="text" maxLength={40} autoComplete="nickname" required value={name} aria-invalid={shown && bad.name ? true : undefined} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field field--wide"><label htmlFor="rv-body">Your review</label>
          <textarea id="rv-body" rows={4} maxLength={500} required aria-describedby="rv-help" value={body} aria-invalid={shown && bad.body ? true : undefined} onChange={(e) => setBody(e.target.value)} />
          <p id="rv-help" className="help">20 to 500 characters, plain text.</p></div>
        <p className="form-error" role="alert">{errors.join(' ')}</p>
        <button type="submit" className="btn">Post review</button>
      </form>
    </section>
  );
}
