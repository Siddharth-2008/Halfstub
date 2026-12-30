import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { BoxGeometry, Color, Euler, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type InstancedMesh } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SeatView } from '../../../core/types/domain';
import type { HallShape, Placement } from '../../../core/hall';
import { wheelchairTexture } from './textures';

/* ---------- colours: a state is never shown by colour alone (see Markers.tsx and the seat shapes) ---------- */
const COLORS = {
  cushion: { available: '#a4afb5', selected: '#f25c2a', held: '#f4b03e', booked: '#3c3639' },
  back: { available: '#8795a0', selected: '#d9481a', held: '#d8962a', booked: '#2c2729' },
};
const ACCENT: Record<number, string> = { 1: '#6b7a7e', 2: '#c98a12', 3: '#c2476a' };      // headrest cap: a different shape AND colour for each category
const DARK = '#262123';

interface Part { key: string; geometry: BufferGeometry; position: [number, number, number]; rotation?: [number, number, number]; role: 'cushion' | 'back' | 'dark' | 'accent' }
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

/** The chair model for each category. Category 1 is a standard seat, 2 has a taller back, 3 is a wide recliner with a headrest and footrest. */
function partsFor(tier: number): Part[] {
  const wide = tier === 3, w = wide ? 0.6 : 0.52, backH = tier === 1 ? 0.52 : 0.68, backY = 0.42 + 0.07 + backH / 2;
  const parts: Part[] = [
    { key: 'cushion', geometry: rbox(w, wide ? 0.18 : 0.14, 0.5, 0.05), position: [0, 0.42, -0.02], role: 'cushion' },
    { key: 'back', geometry: rbox(w, backH, 0.1, 0.05), position: [0, backY, 0.24], rotation: [-0.12, 0, 0], role: 'back' },
    { key: 'armL', geometry: box(0.07, 0.2, 0.44), position: [-(w / 2 + 0.045), 0.56, 0], role: 'dark' },
    { key: 'armR', geometry: box(0.07, 0.2, 0.44), position: [w / 2 + 0.045, 0.56, 0], role: 'dark' },
    { key: 'post', geometry: box(0.12, 0.34, 0.12), position: [0, 0.2, 0.02], role: 'dark' },
    { key: 'cap', geometry: rbox(w * 0.78, 0.08, 0.12, 0.03), position: [0, backY + backH / 2 + 0.03, 0.27], rotation: [-0.12, 0, 0], role: 'accent' },
  ];
  if (wide) parts.push(
    { key: 'head', geometry: rbox(0.34, 0.2, 0.12, 0.05), position: [0, backY + backH / 2 + 0.2, 0.3], rotation: [-0.2, 0, 0], role: 'back' },
    { key: 'foot', geometry: rbox(0.46, 0.08, 0.28, 0.03), position: [0, 0.2, -0.42], role: 'accent' },
  );
  return parts;
}

export interface SeatVisualState { selected: ReadonlySet<string>; highlight: ReadonlySet<string>; hover: string | null; cursor: string }
interface Entry { view: SeatView; place: Placement }
const noRaycast = () => null;

/* reusable temporaries: creating objects 60 times a second would make the browser's garbage collector stutter */
const seatM = new Matrix4(), partM = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), one = new Vector3(1, 1, 1), s = new Vector3(), colour = new Color();

interface TierProps extends SeatVisualState { tier: number; entries: Entry[]; reduced: boolean }

