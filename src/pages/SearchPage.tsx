import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { defaultEventCriteria, defaultMovieCriteria, filterEvents, filterMovies } from '../core/services/filters';
import { now } from '../core/services/storage';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { EventRow, MovieCard } from '../components/common/Cards';

export const SearchPage = () => <CatalogGate>{(catalog) => <Search catalog={catalog} />}</CatalogGate>;

function Search({ catalog }: { catalog: Catalog }) {
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  useDocumentTitle(q ? `Search: ${q}` : 'Search');
  const { events } = useApp();
  const movies = useMemo(() => (q ? filterMovies(catalog.movies, { ...defaultMovieCriteria, q }) : []), [catalog, q]);
  const found = useMemo(() => (q ? filterEvents(events, { ...defaultEventCriteria, q }).filter((e) => Date.parse(e.end) > now()) : []), [events, q]);
  const total = movies.length + found.length;
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>{q ? `Results for "${q}"` : 'Search'}</h1>
        <p role="status">{q ? `${total} ${total === 1 ? 'result' : 'results'} across movies and events in every city.` : 'Type something into the search box at the top of the page.'}</p></div></div>
      <div className="wrap">
        {q && total === 0 ? <EmptyPanel title="Nothing matched" text="Check the spelling, or browse everything instead."><Link className="btn" to="/movies?all=1">Browse movies</Link><Link className="btn btn--ghost" to="/events?all=1">Browse events</Link></EmptyPanel> : null}
        {movies.length ? <section className="section" aria-labelledby="s-movies"><h2 id="s-movies">Movies ({movies.length})</h2><div className="poster-grid">{movies.map((m) => <MovieCard key={m.id} movie={m} />)}</div></section> : null}
        {found.length ? <section className="section" aria-labelledby="s-events"><h2 id="s-events">Events ({found.length})</h2><div className="event-list">{found.map((e) => <EventRow key={e.id} event={e} catalog={catalog} />)}</div></section> : null}
      </div>
    </>
  );
}
