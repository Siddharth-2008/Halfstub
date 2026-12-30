// "What will I see from this seat?" in plain numbers and words, for the seat information panel.
import type { Seat } from './types/domain.js';
import type { Placement } from './hall.js';
import { HALL } from './hall.js';
import { centreScore, centreWord, depthOf, rowWord, seatScore } from './services/recommend.js';

export interface ViewInfo {
  distanceM: number;          // metres from the seat to the middle of the screen
  offsetSeats: number;        // negative = left of centre, positive = right (as seen facing the screen)
  angleDeg: number;           // how far off the middle line you sit, in degrees
  elevationDeg: number;       // how far up you look to the middle of the screen
  zone: string;               // "front rows", "middle rows"...
  quality: 'Excellent' | 'Good' | 'Decent' | 'Fair';
  summary: string;
}

export function describeView(seat: Seat, at: Placement): ViewInfo {
  const [i, n] = seat.position;
  const offsetSeats = i - (n - 1) / 2;
  const eyeY = at.y + HALL.eyeHeight;
  const dist = Math.hypot(at.x, at.z);
  const score = 0.6 * centreScore(seat) + 0.4 * seatScore(seat, 'balanced');
  const quality = score > 0.8 ? 'Excellent' : score > 0.62 ? 'Good' : score > 0.42 ? 'Decent' : 'Fair';
  const zone = rowWord(depthOf(seat)).split(',')[0] ?? '';
  return {
    distanceM: Math.round(dist * 10) / 10, offsetSeats: Math.round(offsetSeats * 10) / 10,
    angleDeg: Math.round((Math.atan2(Math.abs(at.x), at.z) * 180) / Math.PI), elevationDeg: Math.round((Math.atan2(HALL.screenCentreY - eyeY, dist) * 180) / Math.PI),
    zone, quality, summary: `${quality} view: ${zone}, ${centreWord(offsetSeats)}.`,
  };
}
