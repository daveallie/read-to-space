import { expect, test } from 'vitest';
import { formatDelta, formatFinish, formatHeight, formatThickness } from '@/lib/domain/format';

test('formatHeight', () => {
  expect(formatHeight(0.85)).toBe('85 cm');
  expect(formatHeight(3.412)).toBe('3.41 m');
  expect(formatHeight(9.994)).toBe('9.99 m');
  expect(formatHeight(10)).toBe('10 m');
  expect(formatHeight(53.2)).toBe('53 m');
  expect(formatHeight(330.4)).toBe('330 m');
  expect(formatHeight(999.4)).toBe('999 m');
  expect(formatHeight(8849)).toBe('8.8 km');
  expect(formatHeight(11000)).toBe('11 km');
  expect(formatHeight(0)).toBe('0 cm');
});

test('formatDelta', () => {
  expect(formatDelta(0.13)).toBe('+13 cm');
  expect(formatDelta(-0.04)).toBe('−4 cm');
});

test('formatFinish by precision', () => {
  expect(formatFinish({ year: 2025, month: 11, day: 9, precision: 'day' })).toBe('9 Nov 2025');
  expect(formatFinish({ year: 2025, month: 11, day: null, precision: 'month' })).toBe('Nov 2025');
  expect(formatFinish({ year: 2025, month: null, day: null, precision: 'year' })).toBe('2025');
  expect(formatFinish({ year: null, month: null, day: null, precision: 'none' })).toBe('Date unknown');
});

test('formatThickness', () => {
  expect(formatThickness(0.0172)).toBe('17.2 mm');
});