/** All the seats of one category, drawn with instancing: one draw call per chair part, however many seats there are. */
function TierSeats({ tier, entries, highlight, hover, cursor, reduced }: TierProps) {
  const parts = useMemo(() => partsFor(tier), [tier]);
  const material = useMemo(() => new MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 }), []);
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const lift = useRef(new Float32Array(entries.length));
  const target = useRef(new Float32Array(entries.length));
  const locals = useMemo(() => parts.map((part) => {
    const m = new Matrix4().compose(new Vector3(...part.position), new Quaternion().setFromEuler(new Euler(...(part.rotation ?? [0, 0, 0]))), one);
    const hinge = new Vector3(0, 0.42, 0.22);                   // a booked seat's cushion tips up around its back edge, like a real tip-up cinema seat
    const up = new Matrix4().makeTranslation(hinge.x, hinge.y, hinge.z).multiply(new Matrix4().makeRotationX(-1.3)).multiply(new Matrix4().makeTranslation(-hinge.x, -hinge.y, -hinge.z)).multiply(m);
    return { normal: m, up };
  }), [parts]);

  /** Position every instance of every part. Called when something changes and while a seat is still animating. */
  const write = () => {
    entries.forEach((entry, i) => {
      const { place, view } = entry;
      const lifted = lift.current[i] ?? 0;
      const grow = view.status === 'selected' ? 1.05 : 1;
      q.setFromEuler(e.set(0, place.rotY, 0)); p.set(place.x, place.y + lifted, place.z); s.set(grow, grow, grow);
      seatM.compose(p, q, s);
      parts.forEach((part, k) => {
        const mesh = meshes.current[k]; if (!mesh) return;
        const local = part.key === 'cushion' && view.status === 'booked' ? locals[k]?.up : locals[k]?.normal;
        if (local) mesh.setMatrixAt(i, partM.multiplyMatrices(seatM, local));
      });
    });
    meshes.current.forEach((m) => { if (m) m.instanceMatrix.needsUpdate = true; });
  };

  /** Set each part's colour from the seat's status. */
  const paint = () => {
    entries.forEach((entry, i) => {
      const st = entry.view.status === 'unavailable' ? 'booked' : entry.view.status;
      parts.forEach((part, k) => {
        const mesh = meshes.current[k]; if (!mesh) return;
        const hex = part.role === 'cushion' ? COLORS.cushion[st] : part.role === 'back' ? COLORS.back[st] : part.role === 'accent' ? (st === 'booked' ? '#4a4245' : ACCENT[tier] ?? DARK) : DARK;
        mesh.setColorAt(i, colour.set(hex));
      });
    });
    meshes.current.forEach((m) => { if (m?.instanceColor) m.instanceColor.needsUpdate = true; });
  };

  // How high should each seat stand? Selected seats rise, the seat under the pointer or cursor lifts a little.
  useLayoutEffect(() => {
    entries.forEach((entry, i) => {
      const id = entry.view.id;
      const want = entry.view.status === 'selected' ? 0.14 : id === hover ? 0.07 : id === cursor ? 0.05 : highlight.has(id) ? 0.04 : 0;
      target.current[i] = want;
      if (reduced) lift.current[i] = want;                           // reduced motion: jump straight there
    });
    paint(); write();
  });                                                                // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ invalidate }, dt) => {
    let moving = false;
    for (let i = 0; i < entries.length; i++) {
      const diff = (target.current[i] ?? 0) - (lift.current[i] ?? 0);
      if (Math.abs(diff) > 0.0008) { lift.current[i] = (lift.current[i] ?? 0) + diff * (1 - Math.exp(-dt * 16)); moving = true; }
      else lift.current[i] = target.current[i] ?? 0;
    }
    if (moving) { write(); invalidate(); }                           // ask for another frame only while something is still moving
  });

  return (
    <group>
      {parts.map((part, k) => (
        <instancedMesh key={`${part.key}-${entries.length}`} ref={(m) => { meshes.current[k] = m; }} args={[part.geometry, material, entries.length]} frustumCulled={false} raycast={noRaycast} />
      ))}
    </group>
  );
}

interface Props extends SeatVisualState { views: SeatView[][]; hall: HallShape; tiers: Readonly<Record<string, number>>; reduced: boolean; onHover: (id: string | null) => void; onPick: (id: string) => void }

