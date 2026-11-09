'use client';

import { useFrame, useThree } from '@react-three/fiber';
import type { CSSProperties, RefObject } from 'react';
import { Vector3, type Vector3Tuple } from 'three';

export type LabelKind = 'checkpoint' | 'stack' | 'height';

export interface SceneLabel { key: string; kind: LabelKind; position: Vector3Tuple; text: string }

export type LabelRegistry = RefObject<Map<string, HTMLDivElement>>;

const KIND_STYLE: Record<LabelKind, CSSProperties> = {
  checkpoint: {
    transform: 'translate(6px, -50%)',
    fontSize: 11,
    color: '#fff',
    background: 'rgba(10,14,40,.55)',
    padding: '2px 6px',
    borderRadius: 10,
  },
  stack: {
    transform: 'translate(-50%, -50%)',
    fontSize: 12,
    fontWeight: 600,
    color: '#1b2340',
    background: 'rgba(255,255,255,.85)',
    padding: '1px 7px',
    borderRadius: 8,
  },
  height: {
    transform: 'translate(-50%, -140%)',
    fontSize: 11,
    color: '#fff',
    textShadow: '0 1px 2px #000',
  },
};

/** DOM overlay for scene labels; one tree instead of drei's per-label React roots, which race under StrictMode. */
export function LabelLayer({ labels, registry }: { labels: SceneLabel[]; registry: LabelRegistry }) {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {labels.map((l) => (
        <div
          key={l.key}
          data-label={l.kind}
          ref={(el) => {
            if (el) registry.current.set(l.key, el);
            else registry.current.delete(l.key);
          }}
          style={{ position: 'absolute', left: 0, top: 0, visibility: 'hidden', whiteSpace: 'nowrap' }}
        >
          <div style={KIND_STYLE[l.kind]}>{l.text}</div>
        </div>
      ))}
    </div>
  );
}

const _v = new Vector3();

export function LabelProjector({ labels, registry }: { labels: SceneLabel[]; registry: LabelRegistry }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  useFrame(() => {
    for (const l of labels) {
      const el = registry.current.get(l.key);
      if (!el) continue;
      _v.set(...l.position).project(camera);
      if (_v.z < -1 || _v.z > 1) {
        el.style.visibility = 'hidden';
        continue;
      }
      el.style.visibility = 'visible';
      const x = ((_v.x + 1) / 2) * size.width;
      el.style.transform = `translate3d(${x}px, ${((1 - _v.y) / 2) * size.height}px, 0)`;
      if (l.kind === 'checkpoint' && el.firstElementChild instanceof HTMLElement) {
        const flip = x + 6 + el.offsetWidth > size.width;
        el.firstElementChild.style.transform = flip ? 'translate(calc(-100% - 6px), -50%)' : KIND_STYLE.checkpoint.transform!;
      }
    }
  });

  return null;
}
