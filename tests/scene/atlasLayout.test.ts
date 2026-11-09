import { expect, test } from 'vitest';
import { cellRect, COARSE_ATLAS, DESKTOP_ATLAS, planAtlas } from '@/components/scene/atlasLayout';

test('a small library fits one trimmed page per atlas at full resolution', () => {
  const plan = planAtlas(171, DESKTOP_ATLAS);
  expect(plan.scale).toBe(1);
  expect(plan.spine).toMatchObject({ slotW: 256, slotH: 32, cols: 8, pages: 1, width: 2048, height: 22 * 32 });
  expect(plan.cover).toMatchObject({ slotW: 96, slotH: 64, cols: 21, pages: 1, width: 2016, height: 9 * 64 });
  expect(plan.bytes).toBeLessThan(DESKTOP_ATLAS.budget);
});

test('cells map row-major into pages, inset by the gutter, with UVs over the content area', () => {
  const plan = planAtlas(1200, { ...DESKTOP_ATLAS, budget: Infinity });
  const { spine } = plan;
  expect(spine.perPage).toBe(8 * 64);
  expect(spine.pages).toBe(3);
  expect(spine.height).toBe(2048);

  expect(cellRect(spine, 0)).toEqual({ page: 0, x: 2, y: 2, w: 252, h: 28, u: 2 / 2048, v: 2 / 2048, du: 252 / 2048, dv: 28 / 2048 });
  expect(cellRect(spine, 9)).toMatchObject({ page: 0, x: 256 + 2, y: 32 + 2 });
  expect(cellRect(spine, 512)).toMatchObject({ page: 1, x: 2, y: 2 });
  expect(cellRect(spine, 1199)).toMatchObject({ page: 2 });
  expect(() => cellRect(spine, 3 * 512)).toThrow();
});

test('capacity always covers every book', () => {
  for (const n of [0, 1, 7, 8, 9, 511, 512, 513, 2000, 5000, 20000]) {
    for (const profile of [DESKTOP_ATLAS, COARSE_ATLAS]) {
      const plan = planAtlas(n, profile);
      expect(plan.spine.pages * plan.spine.perPage).toBeGreaterThanOrEqual(n);
      expect(plan.cover.pages * plan.cover.perPage).toBeGreaterThanOrEqual(n);
      expect(plan.spine.width).toBeLessThanOrEqual(profile.pageSize);
      expect(plan.spine.height).toBeLessThanOrEqual(profile.pageSize);
    }
  }
});

test('over budget, per-book resolution drops instead of books', () => {
  const desktop = planAtlas(2000, DESKTOP_ATLAS);
  expect(desktop.scale).toBeLessThan(1);
  expect(desktop.bytes).toBeLessThanOrEqual(DESKTOP_ATLAS.budget);
  expect(desktop.spine.slotW).toBeLessThan(256);

  const coarse = planAtlas(2000, COARSE_ATLAS);
  expect(coarse.bytes).toBeLessThanOrEqual(COARSE_ATLAS.budget);
  expect(coarse.spine.slotW).toBeLessThan(COARSE_ATLAS.spine.w);
});

test('takes the largest resolution that fits the budget', () => {
  const full = planAtlas(2000, { ...DESKTOP_ATLAS, budget: Infinity });
  expect(full.scale).toBe(1);
  const tight = planAtlas(2000, { ...DESKTOP_ATLAS, budget: full.bytes - 1 });
  expect(tight.scale).toBeLessThan(1);
  expect(tight.bytes).toBeLessThan(full.bytes);
});

test('when even the smallest cells are over budget, the smallest cells are used', () => {
  const plan = planAtlas(2000, { ...DESKTOP_ATLAS, budget: 1 });
  expect(plan.scale).toBe(DESKTOP_ATLAS.scales.at(-1));
  expect(plan.spine.pages * plan.spine.perPage).toBeGreaterThanOrEqual(2000);
});

test('coarse pointers use half-size cells', () => {
  const plan = planAtlas(171, COARSE_ATLAS);
  expect(plan.spine).toMatchObject({ slotW: 128, slotH: 16 });
  expect(plan.cover).toMatchObject({ slotW: 48, slotH: 32 });
});
