import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Vector3 } from 'three';
import { create } from 'zustand';
import { easeInOutCubic } from './animation';
import { frameStack, type CameraPose } from './framing';
import { landmarkFraming, landmarksFor, type SceneLayout } from './layout';
import { silhouette } from './silhouettes';

export { CAMERA_DIR, FOV, frameStack, type CameraPose } from './framing';

export const TWEEN_MS = 1100;

// A store rather than R3F state so panels outside the Canvas can request fly-tos too.
const useRequests = create<{ seq: number; pose: CameraPose | null }>(() => ({ seq: 0, pose: null }));

const tweenTo = (pose: CameraPose) => useRequests.setState((s) => ({ seq: s.seq + 1, pose }));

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

export function useCameraTween(): { tweenTo: (pose: CameraPose) => void } {
  return { tweenTo };
}

/** Frames the towers and the silhouette of the checkpoint at this altitude. */
export function flyToAltitude(altitude: number, layout: SceneLayout): void {
  const cp = landmarksFor(layout.maxHeight, altitude).next;
  const f = landmarkFraming(layout, altitude, cp ? cp.height * silhouette(cp).aspect : 0);
  tweenTo(frameStack(f.x, f.height, f.minDist));
}

interface Controls {
  target: Vector3;
  update(): void;
  addEventListener(type: 'start', fn: () => void): void;
  removeEventListener(type: 'start', fn: () => void): void;
}

export function CameraRig(): null {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const seen = useRef(useRequests.getState().seq);
  const active = useRef<{ from: CameraPose; to: CameraPose; start: number } | null>(null);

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
    const { seq, pose } = useRequests.getState();
    const now = performance.now();
    if (seq !== seen.current && pose) {
      seen.current = seq;
      active.current = { from: { position: camera.position.clone(), target: controls.target.clone() }, to: pose, start: now };
    }
    const t = active.current;
    if (!t) return;
    const p = Math.min(1, (now - t.start) / TWEEN_MS);
    const e = easeInOutCubic(p);
    camera.position.lerpVectors(t.from.position, t.to.position, e);
    controls.target.lerpVectors(t.from.target, t.to.target, e);
    controls.update();
    if (p >= 1) active.current = null;
  });

  return null;
}
