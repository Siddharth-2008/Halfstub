import { OrbitControls } from '@react-three/drei';
import type { Ref } from 'react';
import type { SeatLayout, SeatView } from '../../../core/types/domain';
import type { HallShape } from '../../../core/hall';
import { CameraRig, type RigApi } from './CameraRig';
import { HallShell } from './HallShell';
import { Markers } from './Markers';
import { Probe } from './Probe';
import { SeatInstances } from './SeatInstances';

export interface SceneProps {
  views: SeatView[][]; hall: HallShape; layout: SeatLayout; tiers: Readonly<Record<string, number>>; title: string; surcharge: number;
  selected: ReadonlySet<string>; highlight: ReadonlySet<string>; hover: string | null; cursor: string; focusRing: boolean; reduced: boolean;
  rigRef: Ref<RigApi>; onHover: (id: string | null) => void; onPick: (id: string) => void;
}

/** Everything inside the 3D canvas. Data comes in as props (a canvas is a separate React tree, so context does not cross into it). */
export function AuditoriumScene(p: SceneProps) {
  return (
    <>
      <HallShell hall={p.hall} layout={p.layout} title={p.title} surcharge={p.surcharge} />
      <SeatInstances views={p.views} hall={p.hall} tiers={p.tiers} selected={p.selected} highlight={p.highlight} hover={p.hover} cursor={p.cursor} reduced={p.reduced} onHover={p.onHover} onPick={p.onPick} />
      <Markers views={p.views} hall={p.hall} selected={p.selected} highlight={p.highlight} hover={p.hover} cursor={p.cursor} focusRing={p.focusRing} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.09} minDistance={1.5} maxDistance={70} minPolarAngle={0.12} maxPolarAngle={Math.PI / 2 - 0.03} screenSpacePanning={false} />
      <Probe hall={p.hall} />
      <CameraRig rigRef={p.rigRef} hall={p.hall} selected={p.selected} reduced={p.reduced} />
    </>
  );
}
