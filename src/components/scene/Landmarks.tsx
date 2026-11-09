'use client';

import { useEffect, useRef } from 'react';
import { DoubleSide } from 'three';
import { useUI } from '@/lib/client/store';
import type { Checkpoint } from '@/lib/domain/checkpoints';
import type { View } from '@/lib/domain/stacks';
import { canvasAspect, flyToAltitude } from './cameraRig';
import { landmarkBox, landmarkLeft, landmarksFor, type SceneLayout } from './layout';
import { silhouette } from './silhouettes';

const noRaycast = () => null;
// After the ground, which turns transparent while it fades out and would otherwise sort over these depthless fills.
const RENDER_ORDER = 1;

function Fill({ opacity }: { opacity: number }) {
  return <meshBasicMaterial color="#f4f8ff" transparent opacity={opacity} depthWrite={false} side={DoubleSide} />;
}

function Silhouette({ cp, x, z, opacity }: { cp: Checkpoint; x: number; z: number; opacity: number }) {
  const { size, base } = landmarkBox(cp);
  return (
    <mesh
      geometry={silhouette(cp).geometry}
      position={[x, base, z]}
      scale={[size, size, 1]}
      raycast={noRaycast}
      renderOrder={RENDER_ORDER}
    >
      <Fill opacity={opacity} />
    </mesh>
  );
}

/** A thin band across the scene marking an aloft checkpoint's altitude. */
function AltitudeBand({ cp, x }: { cp: Checkpoint; x: number }) {
  const thickness = landmarkBox(cp).size * 0.08;
  return (
    <mesh position={[x, cp.height, -0.5]} raycast={noRaycast} renderOrder={RENDER_ORDER}>
      <planeGeometry args={[cp.height * 1.6, thickness]} />
      <Fill opacity={0.22} />
    </mesh>
  );
}

const widthOf = (cp: Checkpoint) => landmarkBox(cp).size * silhouette(cp).aspect;

export function Landmarks({ layout, view }: { layout: SceneLayout; view: View }) {
  const flyTarget = useUI((s) => s.flyTarget);
  const flyTo = useUI((s) => s.flyTo);
  const { next, trophy } = landmarksFor(layout.maxHeight, flyTarget?.altitude ?? null);
  const flown = useRef<typeof flyTarget>(null);
  const seenView = useRef(view);

  useEffect(() => {
    if (seenView.current === view) return;
    seenView.current = view;
    flyTo(null);
  }, [view, flyTo]);

  useEffect(() => {
    if (!flyTarget || flown.current === flyTarget) return;
    flown.current = flyTarget;
    flyToAltitude(flyTarget.altitude, layout, canvasAspect());
  }, [flyTarget, layout]);

  const tower = layout.stacks.reduce((a, s) => (s.height > a.height ? s : a), { x: 0, height: 0 });
  const nextX = next ? landmarkLeft(layout, widthOf(next)) : 0;

  return (
    <group>
      {next && <Silhouette cp={next} x={nextX} z={0} opacity={0.35} />}
      {next?.aloft && <AltitudeBand cp={next} x={nextX} />}
      {trophy && (
        <Silhouette cp={trophy} x={tower.x - widthOf(trophy) / 2} z={-0.5 - landmarkBox(trophy).size * 0.1} opacity={0.5} />
      )}
      {trophy?.aloft && <AltitudeBand cp={trophy} x={tower.x} />}
    </group>
  );
}
