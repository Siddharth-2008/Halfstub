import { useMemo } from 'react';
import { useUrlText } from '../hooks/useUrlText';
import { Link, useSearchParams } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { filterMovies, movieCriteriaFrom, type MovieSort } from '../core/services/filters';
import { unique } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { MovieCard } from '../components/common/Cards';

export const MoviesPage = () => <CatalogGate>{(catalog) => <Movies catalog={catalog} />}</CatalogGate>;

function Movies({ catalog }: { catalog: Catalog }) {
  useDocumentTitle('Movies');
  const { city } = useApp();
  const [params, setParams] = useSearchParams();                     // the filters live in the address bar, so a view can be shared
  const all = params.get('all') === '1';
  const base = movieCriteriaFrom(params);
  const criteria = useMemo(() => ({ ...base, city: all ? ('' as const) : city }), [params, all, city]);   // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => filterMovies(catalog.movies, criteria), [catalog, criteria]);
  const genres = useMemo(() => unique(catalog.movies.flatMap((m) => m.genres)).sort(), [catalog]);
  const languages = useMemo(() => unique(catalog.movies.map((m) => m.language)).sort(), [catalog]);

  const search = useUrlText(criteria.q, (v) => set('q', v));
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === '' || (key === 'status' && value === 'all') || (key === 'sort' && value === 'popular') || (key === 'all' && value === '0')) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const clear = () => setParams({}, { replace: true });

  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Movies</h1><p>{all ? 'Films in every city.' : `Playing in ${city}. Change your city from the menu at the top.`}</p></div></div>
      <div className="wrap">
        <form className="filters" role="search" aria-label="Filter movies" onSubmit={(e) => e.preventDefault()}>
          <div className="field field--grow"><label htmlFor="f-q">Search</label><input id="f-q" type="search" value={search.value} placeholder="Title, cast or director" autoComplete="off" onChange={(e) => search.onChange(e.target.value)} onKeyDown={search.onKeyDown} onBlur={search.onBlur} /></div>
          <div className="field"><label htmlFor="f-genre">Genre</label><select id="f-genre" value={criteria.genre} onChange={(e) => set('genre', e.target.value)}><option value="">Any genre</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div className="field"><label htmlFor="f-language">Language</label><select id="f-language" value={criteria.language} onChange={(e) => set('language', e.target.value)}><option value="">Any language</option>{languages.map((l) => <option key={l}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="f-max">Price</label><select id="f-max" value={criteria.maxPrice ?? ''} onChange={(e) => set('max', e.target.value)}><option value="">Any price</option>{[150, 180, 200, 250].map((p) => <option key={p} value={p}>From ₹{p} or less</option>)}</select></div>
          <div className="field"><label htmlFor="f-sort">Sort by</label>
            <select id="f-sort" value={criteria.sort} onChange={(e) => set('sort', e.target.value as MovieSort)}>
              <option value="popular">Most popular</option><option value="newest">Newest</option><option value="title">Title, A to Z</option><option value="price">Lowest price</option><option value="runtime">Shortest</option></select></div>
          <div className="field field--row"><div className="segmented" role="group" aria-label="Show">
            {([['all', 'All'], ['now-showing', 'Now showing'], ['upcoming', 'Opening soon']] as const).map(([v, t]) => (
              <label className="segmented__item" key={v}><input type="radio" name="status" value={v} checked={criteria.status === v} onChange={() => set('status', v)} /><span>{t}</span></label>))}</div></div>
          <div className="field field--check"><input id="f-all" type="checkbox" checked={all} onChange={(e) => set('all', e.target.checked ? '1' : '0')} /><label htmlFor="f-all">Show every city</label></div>
          <button type="button" className="btn btn--ghost btn--small" onClick={clear}>Clear filters</button>
        </form>
        <p className="result-count" role="status">{found.length} {found.length === 1 ? 'movie' : 'movies'}{criteria.city ? ` in ${criteria.city}` : ' in every city'}</p>
        <div className="results">
          {found.length ? <div className="poster-grid">{found.map((m) => <MovieCard key={m.id} movie={m} level="h2" />)}</div>
            : <EmptyPanel title="No movies match" text="Try removing a filter or searching for something else."><button type="button" className="btn" onClick={clear}>Clear all filters</button></EmptyPanel>}
        </div>
        <p><Link to="/events">Looking for live events?</Link></p>
      </div>
    </>
  );
}
