import { describe, expect, test } from 'vitest';
import { dropIn, easeInOutCubic, moveTo, poseAt, StackMotion } from '@/components/scene/animation';

const to = { x: 1, y: 0.5, z: 0, rotY: 0.1 };

describe('animation', () => {
  test('easeInOutCubic hits its endpoints and midpoint', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });

  test('drop-in starts 2.5 m above, waits 35 ms per stack index and lasts 650 ms', () => {
    const t = dropIn(to, 4, 1000);
    expect(poseAt(t, 1000).pose.y).toBeCloseTo(3, 6);
    expect(poseAt(t, 1000 + 140).pose.y).toBeCloseTo(3, 6);
    const end = poseAt(t, 1000 + 140 + 650);
    expect(end.done).toBe(true);
    expect(end.pose).toEqual(to);
    expect(poseAt(t, 1000 + 140 + 600).done).toBe(false);
  });

  test('moves over 900 ms, staggered 10 ms by index, with a 0.25 m arc', () => {
    const from = { x: 0, y: 0.5, z: 0, rotY: 0.1 };
    const t = moveTo(from, to, 3, 0);
    expect(poseAt(t, 30).pose).toEqual(from);
    const mid = poseAt(t, 30 + 450).pose;
    expect(mid.x).toBeCloseTo(0.5, 6);
    expect(mid.y).toBeCloseTo(0.75, 6);
    expect(poseAt(t, 930)).toEqual({ pose: to, done: true });
  });
});

describe('StackMotion', () => {
  const layout = (x: number) => ({
    placements: new Map([['a', { x, y: 0.01, z: 0, rotY: 0 }]]),
    stackIndex: new Map([['a', 0]]),
  });

  test('re-applying the same layout (StrictMode double effect) keeps the drop-in', () => {
    const m = new StackMotion();
    const l = layout(0);
    expect(m.apply(['a'], l, 0)).toBe(true);
    expect(m.apply(['a'], l, 5)).toBe(false);
    const t = m.tweens.get('a')!;
    expect(t.dur).toBe(650);
    expect(t.from.y).toBeCloseTo(2.51, 6);
  });

  test('a new layout moves books from their current pose', () => {
    const m = new StackMotion();
    m.apply(['a'], layout(0), 0);
    m.apply(['a'], layout(1), 10);
    const t = m.tweens.get('a')!;
    expect(t.dur).toBe(900);
    expect(t.to.x).toBe(1);
  });
});
