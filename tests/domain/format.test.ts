import { expect, test } from 'vitest';
import { formatDelta, formatHeight } from '@/lib/domain/format';

test('formatHeight', () => {
  expect(formatHeight(0.85)).toBe('85 cm');
  expect(formatHeight(3.412)).toBe('3.41 m');
  expect(formatHeight(8849)).toBe('8.8 km');
  expect(formatHeight(11000)).toBe('11 km');
  expect(formatHeight(0)).toBe('0 cm');
});

test('formatDelta', () => {
  expect(formatDelta(0.13)).toBe('+13 cm');
  expect(formatDelta(-0.04)).toBe('−4 cm');
});
