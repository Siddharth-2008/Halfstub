import { useSeats } from '../../context/SeatContext';

/** A small overhead plan of the hall. Dots show each seat's state; clicking one moves the 3D camera to that part of the hall. */
export function Minimap({ onPick }: { onPick: (id: string) => void }) {
  const api = useSeats();
  const { bounds } = api.hall;
  const pad = 1.2, w = bounds.maxX - bounds.minX + pad * 2, h = bounds.maxZ - Math.min(0, bounds.minZ) + pad * 2 + 1;
  const x0 = bounds.minX - pad, z0 = Math.min(0, bounds.minZ) - pad - 0.5;
  return (
    <svg className="minimap" viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      <rect className="minimap__screen" x={w * 0.15} y={0.1} width={w * 0.7} height={0.5} rx={0.25} />
      {api.views.flat().map((v) => {
        const p = api.hall.byId.get(v.id); if (!p) return null;
        return <circle key={v.id} className="minimap__seat" data-seat={v.id} data-status={v.status} data-hl={api.highlight.has(v.id) || undefined} data-cursor={api.cursor === v.id || undefined}
          cx={p.x - x0} cy={p.z - z0} r={0.34} onClick={() => onPick(v.id)} />;
      })}
    </svg>
  );
}
