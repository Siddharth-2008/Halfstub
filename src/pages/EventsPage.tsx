import { useMemo } from 'react';
import { useUrlText } from '../hooks/useUrlText';
import { useSearchParams } from 'react-router-dom';
import type { Catalog } from '../core/services/catalog';
import { eventCriteriaFrom, filterEvents, type EventCriteria, type EventSort } from '../core/services/filters';
import { now } from '../core/services/storage';
import { dateKey, unique } from '../core/utils';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { EventRow } from '../components/common/Cards';

export const EventsPage = () => <CatalogGate>{(catalog) => <Events catalog={catalog} />}</CatalogGate>;

function Events({ catalog }: { catalog: Catalog }) {
  useDocumentTitle('Events');
  const { city, events } = useApp();
  const [params, setParams] = useSearchParams();
  const all = params.get('all') === '1';
  const when = params.get('when') ?? 'any';
  const base = eventCriteriaFrom(params);
  const criteria: EventCriteria = useMemo(() => {
    const days = when === 'any' ? 0 : Number(when);
    return { ...base, city: all ? '' : city, from: days ? dateKey(new Date(now()).toISOString()) : '', to: days ? dateKey(new Date(now() + days * 86_400_000).toISOString()) : '' };
  }, [params, all, city, when]);                                      // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => filterEvents(events, criteria).filter((e) => Date.parse(e.end) > now()), [events, criteria]);
  const categories = useMemo(() => unique(events.map((e) => e.category)).sort(), [events]);

  const search = useUrlText(criteria.q, (v) => set('q', v));
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === '' || (key === 'when' && value === 'any') || (key === 'booking' && value === 'any') || (key === 'sort' && value === 'soonest') || (key === 'all' && value === '0')) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const clear = () => setParams({}, { replace: true });

  return (
    <>
      <div className="page-head page-head--events"><div className="wrap"><h1>Events</h1><p>{all ? 'Live events in every city.' : `Live events in ${city}. Change your city from the menu at the top.`}</p></div></div>
      <div className="wrap">
        <form className="filters" role="search" aria-label="Filter events" onSubmit={(e) => e.preventDefault()}>
          <div className="field field--grow"><label htmlFor="e-q">Search</label><input id="e-q" type="search" value={search.value} placeholder="Event, venue or organizer" autoComplete="off" onChange={(e) => search.onChange(e.target.value)} onKeyDown={search.onKeyDown} onBlur={search.onBlur} /></div>
          <div className="field"><label htmlFor="e-category">Category</label><select id="e-category" value={criteria.category} onChange={(e) => set('category', e.target.value)}><option value="">Any category</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field"><label htmlFor="e-when">When</label><select id="e-when" value={when} onChange={(e) => set('when', e.target.value)}><option value="any">Any date</option><option value="7">Next 7 days</option><option value="30">Next 30 days</option></select></div>
          <div className="field"><label htmlFor="e-max">Price</label><select id="e-max" value={criteria.maxPrice ?? ''} onChange={(e) => set('max', e.target.value)}><option value="">Any price</option>{[200, 500, 1000, 2500].map((p) => <option key={p} value={p}>From ₹{p} or less</option>)}</select></div>
          <div className="field"><label htmlFor="e-booking">Booking</label><select id="e-booking" value={criteria.booking} onChange={(e) => set('booking', e.target.value)}><option value="any">Any style</option><option value="seats">Choose your seat</option><option value="tickets">General tickets</option></select></div>
          <div className="field"><label htmlFor="e-sort">Sort by</label><select id="e-sort" value={criteria.sort} onChange={(e) => set('sort', e.target.value as EventSort)}><option value="soonest">Soonest first</option><option value="price">Lowest price</option><option value="title">Title, A to Z</option></select></div>
          <div className="field field--check"><input id="e-all" type="checkbox" checked={all} onChange={(e) => set('all', e.target.checked ? '1' : '0')} /><label htmlFor="e-all">Show every city</label></div>
          <button type="button" className="btn btn--ghost btn--small" onClick={clear}>Clear filters</button>
        </form>
        <p className="result-count" role="status">{found.length} {found.length === 1 ? 'event' : 'events'}{criteria.city ? ` in ${criteria.city}` : ' in every city'}</p>
        <div className="results">
          {found.length ? <div className="event-list">{found.map((e) => <EventRow key={e.id} event={e} catalog={catalog} level="h2" />)}</div>
            : <EmptyPanel title="No events match" text="Try another date range or show every city."><button type="button" className="btn" onClick={clear}>Clear all filters</button></EmptyPanel>}
        </div>
      </div>
    </>
  );
}
