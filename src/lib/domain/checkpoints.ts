import { CHECKPOINTS, type Checkpoint } from '@/data/checkpoints';

export type { Checkpoint };
export { CHECKPOINTS };

export const KARMAN = 100000;

export function progress(height: number): {
  passed: Checkpoint | null;
  next: Checkpoint | null;
  fraction: number;
  remaining: number;
} {
  const nextIndex = CHECKPOINTS.findIndex((c) => c.height > height);
  if (nextIndex === -1) {
    return { passed: CHECKPOINTS[CHECKPOINTS.length - 1], next: null, fraction: 1, remaining: 0 };
  }
  const next = CHECKPOINTS[nextIndex];
  const passed = nextIndex > 0 ? CHECKPOINTS[nextIndex - 1] : null;
  const base = passed?.height ?? 0;
  return {
    passed,
    next,
    fraction: (height - base) / (next.height - base),
    remaining: next.height - height,
  };
}

export function gaugePosition(height: number): number {
  const position = Math.log10(1 + height) / Math.log10(1 + KARMAN);
  return Math.min(1, Math.max(0, position));
}
