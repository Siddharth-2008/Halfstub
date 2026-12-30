import { useRef, useState, type KeyboardEvent } from 'react';
import { Canvas } from '@react-three/fiber';
import { moveSeat } from '../../core/seatnav';
import { seatLabel } from '../../core/services/seatmap';
import { inr } from '../../core/utils';
import { STATUS_TEXT, useSeats } from '../../context/SeatContext';
import { useReducedMotion } from '../../hooks/useEnvironment';
import { AuditoriumScene } from './scene/AuditoriumScene';
import type { RigApi } from './scene/CameraRig';
import { SeatInfoPanel } from './SeatInfoPanel';
import { Minimap } from './Minimap';

/**
 * The 3D auditorium. The canvas is for sighted pointer/touch use; everything it can do is also available from the buttons below it,
 * from the keyboard, and from the 2D map, so the 3D view never becomes the only way to book.
 */
export default function Auditorium3D() {
  const api = useSeats();
  const reduced = useReducedMotion();
  const rig = useRef<RigApi>(null);
  const [focused, setFocused] = useState(false);
  const [lost, setLost] = useState(false);

  const describe = (id: string): string => {
    const v = api.viewById.get(id);
    return v ? `${seatLabel(v)}, ${v.categoryLabel}, ${inr(v.price)}, ${STATUS_TEXT[v.status]}` : '';
  };
  const onKey = (e: KeyboardEvent) => {
    const next = moveSeat(api.seats, api.cursor, e.key, e.ctrlKey);
    if (next) { e.preventDefault(); api.setCursor(next); api.say(describe(next)); return; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); api.toggle(api.cursor); return; }
    if (e.key === 'v' || e.key === 'V') { rig.current?.goTo('seat', api.cursor); api.say('Viewing the screen from your seat.'); }
    else if (e.key === 'o' || e.key === 'O') { rig.current?.goTo('overview'); api.say('Overview of the hall.'); }
    else if (e.key === '+' || e.key === '=') rig.current?.zoom(0.8);
    else if (e.key === '-') rig.current?.zoom(1.25);
  };

  if (lost) return (
    <div className="state state--error" role="alert"><h3>The 3D view stopped</h3><p>Your graphics driver closed the 3D scene. The 2D map works the same way and keeps your seats.</p>
      <button type="button" className="btn" onClick={() => api.setMode('2d')}>Use the 2D map</button></div>
  );

  const btn = (label: string, onClick: () => void, opts: { disabled?: boolean; id?: string } = {}) => <button type="button" className="btn btn--small btn--ghost" onClick={onClick} disabled={opts.disabled} id={opts.id}>{label}</button>;
  return (
    <div className="auditorium">
      <div className={`auditorium__canvas${focused ? ' is-focused' : ''}`} tabIndex={0} role="group" aria-roledescription="3D seat map"
        aria-label="3D auditorium. Arrow keys move between seats, Space or Enter selects, V shows the view from the seat, O shows the whole hall."
        onKeyDown={onKey} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 42, near: 0.05, far: 160, position: [0, 12, 30] }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); setLost(true); })}
          onPointerMissed={() => api.setHover(null)} aria-hidden="true">
          <AuditoriumScene views={api.views} hall={api.hall} layout={api.layout} tiers={api.tiers} title={api.title} surcharge={api.show.surcharge}
            selected={api.selected} highlight={api.highlight} hover={api.hover} cursor={api.cursor} focusRing={focused} reduced={reduced}
            rigRef={rig} onHover={api.setHover} onPick={api.toggle} />
        </Canvas>
        <SeatInfoPanel className="seat-panel--3d" />
        <Minimap onPick={(id) => { api.setCursor(id); rig.current?.lookAt(id); }} />
      </div>
      <div className="auditorium__controls" role="toolbar" aria-label="Camera controls">
        {btn('Whole hall', () => rig.current?.goTo('overview'), { id: 'cam-overview' })}
        {btn('From above', () => rig.current?.goTo('top'))}
        {btn('View from my seat', () => { rig.current?.goTo('seat', api.cursor); api.say('Viewing the screen from the highlighted seat.'); }, { id: 'cam-seat' })}
        {btn('Zoom to my seats', () => rig.current?.goTo('selection'), { disabled: api.selected.size === 0, id: 'cam-selection' })}
        {btn('Zoom in', () => rig.current?.zoom(0.78))}{btn('Zoom out', () => rig.current?.zoom(1.28))}
        {btn('Turn left', () => rig.current?.rotate(-0.35))}{btn('Turn right', () => rig.current?.rotate(0.35))}
        {btn('Reset camera', () => rig.current?.goTo('overview'), { id: 'cam-reset' })}
      </div>
      <p className="auditorium__hint">Drag to turn, scroll or pinch to zoom, right-drag or two fingers to move. Click a seat to choose it. Keyboard: arrows, Space, V, O.</p>
    </div>
  );
}
