'use client';

import { useEffect, useMemo } from 'react';
import { BufferGeometry, Line, LineDashedMaterial, Vector3 } from 'three';
import { formatHeight } from '@/lib/domain/format';
import { CHECKPOINTS, type Checkpoint } from '@/lib/domain/checkpoints';
import { PERSON_OFFSET, type SceneLayout } from './layout';
import type { SceneLabel } from './SceneLabels';

const Z = -0.35;
const YOU = 1.75;

/** Checkpoints up to 3× the tallest stack; "You" always shows so an empty scene still has scale. */
export function checkpointLines(layout: SceneLayout): { checkpoints: Checkpoint[]; x0: number; x1: number } {
  const limit = Math.max(layout.maxHeight * 3, YOU);
  return {
    checkpoints: CHECKPOINTS.filter((c) => c.height <= limit),
    x0: layout.minX - PERSON_OFFSET - 0.45,
    x1: layout.maxX + 0.75,
  };
}

export function checkpointLabels(layout: SceneLayout): SceneLabel[] {
  const { checkpoints, x1 } = checkpointLines(layout);
  return checkpoints.map((cp) => ({
    key: `cp-${cp.id}`,
    kind: 'checkpoint',
    position: [x1, cp.height, Z],
    text: `${cp.icon} ${cp.name} · ${formatHeight(cp.height)}`,
    short: `${cp.icon} ${formatHeight(cp.height)}`,
  }));
}

function CheckpointLine({ height, x0, x1 }: { height: number; x0: number; x1: number }) {
  const line = useMemo(() => {
    const geo = new BufferGeometry().setFromPoints([new Vector3(x0, height, Z), new Vector3(x1, height, Z)]);
    const mat = new LineDashedMaterial({ color: 0xffffff, dashSize: 0.06, gapSize: 0.04, transparent: true, opacity: 0.55 });
    return new Line(geo, mat).computeLineDistances();
  }, [height, x0, x1]);

  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as LineDashedMaterial).dispose();
    },
    [line],
  );

  return <primitive object={line} />;
}

export function CheckpointLines({ layout }: { layout: SceneLayout }) {
  const { checkpoints, x0, x1 } = checkpointLines(layout);
  return (
    <group>
      {checkpoints.map((cp) => (
        <CheckpointLine key={cp.id} height={cp.height} x0={x0} x1={x1} />
      ))}
    </group>
  );
}
