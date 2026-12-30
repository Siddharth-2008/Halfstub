import { Link, useParams } from 'react-router-dom';
import { findLayout } from '../core/services/catalog';
import { describeShow, hasStarted, resolveShow } from '../core/services/shows';
import { now } from '../core/services/storage';
import { formatDate, formatTime } from '../core/utils';
import { SeatProvider } from '../context/SeatContext';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate, EmptyPanel } from '../components/common/States';
import { SeatPicker } from '../components/seats/SeatPicker';

/** The seat page. A show id in the address (for example /seats/sh~mv-night-mail~vn-kanaka~2026-12-14~1600~3) says exactly which show this is. */
export default function SeatsPage() {
  const { showId = '' } = useParams();
  useDocumentTitle('Choose your seats');
  return (
    <CatalogGate>
      {(catalog) => {
        const show = resolveShow(catalog, showId);
        const info = show ? describeShow(catalog, show) : null;
        const layout = show ? findLayout(catalog, show.layoutId) : undefined;
        if (!show || !info || !layout) return <div className="wrap"><EmptyPanel title="We could not find that show" text="The link may be old or incomplete. Pick a film and showtime again."><Link className="btn" to="/movies">Browse movies</Link></EmptyPanel></div>;
        if (hasStarted(show, now())) return <div className="wrap"><EmptyPanel title="This show has already started" text="Seats can only be booked before the show begins."><Link className="btn" to={info.backHref}>See other showtimes</Link></EmptyPanel></div>;
        return (
          // key={show.id}: opening a different show builds a fresh seat state instead of reusing the old one
          <SeatProvider key={show.id} show={show} layout={layout} title={info.title} venueName={info.venue.name} backHref={info.backHref} snapshot={info.snapshot}>
            <div className="show-bar"><div className="wrap">
              <Link className="back-link" to={info.backHref}>Back to showtimes</Link>
              <h1>{info.title}</h1>
              <p className="show-bar__meta">{info.venue.name}, {show.kind === 'movie' ? `Screen ${show.screen}` : 'Reserved seating'}, {formatDate(show.startsAt)}, {formatTime(show.startsAt)}</p>
            </div></div>
            <SeatPicker />
          </SeatProvider>
        );
      }}
    </CatalogGate>
  );
}
