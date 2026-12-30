import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { moveSeat } from '../../core/seatnav';
import { seatLabel } from '../../core/services/seatmap';
import { inr } from '../../core/utils';
import { STATUS_TEXT, useSeats } from '../../context/SeatContext';

/** A small chair drawn with SVG shapes. The same shape is used for the seats and the legend, so they always match. */
export function ChairIcon({ className = 'chair' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect className="chair__arm" x="2.5" y="15" width="6" height="19" rx="3" /><rect className="chair__arm" x="31.5" y="15" width="6" height="19" rx="3" />
      <path className="chair__back" d="M9 8Q9 3 14 3H26Q31 3 31 8V22H9Z" /><rect className="chair__seat" x="8" y="22.5" width="24" height="11" rx="3.5" />
    </svg>
  );
}

/** The classic 2D seat map. It is the complete keyboard and screen-reader path: the 3D view is an extra, not a replacement. */
export function SeatMap2D() {
  const api = useSeats();
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const onKey = (e: KeyboardEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLButtonElement>('button.seat')?.dataset['seat'];
    if (!id) return;
    const next = moveSeat(api.seats, id, e.key, e.ctrlKey);
    if (!next) return;
    e.preventDefault();
    api.setCursor(next);
    buttons.current.get(next)?.focus();                            // move the real keyboard focus to the new seat
  };

  let lastCategory = '';
  return (
    <div className="seatmap-scroll">
      <div className="stage" aria-hidden="true"><span>{api.layout.stageLabel} this way</span></div>
      <div className="seatmap" role="group" aria-label="Seat map. Use the arrow keys to move between seats and Space or Enter to select."
        style={{ '--cols': Math.max(...api.layout.rows.map((r) => r.seats)), '--aisles': Math.max(...api.layout.rows.map((r) => r.aisleAfter.length)) } as CSSProperties} onKeyDown={onKey}>
        {api.views.map((row, r) => {
          const def = api.layout.rows[r];
          if (!def) return null;
          const band = def.category !== lastCategory ? api.layout.categories[def.category] : undefined;
          lastCategory = def.category;
          const blocks: (typeof row)[] = [];
          row.forEach((seat) => { (blocks[seat.block] ??= []).push(seat); });
          return (
            <div key={def.label}>
              {band ? <p className="seatmap__band" aria-hidden="true">{band.label}, {inr(band.price + api.show.surcharge)}</p> : null}
              <div className="seat-row" role="group" aria-label={`Row ${def.label}`}>
                <span className="seat-row__label" aria-hidden="true">{def.label}</span>
                {blocks.map((block, b) => (
                  <div className="seat-block" key={b}>
                    {block.map((seat) => {
                      const unavailable = seat.status === 'booked' || seat.status === 'held' || seat.status === 'unavailable';
                      const t = seat.position[1] > 1 ? (seat.position[0] - (seat.position[1] - 1) / 2) / ((seat.position[1] - 1) / 2) : 0;
                      return (
                        <button key={seat.id} type="button" className={`seat${api.highlight.has(seat.id) ? ' is-suggested' : ''}${api.cursor === seat.id ? ' is-cursor' : ''}`}
                          ref={(el) => { if (el) buttons.current.set(seat.id, el); else buttons.current.delete(seat.id); }}
                          data-seat={seat.id} data-status={seat.status} data-tier={api.tiers[seat.category] ?? 1} data-kind={seat.kind}
                          aria-pressed={seat.status === 'selected'} aria-disabled={unavailable || undefined}
                          aria-label={`${seatLabel(seat)}, ${seat.categoryLabel}, ${inr(seat.price)}, ${seat.kind === 'accessible' ? 'wheelchair space, ' : ''}${unavailable ? STATUS_TEXT[seat.status] : 'available'}`}
                          tabIndex={api.cursor === seat.id ? 0 : -1} style={{ '--t': t.toFixed(2) } as CSSProperties}
                          onClick={() => api.toggle(seat.id)} onMouseEnter={() => api.setHover(seat.id)} onMouseLeave={() => api.setHover(null)} onFocus={() => api.setCursor(seat.id)}>
                          <ChairIcon /><span className="seat__number" aria-hidden="true">{seat.number}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
                <span className="seat-row__label" aria-hidden="true">{def.label}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
