// The shape of the auditorium in metres. Pure maths: no Three.js and no React, so it is unit-tested and shared by the 3D scene,
// the minimap and the "view from your seat" information.
//
// Coordinates: the middle of the screen is the origin. +x is to the audience's right, +y is up, +z points from the screen toward the back wall.
// Rows are arcs of circles whose centre lies behind the screen, so every seat faces the screen and the rows curve gently, like a real cinema.
import type { Seat, SeatLayout } from './types/domain.js';

export const HALL = {
  frontGap: 4.2,         // metres from the screen to the first row
  centreDepth: 12,       // how far behind the screen the rows' circle centre is (bigger = flatter rows)
  rowPitch: 1.05,        // distance between rows
  riser: 0.28,           // each row stands this much higher than the one in front
  seatPitch: 0.66,       // seat centre to seat centre
  aisleGap: 1.0,         // extra width for each aisle
  eyeHeight: 1.05,       // eyes above the floor of the row, when seated
  screenCentreY: 2.7, screenBottomY: 1.1,
} as const;

export interface Placement { id: string; x: number; y: number; z: number; rotY: number; rowIndex: number; index: number; distance: number }
export interface HallShape {
  placements: Placement[];
  byId: Map<string, Placement>;
  screen: { width: number; height: number; centreY: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
}

export function placeSeats(seats: readonly (readonly Seat[])[], layout: SeatLayout): HallShape {
  const placements: Placement[] = [];
  seats.forEach((row, r) => {
    const def = layout.rows[r];
    const aisles = def?.aisleAfter.length ?? 0;
    const width = (row.length - 1) * HALL.seatPitch + aisles * HALL.aisleGap;
    const radius = HALL.centreDepth + HALL.frontGap + r * HALL.rowPitch;
    for (const seat of row) {
      const s = -width / 2 + (seat.number - 1) * HALL.seatPitch + seat.block * HALL.aisleGap;   // distance along the arc
      const phi = s / radius;
      const x = radius * Math.sin(phi), z = -HALL.centreDepth + radius * Math.cos(phi);
      placements.push({ id: seat.id, x, y: r * HALL.riser, z, rotY: phi, rowIndex: r, index: seat.number - 1, distance: Math.hypot(x, z) });
    }
  });
  const xs = placements.map((p) => p.x), zs = placements.map((p) => p.z);
  const frontRow = placements.filter((p) => p.rowIndex === 0);
  const frontWidth = frontRow.length ? Math.max(...frontRow.map((p) => p.x)) - Math.min(...frontRow.map((p) => p.x)) : 6;
  const width = Math.max(6, frontWidth * 0.95);
  return {
    placements, byId: new Map(placements.map((p) => [p.id, p])),
    screen: { width, height: Math.min(6.5, width / 2.2), centreY: HALL.screenCentreY },
    bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), maxY: Math.max(...placements.map((p) => p.y)) },
  };
}
