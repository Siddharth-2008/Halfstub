import { describeView } from '../../core/viewinfo';
import { inr } from '../../core/utils';
import { STATUS_TEXT, useSeats } from '../../context/SeatContext';

/** Details for the seat under the pointer, or the keyboard cursor: row, number, category, price, availability and what you will see. */
export function SeatInfoPanel({ className = '' }: { className?: string }) {
  const api = useSeats();
  const id = api.hover ?? api.cursor;
  const seat = api.viewById.get(id);
  const place = api.hall.byId.get(id);
  if (!seat || !place) return <div className={`seat-panel ${className}`} aria-hidden="true"><p>Hover over or focus a seat to see its details.</p></div>;
  const view = describeView(seat, place);
  const recommended = api.highlight.has(id);
  return (
    <div className={`seat-panel ${className}`} data-status={seat.status} aria-hidden="true">
      <p className="seat-panel__id">Row {seat.row}, seat {seat.number}<span className={`seat-panel__status seat-panel__status--${seat.status}`}>{STATUS_TEXT[seat.status]}</span></p>
      <p className="seat-panel__line"><strong>{seat.categoryLabel}</strong>, {inr(seat.price)}{seat.kind === 'accessible' ? ', wheelchair space' : ''}</p>
      <dl className="seat-panel__view">
        <div><dt>From the screen</dt><dd>{view.distanceM} m</dd></div><div><dt>Off centre</dt><dd>{Math.abs(view.offsetSeats) < 0.75 ? 'Centred' : `${Math.abs(view.offsetSeats)} seats ${view.offsetSeats < 0 ? 'left' : 'right'}`}</dd></div>
        <div><dt>Look up</dt><dd>{view.elevationDeg}°</dd></div><div><dt>View</dt><dd>{view.quality}</dd></div>
      </dl>
      <p className="seat-panel__sum">{view.summary}{recommended ? ' Recommended for you.' : ''}</p>
    </div>
  );
}
