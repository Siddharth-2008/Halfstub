import { useEffect, useMemo } from 'react';
import { Html } from '@react-three/drei';
import { AdditiveBlending } from 'three';
import type { SeatLayout } from '../../../core/types/domain';
import { HALL, type HallShape } from '../../../core/hall';
import { inr } from '../../../core/utils';
import { glowTexture, screenTexture } from './textures';

interface Props { hall: HallShape; layout: SeatLayout; title: string; surcharge: number }

/** The room: stepped floor, walls, the screen with its glow, a faint projector beam, and the row and category labels. */
export function HallShell({ hall, layout, title, surcharge }: Props) {
  const { bounds, screen, placements } = hall;
  const halfW = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX)) + 2.4;
  const backZ = bounds.maxZ + 3, frontZ = Math.min(0, bounds.minZ) - 0.4, depth = backZ - frontZ;
  const rows = layout.rows.length;

  const screenMap = useMemo(() => screenTexture(title, layout.stageLabel), [title, layout.stageLabel]);
  const glowMap = useMemo(() => glowTexture(), []);
  useEffect(() => () => { screenMap.dispose(); glowMap.dispose(); }, [screenMap, glowMap]);     // free the GPU memory when the scene is closed

  // For each row: where its centre is, and where its left end is (for the label).
  const rowInfo = useMemo(() => Array.from({ length: rows }, (_, r) => {
    const inRow = placements.filter((p) => p.rowIndex === r);
    const first = inRow[0] ?? { id: '', x: 0, y: 0, z: 0, rotY: 0, rowIndex: r, index: 0, distance: 0 };
    const centre = inRow.reduce((best, p) => (Math.abs(p.x) < Math.abs(best.x) ? p : best), first);
    const left = inRow.reduce((m, p) => (p.x < m.x ? p : m), first);
    return { r, y: centre.y, z: centre.z, left };
  }), [placements, rows]);

  const firstZ = rowInfo[0]?.z ?? 4;
  return (
    <group>
      <color attach="background" args={['#120b0d']} />
      <fog attach="fog" args={['#120b0d', 32, 85]} />
      <hemisphereLight args={['#aebfdc', '#241418', 0.75]} />
      <ambientLight intensity={0.35} color="#ffe9d0" />
      <pointLight position={[0, screen.centreY, 3]} intensity={140} distance={46} decay={1.3} color="#cfe0ff" />
      <pointLight position={[0, 6.8, (bounds.minZ + bounds.maxZ) / 2]} intensity={60} distance={40} decay={1.6} color="#ffd9a8" />

      {/* stage floor in front of the first row, then one step per row */}
      <mesh position={[0, -0.03, (frontZ + firstZ - 0.5) / 2]} raycast={() => null}><boxGeometry args={[halfW * 2, 0.06, firstZ - 0.5 - frontZ]} /><meshStandardMaterial color="#2b1d20" roughness={0.9} /></mesh>
      {rowInfo.map((ri) => (
        <group key={ri.r}>
          <mesh position={[0, (ri.y + HALL.riser) / 2 - 0.02, ri.z]} raycast={() => null}><boxGeometry args={[halfW * 2, ri.y + HALL.riser, HALL.rowPitch + 0.08]} /><meshStandardMaterial color={ri.r % 2 ? '#2a1d21' : '#2f2125'} roughness={0.95} /></mesh>
          <mesh position={[0, ri.y + HALL.riser - 0.03, ri.z - HALL.rowPitch / 2 - 0.02]} raycast={() => null}><boxGeometry args={[halfW * 1.9, 0.04, 0.05]} /><meshBasicMaterial color="#8a6420" /></mesh>
        </group>
      ))}

      {/* walls, ceiling, back wall with a projector port */}
      {[-1, 1].map((side) => <mesh key={side} position={[side * (halfW + 0.2), 4, (frontZ + backZ) / 2]} raycast={() => null}><boxGeometry args={[0.3, 9, depth + 2]} /><meshStandardMaterial color="#1f1417" roughness={1} /></mesh>)}
      {[-1, 1].flatMap((side) => Array.from({ length: Math.ceil(depth / 4) }, (_, i) => (
        <mesh key={`${side}-${i}`} position={[side * (halfW - 0.05), 2.6, frontZ + 1.5 + i * 4]} raycast={() => null}><boxGeometry args={[0.06, 2.2, 0.18]} /><meshBasicMaterial color="#5a3a1e" /></mesh>)))}
      <mesh position={[0, 8.6, (frontZ + backZ) / 2]} raycast={() => null}><boxGeometry args={[halfW * 2, 0.2, depth + 2]} /><meshStandardMaterial color="#160e10" /></mesh>
      <mesh position={[0, 4, backZ + 0.4]} raycast={() => null}><boxGeometry args={[halfW * 2, 9, 0.3]} /><meshStandardMaterial color="#1b1215" roughness={1} /></mesh>
      <mesh position={[0, bounds.maxY + 5.6, backZ - 0.1]} raycast={() => null}><boxGeometry args={[0.7, 0.5, 0.2]} /><meshBasicMaterial color="#ffe2b0" /></mesh>

      {/* the screen */}
      <mesh position={[0, screen.centreY, -0.35]} raycast={() => null}><boxGeometry args={[screen.width + 0.6, screen.height + 0.6, 0.2]} /><meshStandardMaterial color="#0b0809" /></mesh>
      <mesh position={[0, screen.centreY, -0.2]} raycast={() => null}><planeGeometry args={[screen.width, screen.height]} /><meshBasicMaterial map={screenMap} toneMapped={false} /></mesh>
      <mesh position={[0, screen.centreY, -0.5]} raycast={() => null}><planeGeometry args={[screen.width * 1.5, screen.height * 2.1]} /><meshBasicMaterial map={glowMap} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} /></mesh>
      <Html position={[0, screen.centreY + screen.height / 2 + 0.9, -0.2]} center pointerEvents="none" zIndexRange={[5, 0]}><span className="hall-tag hall-tag--screen">{layout.stageLabel.toUpperCase()}</span></Html>

      {/* labels: row letters at the left end of each row, and a category tag where a category begins */}
      {rowInfo.map((ri) => (
        <Html key={`l${ri.r}`} position={[ri.left.x - 0.85, ri.left.y + 0.45, ri.left.z]} center pointerEvents="none" zIndexRange={[4, 0]}><span className="hall-tag">{layout.rows[ri.r]?.label}</span></Html>
      ))}
      {rowInfo.filter((ri) => ri.r === 0 || layout.rows[ri.r]?.category !== layout.rows[ri.r - 1]?.category).map((ri) => {
        const cat = layout.categories[layout.rows[ri.r]?.category ?? ''];
        return cat ? <Html key={`c${ri.r}`} position={[ri.left.x - 2.7, ri.left.y + 0.5, ri.left.z]} center pointerEvents="none" zIndexRange={[4, 0]}><span className="hall-tag hall-tag--band">{cat.label}, {inr(cat.price + surcharge)}</span></Html> : null;
      })}
      <Html position={[-(halfW - 0.6), 0.4, frontZ + 3]} center pointerEvents="none" zIndexRange={[4, 0]}><span className="hall-tag hall-tag--aisle">Left</span></Html>
      <Html position={[halfW - 0.6, 0.4, frontZ + 3]} center pointerEvents="none" zIndexRange={[4, 0]}><span className="hall-tag hall-tag--aisle">Right</span></Html>
      <Html position={[0, bounds.maxY + 1.6, backZ - 0.6]} center pointerEvents="none" zIndexRange={[4, 0]}><span className="hall-tag hall-tag--aisle">Back of the hall</span></Html>
    </group>
  );
}
