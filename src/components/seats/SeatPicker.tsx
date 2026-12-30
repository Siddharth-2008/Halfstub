import { lazy, Suspense } from 'react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { LoadingPanel } from '../common/States';
import { useSeats } from '../../context/SeatContext';
import { Legend } from './Legend';
import { SeatFinder } from './SeatFinder';
import { SeatInfoPanel } from './SeatInfoPanel';
import { SeatMap2D } from './SeatMap2D';
import { SeatSummary } from './SeatSummary';

// Three.js is big. It is downloaded only when the 3D view is actually shown.
const Auditorium3D = lazy(() => import('./Auditorium3D'));

/** The whole seat-selection experience: the finder, the 2D/3D map with its legend and details, and the booking summary. */
export function SeatPicker() {
  const api = useSeats();
  const is3D = api.mode === '3d';
  const fallback = (
    <div className="state state--error" role="alert"><h3>The 3D view could not start</h3><p>The 2D map has everything you need and keeps your seats.</p>
      <button type="button" className="btn" onClick={() => api.setMode('2d')}>Use the 2D map</button></div>
  );
  return (
    <div className="wrap seats-layout">
      <div className="seats-main">
        <SeatFinder />
        <section className="map-card" aria-labelledby="map-title">
          <div className="map-card__head">
            <h2 id="map-title">Choose your seats</h2>
            <div className="view-toggle" role="group" aria-label="Seat map view">
              <button type="button" id="view-2d" aria-pressed={!is3D} onClick={() => api.setMode('2d')}>2D map</button>
              <button type="button" id="view-3d" aria-pressed={is3D} disabled={!api.canUse3D} onClick={() => api.setMode('3d')} title={api.canUse3D ? undefined : 'Your browser cannot show 3D graphics'}>3D auditorium</button>
            </div>
          </div>
          {!api.canUse3D ? <p className="help">3D graphics are not available in this browser, so the 2D map is shown.</p> : null}
          <Legend />
          {is3D
            ? <ErrorBoundary label="the 3D auditorium" fallback={fallback}><Suspense fallback={<LoadingPanel text="Building the auditorium…" />}><Auditorium3D /></Suspense></ErrorBoundary>
            : <><SeatMap2D /><p className="seatmap-hint">Swipe sideways to see the whole hall, or switch to the 3D auditorium.</p><SeatInfoPanel /></>}
          <p className="map-status" role="status">{api.message}</p>
        </section>
      </div>
      <SeatSummary />
    </div>
  );
}
