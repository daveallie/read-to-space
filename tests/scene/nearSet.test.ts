import { expect, test } from 'vitest';
import { pickNear, type NearCandidate } from '@/components/scene/nearSet';

const c = (id: string, d2: number, onScreen = true): NearCandidate => ({ id, d2, onScreen });

test('on-screen books outrank nearer off-screen ones', () => {
  const picked = pickNear([c('behind', 0.1, false), c('far', 9), c('mid', 4), c('beside', 0.2, false)], new Set(), 2);
  expect(picked).toEqual(['mid', 'far']);
});

test('spare slots go to the nearest off-screen books', () => {
  const picked = pickNear([c('a', 4), c('off-far', 2, false), c('off-near', 1, false)], new Set(), 2);
  expect(picked).toEqual(['a', 'off-near']);
});

test('current members survive small distance changes at the boundary', () => {
  const current = new Set(['held']);
  expect(pickNear([c('held', 1.2), c('rival', 1)], current, 1)).toEqual(['held']);
  expect(pickNear([c('held', 3), c('rival', 1)], current, 1)).toEqual(['rival']);
});
