'use client';

import { useEffect, useRef } from 'react';
import { DoubleSide } from 'three';
import { useUI } from '@/lib/client/store';
import type { Checkpoint } from '@/lib/domain/checkpoints';
import type { View } from '@/lib/domain/stacks';
import { flyToAltitude } from './cameraRig';
import { landmarkLeft, landmarksFor, type SceneLayout } from './layout';
import { silhouette } from './silhouettes';

const noRaycast = () => null;

function Silhouette({ cp, x, z, opacity }: { cp: Checkpoint; x: number; z: number; opacity: number }) {
  return (
    <mesh geometry={silhouette(cp).geometry} position={[x, 0, z]} scale={[cp.height, cp.height, 1]} raycast={noRaycast}>
      <meshBasicMaterial color="#f4f8ff" transparent opacity={opacity} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}

export function Landmarks({ layout, view }: { layout: SceneLayout; view: View }) {
  const flyTarget = useUI((s) => s.flyTarget);
  const flyTo = useUI((s) => s.flyTo);
  const { next, trophy } = landmarksFor(layout.maxHeight, flyTarget?.altitude ?? null);
  const flown = useRef<typeof flyTarget>(null);
  const seenView = useRef(view);
  const autoFramed = useRef<{ cp: Checkpoint; view: View } | null>(null);

  useEffect(() => {
    if (seenView.current === view) return;
    seenView.current = view;
    flyTo(null);
  }, [view, flyTo]);

  useEffect(() => {
    if (!flyTarget || flown.current === flyTarget) return;
    flown.current = flyTarget;
    flyToAltitude(flyTarget.altitude, layout);
  }, [flyTarget, layout]);

  const auto = flyTarget ? null : next;
  useEffect(() => {
    if (!auto) {
      autoFramed.current = null;
      return;
    }
    if (autoFramed.current?.cp === auto && autoFramed.current.view === view) return;
    autoFramed.current = { cp: auto, view };
    flyToAltitude(auto.height, layout);
  }, [auto, view, layout]);

  const tower = layout.stacks.reduce((a, s) => (s.height > a.height ? s : a), { x: 0, height: 0 });

  return (
    <group>
      {next && <Silhouette cp={next} x={landmarkLeft(layout, next.height * silhouette(next).aspect)} z={0} opacity={0.35} />}
      {trophy && (
        <Silhouette
          cp={trophy}
          x={tower.x - (trophy.height * silhouette(trophy).aspect) / 2}
          z={-0.5 - trophy.height * 0.1}
          opacity={0.5}
        />
      )}
    </group>
  );
}
