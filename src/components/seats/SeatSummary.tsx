import { MAX_SEATS } from '../../core/services/booking';
import { inr, plural } from '../../core/utils';
import { useSeats } from '../../context/SeatContext';

/** The persistent booking summary: a side card on wide screens and a slim bar at the bottom on phones. */
export function SeatSummary() {
  const api = useSeats();
  const n = api.chosen.length;
  return (
    <aside className="summary" aria-labelledby="summary-title">
      <h2 id="summary-title">Your seats</h2>
      <p className="summary__count">{n === 0 ? `Choose up to ${MAX_SEATS} seats.` : `${plural(n, 'seat')} chosen`}</p>
      {n > 0 ? <ul className="chip-list">{api.chosen.map((s) => <li className="chip" key={s.id}><span>{s.id}</span><button type="button" className="chip__remove" aria-label={`Remove seat ${s.id}`} onClick={() => api.remove(s.id)}>×</button></li>)}</ul> : null}
      {n > 0 ? (
        <dl className="summary__lines">
          {api.lines.flatMap((l) => [<dt key={`${l.label}t`}>{l.label}, {l.qty} x {inr(l.unitPrice)}</dt>, <dd key={`${l.label}d`}>{inr(l.qty * l.unitPrice)}</dd>])}
          <dt>Booking fee (fictional)</dt><dd>{inr(api.totals.fee)}</dd><dt className="summary__total">Total</dt><dd className="summary__total">{inr(api.totals.total)}</dd>
        </dl>
      ) : null}
      <button type="button" className="btn btn--primary btn--block" disabled={n === 0} onClick={api.checkout}>{n ? `Continue, ${inr(api.totals.total)}` : 'Continue'}</button>
      {n > 0 ? <button type="button" className="link-button" onClick={api.clear}>Clear selection</button> : null}
      <p className="summary__note">Seats are held for you when you continue. Payment is simulated.</p>
    </aside>
  );
}
