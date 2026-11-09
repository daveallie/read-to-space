import { Frustum, Matrix4, Sphere, Vector3, type Camera } from 'three';
import type { Placement } from '@/lib/domain/stacks';

export interface NearCandidate {
  id: string;
  /** Squared distance from the camera. */
  d2: number;
  onScreen: boolean;
}

// Current members count as this much nearer (squared, ~0.8x distance) so boundary books don't swap every tick.
const KEEP = 0.64;

/** Ids of the `count` books to draw in detail: on-screen first, nearest first, favouring the current set. */
export function pickNear(candidates: NearCandidate[], current: ReadonlySet<string>, count: number): string[] {
  const score = (c: NearCandidate) => (current.has(c.id) ? c.d2 * KEEP : c.d2);
  return candidates
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => Number(b.c.onScreen) - Number(a.c.onScreen) || a.s - b.s)
    .slice(0, count)
    .map(({ c }) => c.id);
}

const _m = new Matrix4();
const _s = new Sphere();
const _v = new Vector3();

/** Returns a test for whether a placed book (with a margin that grows with distance) is in the camera's view. */
export function viewTest(camera: Camera): (p: Placement, d2: number) => boolean {
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // 0.15 * distance ≈ 8.5° margin, so books just past the edge are ready before they scroll in.
  return (p, d2) => frustum.intersectsSphere(_s.set(_v.set(p.x, p.y, p.z), 0.3 + 0.15 * Math.sqrt(d2)));
}
