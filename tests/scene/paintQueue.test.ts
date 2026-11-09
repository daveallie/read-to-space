import { expect, test } from 'vitest';
import { COVER, PaintQueue, paintRank, SPINE } from '@/components/scene/paintQueue';

const drain = (q: PaintQueue) => {
  const out: [number, number][] = [];
  for (let job = q.take(); job; job = q.take()) out.push([job.index, job.mask]);
  return out;
};

test('on-screen books paint nearest first, then off-screen nearest first, then books out of the view', () => {
  const q = new PaintQueue();
  for (let i = 0; i < 5; i++) q.mark(i, SPINE | COVER);
  const ranks = [paintRank(true, 9), paintRank(false, 1), paintRank(true, 4), paintRank(null, 0), paintRank(false, 0.5)];
  q.prioritise((i) => ranks[i]);
  expect(drain(q).map(([i]) => i)).toEqual([2, 0, 4, 1, 3]);
  expect(q.size).toBe(0);
});

test('marks merge kinds for a pending book and re-queue a painted one', () => {
  const q = new PaintQueue();
  q.mark(1, SPINE);
  q.mark(1, COVER);
  q.mark(2, SPINE);
  expect(q.size).toBe(2);
  expect(q.take()).toEqual({ index: 1, mask: SPINE | COVER });
  q.mark(1, SPINE);
  expect(drain(q)).toEqual([
    [2, SPINE],
    [1, SPINE],
  ]);
});

test('reprioritising reorders what is still pending', () => {
  const q = new PaintQueue();
  for (let i = 0; i < 4; i++) q.mark(i, SPINE);
  q.prioritise((i) => i);
  expect(q.take()?.index).toBe(0);
  q.prioritise((i) => -i);
  expect(drain(q).map(([i]) => i)).toEqual([3, 2, 1]);
});

test('clear drops everything pending', () => {
  const q = new PaintQueue();
  q.mark(0, SPINE);
  q.clear();
  expect(q.take()).toBeNull();
  expect(q.size).toBe(0);
});
