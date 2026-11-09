import { describe, expect, test } from 'vitest';
import { makeBook } from '../helpers/book';
import { sceneLayout, viewFraming } from '@/components/scene/layout';
import { frameStack, CAMERA_DIR } from '@/components/scene/framing';

const T = { year: 2026, month: 11, day: 9 };
const at = (y: number | null) =>
  makeBook({ finish: { year: y, month: y ? 3 : null, day: y ? 1 : null, precision: y ? 'day' : 'none' } });

describe('sceneLayout', () => {
  test('places each book in its stack and records its index within the stack', () => {
    const a = at(2025);
    const b = at(2026);
    const c = at(2026);
    const l = sceneLayout([a, b, c], { kind: 'years' }, T);
    expect(l.stacks.map((s) => s.key)).toEqual(['2025', '2026']);
    expect(l.placements.get(a.id)!.x).toBeCloseTo(-0.375, 1);
    expect(l.placements.get(c.id)!.x).toBeCloseTo(0.375, 1);
    expect(l.stackIndex.get(b.id)).toBe(0);
    expect(l.stackIndex.get(c.id)).toBe(1);
    expect(l.maxHeight).toBeCloseTo(0.04, 6);
    expect(l.minX).toBeCloseTo(-0.375, 6);
    expect(l.maxX).toBeCloseTo(0.375, 6);
  });

  test('books outside the view get no placement', () => {
    const u = at(null);
    const l = sceneLayout([u, at(2026)], { kind: 'years' }, T);
    expect(l.placements.has(u.id)).toBe(false);
    expect(sceneLayout([u], { kind: 'all' }, T).placements.has(u.id)).toBe(true);
  });

  test('empty library has finite numbers everywhere', () => {
    for (const view of [{ kind: 'all' } as const, { kind: 'years' } as const, { kind: 'months', year: 2026 } as const]) {
      const l = sceneLayout([], view, T);
      expect(l.placements.size).toBe(0);
      expect([l.minX, l.maxX, l.maxHeight].every(Number.isFinite)).toBe(true);
      const f = viewFraming(l, view);
      const pose = frameStack(f.x, f.height, f.minDist);
      expect([pose.position.x, pose.position.y, pose.position.z, pose.target.y].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('frameStack', () => {
  test('backs off along the camera direction by the fov-fitting distance', () => {
    const { position, target } = frameStack(1, 10, 1);
    expect(target.x).toBe(1);
    expect(target.y).toBe(5);
    const dist = (10 / 2 / Math.tan((40 * Math.PI) / 360)) * 1.35;
    expect(position.distanceTo(target)).toBeCloseTo(dist, 6);
    expect(position.clone().sub(target).normalize().dot(CAMERA_DIR)).toBeCloseTo(1, 6);
  });

  test('never closer than minDist and never targets below 0.35 m', () => {
    const { position, target } = frameStack(0, 0, 2.5);
    expect(target.y).toBe(0.35);
    expect(position.distanceTo(target)).toBeCloseTo(2.5, 6);
  });
});
