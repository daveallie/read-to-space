import { describe, expect, test } from 'vitest';
import { CHECKPOINTS } from '@/data/checkpoints';
import { gaugePosition, progress } from '@/lib/domain/checkpoints';

describe('checkpoints', () => {
  test('20 checkpoints, ascending, ending at Kármán', () => {
    expect(CHECKPOINTS).toHaveLength(20);
    expect(CHECKPOINTS.map((c) => c.height)).toEqual([0.45, 0.9, 1.75, 2.1, 3.05, 4.4, 5.5, 9, 12, 30, 56, 93, 139, 330, 443, 828, 8849, 11000, 35000, 100000]);
  });
  test('zero height', () => expect(progress(0)).toMatchObject({ passed: null, next: { id: 'coffee-table' }, fraction: 0, remaining: 0.45 }));
  test('between checkpoints', () => {
    const p = progress(40);
    expect(p.passed!.id).toBe('christ-the-redeemer');
    expect(p.next!.id).toBe('leaning-tower-of-pisa');
    expect(p.fraction).toBeCloseTo(10 / 26, 6);
    expect(p.remaining).toBeCloseTo(16, 6);
  });
  test('exactly on a checkpoint counts as passed', () => expect(progress(1.75).passed!.id).toBe('you'));
  test('beyond space', () => expect(progress(150000)).toMatchObject({ next: null, fraction: 1, remaining: 0 }));
  test('gauge', () => {
    expect(gaugePosition(0)).toBe(0);
    expect(gaugePosition(100000)).toBe(1);
    expect(gaugePosition(1e9)).toBe(1);
    expect(gaugePosition(9)).toBeCloseTo(0.2, 2);
  });
  test('every checkpoint has a unique id and a silhouette', () => {
    expect(new Set(CHECKPOINTS.map((c) => c.id)).size).toBe(20);
    for (const c of CHECKPOINTS) expect(c.silhouette).toMatch(/^M/);
  });
});
