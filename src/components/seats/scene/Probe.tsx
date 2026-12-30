import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { HallShape } from '../../../core/hall';

/** A read-only hook for automated tests: where is a seat on the screen right now, and how many frames have been drawn. It changes nothing in the scene. */
export interface Hs3dProbe {
  seat: (id: string) => { x: number; y: number; inView: boolean } | null;
  screenCentre: () => { x: number; y: number; inView: boolean };
  frames: () => number;
  camera: () => { x: number; y: number; z: number };
}
declare global { interface Window { __hs3d?: Hs3dProbe } }

const counter = { n: 0 };

export function Probe({ hall }: { hall: HallShape }) {
  const { camera, gl } = useThree();
  useFrame(() => { counter.n += 1; });
  useEffect(() => {
    const toPage = (v: Vector3) => {
      const r = gl.domElement.getBoundingClientRect(), p = v.clone().project(camera);
      return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height, inView: p.z > -1 && p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 };
    };
    window.__hs3d = {
      seat: (id) => { const s = hall.byId.get(id); return s ? toPage(new Vector3(s.x, s.y + 0.55, s.z)) : null; },
      screenCentre: () => toPage(new Vector3(0, hall.screen.centreY, -0.2)),
      frames: () => counter.n,
      camera: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    };
    return () => { delete window.__hs3d; };
  }, [camera, gl, hall]);
  return null;
}
