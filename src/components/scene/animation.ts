import type { Placement } from '@/lib/domain/stacks';

export interface Tween { from: Placement; to: Placement; start: number; dur: number; arc: number }

export const DROP_HEIGHT = 2.5;

export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

export function dropIn(to: Placement, stackIndex: number, now: number): Tween {
  return { from: { ...to, y: to.y + DROP_HEIGHT }, to, start: now + stackIndex * 35, dur: 650, arc: 0 };
}

export function moveTo(from: Placement, to: Placement, stackIndex: number, now: number): Tween {
  return { from, to, start: now + stackIndex * 10, dur: 900, arc: 0.25 };
}

export function poseAt(t: Tween, now: number): { pose: Placement; done: boolean } {
  const p = Math.min(1, Math.max(0, (now - t.start) / t.dur));
  if (p >= 1) return { pose: t.to, done: true };
  const e = easeInOutCubic(p);
  const lerp = (a: number, b: number) => a + (b - a) * e;
  return {
    pose: {
      x: lerp(t.from.x, t.to.x),
      y: lerp(t.from.y, t.to.y) + t.arc * Math.sin(Math.PI * e),
      z: lerp(t.from.z, t.to.z),
      rotY: lerp(t.from.rotY, t.to.rotY),
    },
    done: false,
  };
}
