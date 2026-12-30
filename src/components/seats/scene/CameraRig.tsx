import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { HALL, type HallShape } from '../../../core/hall';

export type ViewPreset = 'overview' | 'top' | 'selection' | 'seat';
export interface RigApi { goTo: (preset: ViewPreset, seatId?: string) => void; zoom: (factor: number) => void; rotate: (radians: number) => void; lookAt: (seatId: string) => void }
interface ControlsLike { target: Vector3; update: () => void; minDistance: number; maxDistance: number; addEventListener: (type: string, fn: () => void) => void; removeEventListener: (type: string, fn: () => void) => void }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Moves the camera smoothly between viewpoints. It is controlled from buttons outside the canvas through the `rigRef` handle. */
export function CameraRig({ rigRef, hall, selected, reduced }: { rigRef: Ref<RigApi>; hall: HallShape; selected: ReadonlySet<string>; reduced: boolean }) {
  const { camera, invalidate } = useThree();
  const controls = useThree((s) => s.controls) as unknown as ControlsLike | null;
  const goal = useRef<{ fromPos: Vector3; toPos: Vector3; fromTarget: Vector3; toTarget: Vector3; t: number } | null>(null);
  const { bounds, screen } = hall;
  const backZ = bounds.maxZ, depth = backZ - Math.min(0, bounds.minZ);

  const presets = (preset: ViewPreset, seatId?: string): { pos: Vector3; target: Vector3; near: boolean } => {
    if (preset === 'top') return { pos: new Vector3(0, depth * 1.05 + 9, backZ * 0.5 + 0.01), target: new Vector3(0, 0, backZ * 0.5), near: false };
    if (preset === 'seat' && seatId) {
      const p = hall.byId.get(seatId);
      if (p) {
        const eye = new Vector3(p.x, p.y + HALL.eyeHeight + 0.1, p.z), dir = new Vector3(0, screen.centreY, 0).sub(eye).normalize();
        return { pos: eye, target: eye.clone().addScaledVector(dir, 0.6), near: true };      // standing the camera at eye height, looking at the screen
      }
    }
    if (preset === 'selection' && selected.size > 0) {
      const ps = [...selected].map((id) => hall.byId.get(id)).filter((p): p is NonNullable<typeof p> => p !== undefined);
      const c = ps.reduce((a, p) => a.add(new Vector3(p.x, p.y, p.z)), new Vector3()).divideScalar(Math.max(1, ps.length));
      return { pos: new Vector3(c.x * 0.5, c.y + 3.6, c.z + 7.5), target: new Vector3(c.x, c.y + 0.8, c.z - 1.5), near: false };
    }
    return { pos: new Vector3(0, bounds.maxY + 6 + depth * 0.2, backZ + 7), target: new Vector3(0, 1.6, backZ * 0.36), near: false };     // the overview
  };

  const start = (pos: Vector3, target: Vector3, near: boolean) => {
    if (!controls) return;
    controls.minDistance = near ? 0.05 : 1.5;                      // when standing in a seat the camera must be allowed to sit very close to its target
    if (reduced) { camera.position.copy(pos); controls.target.copy(target); controls.update(); invalidate(); goal.current = null; return; }
    goal.current = { fromPos: camera.position.clone(), toPos: pos, fromTarget: controls.target.clone(), toTarget: target, t: 0 };
    invalidate();
  };

  useImperativeHandle(rigRef, () => ({
    goTo: (preset, seatId) => { const g = presets(preset, seatId); start(g.pos, g.target, g.near); },
    lookAt: (seatId) => { const p = hall.byId.get(seatId); if (p && controls) start(camera.position.clone().add(new Vector3(p.x, p.y, p.z).sub(controls.target)), new Vector3(p.x, p.y + 0.6, p.z), false); },
    zoom: (factor) => {
      if (!controls) return;
      const offset = camera.position.clone().sub(controls.target);
      const next = Math.min(controls.maxDistance, Math.max(Math.max(controls.minDistance, 1.2), offset.length() * factor));
      camera.position.copy(controls.target).add(offset.setLength(next)); controls.update(); invalidate();
    },
    rotate: (radians) => {
      if (!controls) return;
      const offset = camera.position.clone().sub(controls.target).applyAxisAngle(new Vector3(0, 1, 0), radians);
      camera.position.copy(controls.target).add(offset); controls.update(); invalidate();
    },
  }));                                                             // eslint-disable-line react-hooks/exhaustive-deps

  // Touching the scene cancels any camera animation, so the customer is never fighting the computer.
  useEffect(() => {
    if (!controls) return;
    const stop = () => { goal.current = null; };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  // Start from the overview once the controls exist.
  const first = useRef(true);
  useEffect(() => { if (controls && first.current) { first.current = false; const g = presets('overview'); camera.position.copy(g.pos); controls.target.copy(g.target); controls.update(); invalidate(); } });   // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g || !controls) return;
    g.t = Math.min(1, g.t + dt / 0.85);
    const k = ease(g.t);
    camera.position.lerpVectors(g.fromPos, g.toPos, k); controls.target.lerpVectors(g.fromTarget, g.toTarget, k); controls.update();
    if (g.t >= 1) goal.current = null; else invalidate();
  });
  return null;
}
