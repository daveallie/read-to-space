import { describe, expect, test } from 'vitest';
import { makeBook } from '../helpers/book';
import {
  landmarkBox,
  landmarkFraming,
  landmarkLeft,
  landmarksFor,
  sceneLayout,
  shadowExtent,
  viewFraming,
} from '@/components/scene/layout';
import { frameStack, CAMERA_DIR } from '@/components/scene/framing';
import { CHECKPOINTS } from '@/lib/domain/checkpoints';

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
    expect(l.placements.get(a.id)!.x).toBeCloseTo(-0.175, 1);
    expect(l.placements.get(c.id)!.x).toBeCloseTo(0.175, 1);
    expect(l.stackIndex.get(b.id)).toBe(0);
    expect(l.stackIndex.get(c.id)).toBe(1);
    expect(l.maxHeight).toBeCloseTo(0.04, 6);
    expect(l.minX).toBeCloseTo(-0.175, 6);
    expect(l.maxX).toBeCloseTo(0.175, 6);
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

  test('a narrow canvas backs off so the same width stays in view', () => {
    const wide = frameStack(0, 0, 4, 1.3);
    const narrow = frameStack(0, 0, 4, 1.3 / 2);
    expect(narrow.position.distanceTo(narrow.target)).toBeCloseTo(wide.position.distanceTo(wide.target) * 2, 6);
    const wider = frameStack(0, 0, 4, 2);
    expect(wider.position.distanceTo(wider.target)).toBeCloseTo(4, 6);
  });

  test('never closer than minDist and never targets below 0.35 m', () => {
    const { position, target } = frameStack(0, 0, 2.5);
    expect(target.y).toBe(0.35);
    expect(position.distanceTo(target)).toBeCloseTo(2.5, 6);
  });
});

describe('viewFraming', () => {
  test('years view leaves room right of the checkpoint lines for their labels', () => {
    const l = sceneLayout([at(2023), at(2024), at(2025), at(2026)], { kind: 'years' }, T);
    const f = viewFraming(l, { kind: 'years' });
    const left = l.minX - 0.9;
    expect(f.x).toBeGreaterThan((left + l.maxX) / 2 + 0.3);
    expect(f.minDist).toBeGreaterThan((l.maxX - left + 2) * 1.2);
  });
});

describe('empty framing', () => {
  test('an empty scene is framed like a small stack, not a close-up of the person', () => {
    for (const view of [{ kind: 'all' } as const, { kind: 'years' } as const]) {
      const f = viewFraming(sceneLayout([], view, T), view);
      expect(f.minDist).toBeGreaterThanOrEqual(6);
      expect(f.height).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('landmarks', () => {
  const tall = (h: number) => ({ ...sceneLayout([], { kind: 'all' }, T), maxHeight: h });

  test('nothing until the tallest stack passes 9 m, then the next checkpoint and the last one passed', () => {
    expect(landmarksFor(9, null)).toEqual({ next: null, trophy: null });
    const { next, trophy } = landmarksFor(10, null);
    expect(next?.id).toBe('power-pole');
    expect(trophy?.id).toBe('two-storey-house');
  });

  test('a fly-to shows the flown-to checkpoint even for a short stack, keeping the real trophy', () => {
    const { next, trophy } = landmarksFor(1, 330);
    expect(next?.id).toBe('eiffel-tower');
    expect(trophy?.id).toBe('kitchen-bench');
  });

  test('past the Kármán line there is only the trophy', () => {
    const { next, trophy } = landmarksFor(120000, null);
    expect(next).toBeNull();
    expect(trophy?.id).toBe('karman-line');
  });

  test('the silhouette stands 0.6 × its width right of the towers and the framing covers both', () => {
    const l = tall(20);
    const left = landmarkLeft(l, 50);
    expect(left).toBeCloseTo(l.maxX + 0.12 + 30, 6);
    const f = landmarkFraming(l, 93, 50);
    expect(f.height).toBe(93);
    expect(f.x).toBeCloseTo((l.minX - 0.9 + left + 50) / 2, 6);
    expect(f.minDist).toBeGreaterThan(left + 50 - (l.minX - 0.9));
    expect(landmarkFraming(l, 0.45, 0.4).height).toBe(20);
  });

  test('ground landmarks stand at true scale; aloft ones are icon-sized markers centred on their altitude', () => {
    const at = (id: string) => CHECKPOINTS.find((c) => c.id === id)!;
    expect(landmarkBox(at('statue-of-liberty'))).toEqual({ size: 93, base: 0 });
    for (const id of ['cruising-altitude', 'weather-balloon', 'karman-line']) {
      const cp = at(id);
      const { size, base } = landmarkBox(cp);
      expect(size).toBeLessThan(cp.height * 0.1);
      expect(base + size / 2).toBeCloseTo(cp.height, 6);
    }
  });

  test('shadows cover the scene up to 300 m, then switch off', () => {
    expect(shadowExtent(tall(1))).toBe(6);
    expect(shadowExtent(tall(50))).toBeCloseTo(60, 6);
    expect(shadowExtent(tall(301))).toBeNull();
  });
});
