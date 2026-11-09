'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { Vector3, type Camera, type Vector3Tuple } from 'three';
import s from './sceneLabels.module.css';

export type LabelKind = 'checkpoint' | 'stack' | 'height';

/** `short` replaces `text` when the scene column is narrow. */
export interface SceneLabel { key: string; kind: LabelKind; position: Vector3Tuple; text: string; short?: string }

export type LabelRegistry = RefObject<Map<string, HTMLDivElement>>;

/** A stack the labels must keep clear of. */
export interface LabelObstacle { key: string; x: number; height: number }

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

/** Must match the container query in sceneLabels.module.css. */
const NARROW_PX = 600;
const GAP_PX = 6;
const FLIPPED = 'translate(calc(-100% - 6px), -50%)';
// Year labels win over heights, heights over checkpoints.
const PRIORITY: Record<LabelKind, number> = { stack: 0, height: 1, checkpoint: 2 };
const STACK_HALF = 0.13;

/** DOM overlay for scene labels; one tree instead of drei's per-label React roots, which race under StrictMode. */
export function LabelLayer({ labels, registry }: { labels: SceneLabel[]; registry: LabelRegistry }) {
  return (
    <div className={s.layer} style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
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
          <div style={KIND_STYLE[l.kind]}>
            {l.short ? (
              <>
                <span className={s.full}>{l.text}</span>
                <span className={s.short}>{l.short}</span>
              </>
            ) : (
              l.text
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

type Box = [left: number, top: number, right: number, bottom: number];

const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const _v = new Vector3();

function stackBox(o: LabelObstacle, camera: Camera, w: number, h: number): Box | null {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const dx of [-STACK_HALF, STACK_HALF]) {
    for (const y of [0, o.height]) {
      for (const dz of [-STACK_HALF, STACK_HALF]) {
        _v.set(o.x + dx, y, dz).project(camera);
        if (_v.z > 1) return null;
        const sx = ((_v.x + 1) / 2) * w;
        const sy = ((1 - _v.y) / 2) * h;
        box[0] = Math.min(box[0], sx);
        box[1] = Math.min(box[1], sy);
        box[2] = Math.max(box[2], sx);
        box[3] = Math.max(box[3], sy);
      }
    }
  }
  return box;
}

/** Positions labels each frame, dropping any that would overlap a higher-priority label or a stack. */
export function LabelProjector({
  labels,
  registry,
  obstacles,
}: {
  labels: SceneLabel[];
  registry: LabelRegistry;
  obstacles: LabelObstacle[];
}) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const ordered = useMemo(() => [...labels].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]), [labels]);
  const dims = useRef(new Map<string, [number, number]>());

  useFrame(() => {
    const narrow = size.width < NARROW_PX;
    const stacks = obstacles
      .filter((o) => o.height > 0)
      .map((o) => ({ key: o.key, box: stackBox(o, camera, size.width, size.height) }))
      .filter((o): o is { key: string; box: Box } => o.box !== null);
    const placed: Box[] = [];

    for (const l of ordered) {
      const el = registry.current.get(l.key);
      if (!el) continue;
      _v.set(...l.position).project(camera);
      if (_v.z < -1 || _v.z > 1) {
        el.style.visibility = 'hidden';
        continue;
      }
      const x = ((_v.x + 1) / 2) * size.width;
      const y = ((1 - _v.y) / 2) * size.height;
      const dimKey = `${l.key}|${l.text}|${narrow}`;
      let d = dims.current.get(dimKey);
      if (!d) {
        d = [el.offsetWidth, el.offsetHeight];
        dims.current.set(dimKey, d);
      }
      const [w, h] = d;

      const candidates: [Box, string | null][] =
        l.kind === 'checkpoint'
          ? [
              [[x + GAP_PX, y - h / 2, x + GAP_PX + w, y + h / 2], KIND_STYLE.checkpoint.transform as string],
              [[x - GAP_PX - w, y - h / 2, x - GAP_PX, y + h / 2], FLIPPED],
            ]
          : l.kind === 'stack'
            ? [[[x - w / 2, y - h / 2, x + w / 2, y + h / 2], null]]
            : [[[x - w / 2, y - 1.4 * h, x + w / 2, y - 0.4 * h], null]];

      const own = l.kind === 'height' ? l.key.slice('height-'.length) : null;
      const fits = ([b]: [Box, string | null]) =>
        (l.kind !== 'checkpoint' || (b[0] >= 0 && b[2] <= size.width)) &&
        !placed.some((p) => overlaps(p, b)) &&
        (l.kind === 'stack' || !stacks.some((st) => st.key !== own && overlaps(st.box, b)));
      const pick = candidates.find(fits);

      if (!pick) {
        el.style.visibility = 'hidden';
        continue;
      }
      placed.push(pick[0]);
      el.style.visibility = 'visible';
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (pick[1] && el.firstElementChild instanceof HTMLElement) el.firstElementChild.style.transform = pick[1];
    }
  });

  return null;
}