/** Every seat in the hall: chairs by category, wheelchair bays, "out of service" crosses, and one invisible hit-box per seat for the mouse and touch. */
export function SeatInstances({ views, hall, tiers, reduced, onHover, onPick, ...visual }: Props) {
  const entries = useMemo<Entry[]>(() => views.flat().flatMap((view) => { const place = hall.byId.get(view.id); return place ? [{ view, place }] : []; }), [views, hall]);
  const byTier = useMemo(() => [1, 2, 3].map((tier) => entries.filter((en) => en.view.kind === 'standard' && en.view.status !== 'unavailable' && (tiers[en.view.category] ?? 1) === tier)), [entries, tiers]);
  const pads = useMemo(() => entries.filter((en) => en.view.kind === 'accessible'), [entries]);
  const blocked = useMemo(() => entries.filter((en) => en.view.kind === 'standard' && en.view.status === 'unavailable'), [entries]);

  const hitGeometry = useMemo(() => new BoxGeometry(0.66, 1.1, 0.75), []);
  const hitMaterial = useMemo(() => new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), []);
  const hit = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    entries.forEach((en, i) => { hit.current?.setMatrixAt(i, partM.compose(p.set(en.place.x, en.place.y + 0.55, en.place.z), q.setFromEuler(e.set(0, en.place.rotY, 0)), one)); });
    if (hit.current) { hit.current.instanceMatrix.needsUpdate = true; hit.current.computeBoundingSphere(); }
  }, [entries]);
  const idAt = (ev: ThreeEvent<PointerEvent | MouseEvent>) => (ev.instanceId === undefined ? undefined : entries[ev.instanceId]?.view.id);

  return (
    <group>
      {byTier.map((list, i) => (list.length ? <TierSeats key={i} tier={i + 1} entries={list} reduced={reduced} {...visual} /> : null))}
      <Pads entries={pads} />
      <Crosses entries={blocked} />
      <instancedMesh ref={hit} args={[hitGeometry, hitMaterial, entries.length]} frustumCulled={false}
        onPointerMove={(ev) => { ev.stopPropagation(); const id = idAt(ev); if (id) { onHover(id); document.body.style.cursor = 'pointer'; } }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
        onClick={(ev) => { if (ev.delta > 6) return; ev.stopPropagation(); const id = idAt(ev); if (id) onPick(id); }} />
    </group>
  );
}

/** Wheelchair bays: a flat pad with the wheelchair symbol (there is no chair to move). */
function Pads({ entries }: { entries: Entry[] }) {
  const padRef = useRef<InstancedMesh>(null), iconRef = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(0.78, 0.07, 0.84), []);
  const mat = useMemo(() => new MeshStandardMaterial({ roughness: 0.9 }), []);
  const iconMat = useMemo(() => new MeshBasicMaterial({ map: wheelchairTexture(), transparent: true }), []);
  const iconGeo = useMemo(() => new BoxGeometry(0.5, 0.01, 0.5), []);
  useLayoutEffect(() => {
    entries.forEach((en, i) => {
      const lifted = en.view.status === 'selected' ? 0.1 : 0;
      q.setFromEuler(e.set(0, en.place.rotY, 0));
      padRef.current?.setMatrixAt(i, partM.compose(p.set(en.place.x, en.place.y + 0.035 + lifted, en.place.z), q, one));
      iconRef.current?.setMatrixAt(i, partM.compose(p.set(en.place.x, en.place.y + 0.09 + lifted, en.place.z), q, one));
      padRef.current?.setColorAt(i, colour.set(en.view.status === 'selected' ? '#f25c2a' : en.view.status === 'booked' ? '#3c3639' : en.view.status === 'held' ? '#f4b03e' : '#2f6fa3'));
    });
    [padRef.current, iconRef.current].forEach((m) => { if (m) m.instanceMatrix.needsUpdate = true; });
    if (padRef.current?.instanceColor) padRef.current.instanceColor.needsUpdate = true;
  });
  if (!entries.length) return null;
  return <group><instancedMesh ref={padRef} args={[geo, mat, entries.length]} frustumCulled={false} raycast={noRaycast} /><instancedMesh ref={iconRef} args={[iconGeo, iconMat, entries.length]} frustumCulled={false} raycast={noRaycast} /></group>;
}

/** A seat that is out of service has no chair: a red cross lies on the floor instead. */
function Crosses({ entries }: { entries: Entry[] }) {
  const a = useRef<InstancedMesh>(null), b = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(0.62, 0.04, 0.09), []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: '#d2382b' }), []);
  useLayoutEffect(() => {
    entries.forEach((en, i) => {
      [a, b].forEach((ref, k) => { q.setFromEuler(e.set(0, en.place.rotY + (k === 0 ? Math.PI / 4 : -Math.PI / 4), 0)); ref.current?.setMatrixAt(i, partM.compose(p.set(en.place.x, en.place.y + 0.06, en.place.z), q, one)); });
    });
    [a.current, b.current].forEach((m) => { if (m) m.instanceMatrix.needsUpdate = true; });
  });
  if (!entries.length) return null;
  return <group><instancedMesh ref={a} args={[geo, mat, entries.length]} frustumCulled={false} raycast={noRaycast} /><instancedMesh ref={b} args={[geo, mat, entries.length]} frustumCulled={false} raycast={noRaycast} /></group>;
}
