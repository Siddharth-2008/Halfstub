import type { SeatView } from '../../../core/types/domain';
import type { HallShape } from '../../../core/hall';

const noRaycast = () => null;
interface Props { views: SeatView[][]; hall: HallShape; selected: ReadonlySet<string>; highlight: ReadonlySet<string>; hover: string | null; cursor: string; focusRing: boolean }

/**
 * Extra shapes that tell a seat's state without relying on colour:
 *   selected    -> an orange pin floating above the seat
 *   suggested   -> a gold ring on the floor and a gold diamond above
 *   held        -> an amber ring and a flat amber disc above
 *   cursor/hover-> a white ring (the keyboard cursor also has a taller ring)
 * Markers never take part in mouse picking (raycast is disabled), so they cannot get in the way of clicking a seat.
 */
export function Markers({ views, hall, selected, highlight, hover, cursor, focusRing }: Props) {
  const flat = views.flat();
  const at = (id: string) => hall.byId.get(id);
  const ring = (key: string, id: string, color: string, radius = 0.45, tube = 0.035) => {
    const p = at(id); if (!p) return null;
    return <mesh key={key} position={[p.x, p.y + 0.04, p.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}><torusGeometry args={[radius, tube, 8, 28]} /><meshBasicMaterial color={color} /></mesh>;
  };
  return (
    <group>
      {flat.filter((v) => selected.has(v.id)).map((v) => {
        const p = at(v.id); if (!p) return null;
        return <mesh key={`pin-${v.id}`} position={[p.x, p.y + 1.75, p.z]} rotation={[Math.PI, 0, 0]} raycast={noRaycast}><coneGeometry args={[0.13, 0.34, 14]} /><meshBasicMaterial color="#f25c2a" /></mesh>;
      })}
      {flat.filter((v) => selected.has(v.id)).map((v) => ring(`sel-${v.id}`, v.id, '#f25c2a', 0.4, 0.03))}
      {[...highlight].map((id) => ring(`hl-${id}`, id, '#ffd98a', 0.5, 0.05))}
      {[...highlight].map((id) => { const p = at(id); return p ? <mesh key={`star-${id}`} position={[p.x, p.y + 1.55, p.z]} raycast={noRaycast}><octahedronGeometry args={[0.15]} /><meshBasicMaterial color="#ffd98a" /></mesh> : null; })}
      {flat.filter((v) => v.status === 'held').map((v) => ring(`held-${v.id}`, v.id, '#f4b03e', 0.42, 0.04))}
      {flat.filter((v) => v.status === 'held').map((v) => { const p = at(v.id); return p ? <mesh key={`disc-${v.id}`} position={[p.x, p.y + 1.4, p.z]} raycast={noRaycast}><cylinderGeometry args={[0.16, 0.16, 0.03, 18]} /><meshBasicMaterial color="#f4b03e" /></mesh> : null; })}
      {hover ? ring('hover', hover, '#ffffff', 0.55, 0.03) : null}
      {focusRing && cursor ? ring('cursor', cursor, '#ffffff', 0.62, 0.06) : null}
    </group>
  );
}
