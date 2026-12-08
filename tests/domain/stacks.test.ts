import { describe, expect, test } from 'vitest';
import { makeBook } from '../helpers/book';
import { computeStats, groupsFor, groupX, layoutStack, sameDateHeight, yearOnlyCount } from '@/lib/domain/stacks';
import type { Precision } from '@/lib/domain/types';

const T = { year: 2026, month: 11, day: 9 };
const d = (y: number, m: number | null, p: Precision = m ? 'day' : 'year') =>
  makeBook({ finish: { year: y, month: m, day: m ? 1 : null, precision: p } });

describe('stacks', () => {
  test('years view lists only years with dated books, no gaps or empty current year', () => {
    expect(groupsFor([d(2022, 3), d(2024, 5)], { kind: 'years' }, T).map((g) => g.key)).toEqual(['2022', '2024']);
  });
  test('years view can be narrowed to chosen years', () => {
    const bs = [d(2022, 3), d(2023, 1), d(2024, 5)];
    expect(groupsFor(bs, { kind: 'years' }, T, [2024, 2022]).map((g) => g.key)).toEqual(['2022', '2024']);
    expect(groupsFor(bs, { kind: 'years' }, T, [])).toEqual([]);
  });
  test('stacks sit 0.35 m apart, centred on zero', () => {
    expect(groupX(0, 4)).toBeCloseTo(-0.525, 6);
    expect(groupX(3, 4) - groupX(2, 4)).toBeCloseTo(0.35, 6);
    expect(groupX(0, 1)).toBe(0);
  });
  test('undated books only in all', () => {
    const u = makeBook({ finish: { year: null, month: null, day: null, precision: 'none' } });
    expect(groupsFor([u, d(2025, 1)], { kind: 'all' }, T)[0].books).toHaveLength(2);
    expect(groupsFor([u, d(2025, 1)], { kind: 'years' }, T).flatMap((g) => g.books)).toHaveLength(1);
  });
  test('months view excludes year-precision and stops at current month', () => {
    const g = groupsFor([d(2026, 2), d(2026, null)], { kind: 'months', year: 2026 }, T);
    expect(g).toHaveLength(11);
    expect(g[1].books).toHaveLength(1);
    expect(g[1].key).toBe('2026-02');
    expect(g[0].label).toBe('Jan');
    expect(yearOnlyCount([d(2026, 2), d(2026, null)], 2026)).toBe(1);
    expect(groupsFor([], { kind: 'months', year: 2025 }, T)).toHaveLength(12);
  });
  test('series view: one stack per series in series order, tallest first, standalone last', () => {
    const s = (name: string, position: number | null, thickness = 0.02) =>
      makeBook({ series: { name, position }, dims: { thickness, length: 0.2, width: 0.132 } });
    const lone = makeBook({ dims: { thickness: 0.5, length: 0.2, width: 0.132 } });
    const a3 = s('A', 3);
    const a1 = s('A', 1);
    const aNull = s('A', null);
    const b1 = s('B', 1, 0.1);
    const g = groupsFor([lone, a3, aNull, b1, a1], { kind: 'series' }, T);
    expect(g.map((x) => x.key)).toEqual(['B', 'A', 'Standalone']);
    expect(g[1].books).toEqual([a1, a3, aNull]);
    expect(g[1].label).toBe('A');
    expect(g[2].books).toEqual([lone]);
    expect(groupsFor([], { kind: 'series' }, T)).toEqual([]);
  });
  test('group height sums thickness', () => {
    expect(groupsFor([d(2025, 1), d(2025, 2)], { kind: 'all' }, T)[0].height).toBeCloseTo(0.04, 6);
  });
  test('empty library is safe', () => {
    expect(computeStats([])).toEqual({ books: 0, pages: 0, height: 0, estimated: 0 });
    expect(groupsFor([], { kind: 'years' }, T)).toEqual([]);
  });
  test('stats count pages, height and estimated pages', () => {
    const s = computeStats([makeBook({ pages: 100 }), makeBook({ pages: 200, pagesEstimated: true })]);
    expect(s.books).toBe(2);
    expect(s.pages).toBe(300);
    expect(s.estimated).toBe(1);
    expect(s.height).toBeCloseTo(0.04, 6);
  });
  test('layout stacks by thickness with bounded seeded jitter', () => {
    const bs = [makeBook({ id: 'a' }), makeBook({ id: 'b' })];
    const p = layoutStack(bs, 1);
    expect(p[0].y).toBeCloseTo(0.01, 6);
    expect(p[1].y).toBeCloseTo(0.03, 6);
    for (const q of p) {
      expect(Math.abs(q.x - 1)).toBeLessThanOrEqual(0.008);
      expect(Math.abs(q.z)).toBeLessThanOrEqual(0.008);
      expect(Math.abs(q.rotY)).toBeLessThanOrEqual(0.07);
    }
    expect(layoutStack(bs, 1)).toEqual(p);
  });
  test('same-date height', () => expect(sameDateHeight([d(2025, 3), d(2025, 12), d(2025, null)], 2025, T)).toBeCloseTo(0.02, 6));
});
