// Keyboard movement between seats. Shared by the 2D map and the 3D auditorium, so both behave identically.
import type { Seat } from './types/domain.js';

/** Where does the cursor go when `key` is pressed on seat `id`? Returns the new seat id, or null for keys we do not handle. */
export function moveSeat(seats: readonly (readonly Seat[])[], id: string, key: string, ctrl = false): string | null {
  const r = seats.findIndex((row) => row.some((s) => s.id === id));
  if (r < 0) return null;
  const i = (seats[r] as readonly Seat[]).findIndex((s) => s.id === id);
  let nr = r, ni = i;
  switch (key) {
    case 'ArrowLeft': ni = i - 1; break;
    case 'ArrowRight': ni = i + 1; break;
    case 'ArrowUp': nr = r - 1; break;
    case 'ArrowDown': nr = r + 1; break;
    case 'Home': if (ctrl) nr = 0; else ni = 0; break;
    case 'End': if (ctrl) nr = seats.length - 1; else ni = (seats[r] as readonly Seat[]).length - 1; break;
    default: return null;
  }
  nr = Math.min(seats.length - 1, Math.max(0, nr));
  const row = seats[nr] as readonly Seat[];
  ni = Math.min(row.length - 1, Math.max(0, ni));
  return (row[ni] as Seat).id;
}
