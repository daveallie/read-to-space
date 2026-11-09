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

interface Targets { placements: Map<string, Placement>; stackIndex: Map<string, number> }

export class StackMotion {
  readonly poses = new Map<string, Placement>();
  readonly tweens = new Map<string, Tween>();
  private applied: Targets | null = null;

  /** No-op for an already-applied layout, so StrictMode's double effect can't turn drop-ins into moves. */
  apply(ids: string[], layout: Targets, now: number): boolean {
    if (this.applied === layout) return false;
    this.applied = layout;
    const keep = new Set(ids);
    for (const id of [...this.poses.keys()]) if (!keep.has(id)) this.poses.delete(id);
    this.tweens.clear();
    for (const id of ids) {
      const to = layout.placements.get(id);
      if (!to) continue;
      const index = layout.stackIndex.get(id) ?? 0;
      const from = this.poses.get(id);
      const t = from ? moveTo(from, to, index, now) : dropIn(to, index, now);
      this.tweens.set(id, t);
      this.poses.set(id, t.from);
    }
    return true;
  }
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
