import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { defaultMovieCriteria, filterMovies } from '../core/services/filters';
import { recommendEvents } from '../core/services/recommend';
import { readBookings } from '../core/services/booking';
import { now } from '../core/services/storage';
import { CITIES, type City } from '../core/types/domain';
import { isCity } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { EventRow, MovieCard } from '../components/common/Cards';

export const HomePage = () => <CatalogGate>{(catalog) => <Home catalog={catalog} />}</CatalogGate>;

function Home({ catalog }: { catalog: Catalog }) {
  useDocumentTitle('Movies and live events, with seats you choose');
  const { city, setCity, events } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const popular = useMemo(() => filterMovies(catalog.movies, { ...defaultMovieCriteria, city, status: 'now-showing', sort: 'popular' }).slice(0, 4), [catalog, city]);
  const soon = useMemo(() => filterMovies(catalog.movies, { ...defaultMovieCriteria, city, status: 'upcoming', sort: 'newest' }), [catalog, city]);
  const picks = useMemo(() => recommendEvents(events, readBookings(), catalog.movies, city, now(), 3), [events, catalog, city]);
  const submit = (e: FormEvent) => { e.preventDefault(); navigate(`/search?q=${encodeURIComponent(q.trim())}`); };

  return (
    <>
      <section className="hero" aria-labelledby="hero-title"><div className="wrap hero__inner">
        <h1 id="hero-title">Pick a seat. Keep the stub.</h1>
        <p className="hero__lead">Movies and live events in Vijayawada, Guntur, Hyderabad and Bengaluru. Step inside the auditorium in 3D, pick your exact seat, and let Halfstub find the good ones.</p>
        <form className="hero-search" role="search" aria-label="Search from the home page" onSubmit={submit}>
          <div className="field"><label htmlFor="hero-city">Your city</label>
            <select id="hero-city" value={city} onChange={(e) => { if (isCity(e.target.value)) setCity(e.target.value as City); }}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field field--grow"><label htmlFor="hero-q">Search</label>
            <input id="hero-q" type="search" placeholder="A movie, an event or a venue" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <button className="btn btn--primary" type="submit">Search</button>
        </form>
        <ul className="chips">
          <li><Link className="chip-link" to="/movies?status=now-showing">Now showing</Link></li>
          <li><Link className="chip-link" to="/movies?status=upcoming">Opening soon</Link></li>
          <li><Link className="chip-link" to="/events">Live events</Link></li>
        </ul>
      </div></section>
      <div className="wrap">
        <section className="section" aria-labelledby="popular-title">
          <div className="section__head"><h2 id="popular-title">Popular in {city}</h2><Link to="/movies">All movies</Link></div>
          {popular.length ? <div className="poster-grid">{popular.map((m) => <MovieCard key={m.id} movie={m} />)}</div>
            : <EmptyPanel title="No films are showing in this city yet" text="Try another city from the menu at the top."><Link className="btn" to="/movies?all=1">See films in every city</Link></EmptyPanel>}
        </section>
        {soon.length ? <section className="section" aria-labelledby="soon-title">
          <div className="section__head"><h2 id="soon-title">Opening soon</h2><Link to="/movies?status=upcoming">See all</Link></div>
          <div className="poster-grid">{soon.map((m) => <MovieCard key={m.id} movie={m} />)}</div></section> : null}
        <section className="section" aria-labelledby="events-title">
          <div className="section__head"><h2 id="events-title">Recommended events</h2><Link to="/events">All events</Link></div>
          {picks.length ? <div className="event-list">{picks.map((p) => <div className="pick" key={p.event.id}><p className="pick__reason">{p.reason}</p><EventRow event={p.event} catalog={catalog} /></div>)}</div>
            : <EmptyPanel title="No upcoming events" text="Check back soon." />}
        </section>
        <section className="section how" aria-labelledby="how-title"><h2 id="how-title">Choose your seat like you are already inside</h2>
          <ul className="how__list">
            <li><h3>Walk into the auditorium</h3><p>Turn, zoom and look around a real 3D hall. Click the exact seat you want.</p></li>
            <li><h3>See the view</h3><p>Switch to the view from your seat and see how far from the screen you will be.</p></li>
            <li><h3>Seats together, within budget</h3><p>Say how many of you are coming. We only suggest seats that touch, and we explain why.</p></li>
          </ul></section>
      </div>
    </>
  );
}
