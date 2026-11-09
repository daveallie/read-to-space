import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Vector3 } from 'three';
import { create } from 'zustand';
import { easeInOutCubic } from './animation';
import { frameStack, setViewAspect, type CameraPose } from './framing';
import type { Checkpoint } from '@/lib/domain/checkpoints';
import type { View } from '@/lib/domain/stacks';
import { landmarkBox, landmarkFraming, landmarksFor, viewFraming, type SceneLayout } from './layout';
import { silhouette } from './silhouettes';

export { CAMERA_DIR, FOV, frameStack, type CameraPose } from './framing';

export const TWEEN_MS = 1100;

// A store rather than R3F state so panels outside the Canvas can request fly-tos too.
const useRequests = create<{ seq: number; pose: CameraPose | null; ms: number }>(() => ({ seq: 0, pose: null, ms: TWEEN_MS }));

const tweenTo = (pose: CameraPose, ms = TWEEN_MS) => useRequests.setState((s) => ({ seq: s.seq + 1, pose, ms }));

/** Calls `fn` whenever a camera fly is requested; returns the unsubscribe. */
export const onCameraFly = (fn: () => void): (() => void) =>
  useRequests.subscribe((s, prev) => {
    if (s.seq !== prev.seq) fn();
  });

let pendingFly: CameraPose | null = null;

/** The next view change flies here instead of framing the whole view. */
export const setPendingFly = (pose: CameraPose | null) => {
  pendingFly = pose;
};
export const takePendingFly = (): CameraPose | null => {
  const p = pendingFly;
  pendingFly = null;
  return p;
};

export function useCameraTween(): { tweenTo: (pose: CameraPose, ms?: number) => void } {
  return { tweenTo };
}

function landmarkPose(layout: SceneLayout, cp: Checkpoint, altitude: number): CameraPose {
  const f = landmarkFraming(layout, altitude, landmarkBox(cp).size * silhouette(cp).aspect);
  return frameStack(f.x, f.height, f.minDist);
}

/** The view's framing, widened to take in the next landmark once the tallest stack passes 9 m. */
export function viewPose(layout: SceneLayout, view: View): CameraPose {
  const next = landmarksFor(layout.maxHeight, null).next;
  if (next) return landmarkPose(layout, next, next.height);
  const f = viewFraming(layout, view);
  return frameStack(f.x, f.height, f.minDist);
}

/** Frames the towers and the checkpoint at this altitude. */
export function flyToAltitude(altitude: number, layout: SceneLayout): void {
  const cp = landmarksFor(layout.maxHeight, altitude).next;
  const f = landmarkFraming(layout, altitude, 0);
  tweenTo(cp ? landmarkPose(layout, cp, altitude) : frameStack(f.x, f.height, f.minDist));
}

/** Back to the current view's own framing. */
export function flyHome(layout: SceneLayout, view: View): void {
  tweenTo(viewPose(layout, view));
}

interface Controls {
  target: Vector3;
  update(): void;
  addEventListener(type: 'start', fn: () => void): void;
  removeEventListener(type: 'start', fn: () => void): void;
}

export function CameraRig(): null {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const seen = useRef(useRequests.getState().seq);
  const active = useRef<{ from: CameraPose; to: CameraPose; start: number; ms: number } | null>(null);

  useEffect(() => setViewAspect(size.width / size.height), [size]);

  useEffect(() => {
    if (!controls) return;
    const cancel = () => {
      active.current = null;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  useFrame(() => {
    if (!controls) return;
    const { seq, pose, ms } = useRequests.getState();
    const now = performance.now();
    if (seq !== seen.current && pose) {
      seen.current = seq;
      active.current = { from: { position: camera.position.clone(), target: controls.target.clone() }, to: pose, start: now, ms };
    }
    const t = active.current;
    if (!t) return;
    const p = t.ms > 0 ? Math.min(1, (now - t.start) / t.ms) : 1;
    const e = easeInOutCubic(p);
    camera.position.lerpVectors(t.from.position, t.to.position, e);
    controls.target.lerpVectors(t.from.target, t.to.target, e);
    controls.update();
    if (p >= 1) active.current = null;
  });

  return null;
}
