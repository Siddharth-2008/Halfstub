import { inr } from '../../core/utils';
import { useSeats } from '../../context/SeatContext';
import { ChairIcon } from './SeatMap2D';

/** Explains every seat state and category. Each state has a shape or pattern as well as a colour. */
export function Legend() {
  const api = useSeats();
  const cats = Object.entries(api.layout.categories).sort((a, b) => a[1].price - b[1].price);
  const item = (status: string, text: string, extra?: string) => <li><span className="legend__seat" data-status={status} data-kind={extra} aria-hidden="true"><ChairIcon /></span>{text}</li>;
  return (
    <div className="legend">
      <ul className="legend__list" aria-label="Seat categories">{cats.map(([id, c]) => <li key={id}><span className="legend__seat" data-status="available" data-tier={api.tiers[id] ?? 1} aria-hidden="true"><ChairIcon /></span>{c.label}, {inr(c.price + api.show.surcharge)}</li>)}</ul>
      <ul className="legend__list" aria-label="Seat states">
        {item('available', 'Available')}{item('selected', 'Your seats')}{item('booked', 'Booked')}{item('held', 'Held in another tab')}{item('unavailable', 'Not available')}{item('available', 'Wheelchair space', 'accessible')}
        <li><span className="legend__seat legend__seat--suggested" aria-hidden="true"><ChairIcon /></span>Suggested</li>
      </ul>
    </div>
  );
}
