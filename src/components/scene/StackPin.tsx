'use client';

import { useFrame, useThree } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Vector3 } from 'three';
import { formatHeight } from '@/lib/domain/format';
import type { SceneLayout } from './layout';

const MIN_PX = 24;
const YOU = 1.75;
const LEADER_PX = 56;
const ALTIMETER_PX = 280;
const _base = new Vector3();
const _top = new Vector3();

export const tallest = (l: SceneLayout) => l.stacks.reduce((a, s) => (s.height > a.height ? s : a), { x: 0, height: 0, label: '' });

/** Swaps the scene labels for one pin once the stacks are too small on screen to read. */
export function StackPinProjector({
  layout,
  pin,
  labels,
}: {
  layout: SceneLayout;
  pin: RefObject<HTMLDivElement | null>;
  labels: RefObject<HTMLDivElement | null>;
}) {
  const size = useThree((s) => s.size);

  useFrame(({ camera }) => {
    const el = pin.current;
    if (!el) return;
    const t = tallest(layout);
    // At least person height, so a short library at its normal framing keeps its labels.
    _base.set(t.x, 0, 0).project(camera);
    _top.set(t.x, Math.max(t.height, YOU), 0).project(camera);
    const px = Math.hypot(((_top.x - _base.x) * size.width) / 2, ((_top.y - _base.y) * size.height) / 2);
    _top.set(t.x, t.height, 0).project(camera);
    const pinned = layout.stacks.length > 0 && px < MIN_PX && _top.z < 1;
    el.style.setProperty('display', pinned ? 'block' : 'none');
    labels.current?.style.setProperty('display', pinned ? 'none' : '');
    if (!pinned) return;
    // Keep clear of the altimeter on the left edge.
    const x = Math.min(size.width - 12, Math.max(Math.min(ALTIMETER_PX, size.width / 3), ((_top.x + 1) / 2) * size.width));
    const y = Math.min(size.height - 12, Math.max(LEADER_PX + 30, ((1 - _top.y) / 2) * size.height));
    el.style.setProperty('transform', `translate3d(${x}px, ${y}px, 0)`);
  });

  return null;
}

export function StackPin({
  pinRef,
  label,
  height,
  onClick,
}: {
  pinRef: RefObject<HTMLDivElement | null>;
  label: string;
  height: number;
  onClick: () => void;
}) {
  return (
    <div ref={pinRef} data-testid="stack-pin" style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: -3, top: -3, width: 6, height: 6, borderRadius: 3, background: '#ffd34d' }} />
      <div style={{ position: 'absolute', left: 0, bottom: 0, width: 1, height: LEADER_PX, background: 'rgba(255,255,255,.85)' }} />
      <button
        type="button"
        onClick={onClick}
        style={{
          position: 'absolute',
          left: 0,
          bottom: LEADER_PX,
          transform: 'translateX(-50%)',
          whiteSpace: 'nowrap',
          pointerEvents: 'auto',
          cursor: 'pointer',
          font: '600 12px system-ui, sans-serif',
          color: '#1b2340',
          background: '#ffd34d',
          border: 'none',
          borderRadius: 10,
          padding: '3px 9px',
          boxShadow: '0 1px 4px rgba(0,0,0,.4)',
        }}
      >
        {label} · {formatHeight(height)}
      </button>
    </div>
  );
}
