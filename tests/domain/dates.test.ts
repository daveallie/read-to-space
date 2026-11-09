import { expect, test } from 'vitest';
import { countsBySameDate, parseFinish } from '@/lib/domain/dates';

test('day precision', () => expect(parseFinish('2025-01-01', 1)).toEqual({ year: 2025, month: 1, day: 1, precision: 'day' }));
test('timestamp strings keep their written date', () => expect(parseFinish('2025-01-01T00:00:00+00:00', 1)).toMatchObject({ year: 2025, month: 1, day: 1 }));
test('null precision with a date means day', () => expect(parseFinish('2024-12-31', null).precision).toBe('day'));
test('month precision', () => expect(parseFinish('2025-03-01', 2)).toEqual({ year: 2025, month: 3, day: null, precision: 'month' }));
test('year precision', () => expect(parseFinish('2025-01-01', 3)).toEqual({ year: 2025, month: null, day: null, precision: 'year' }));
test('no date', () => expect(parseFinish(null, null)).toEqual({ year: null, month: null, day: null, precision: 'none' }));
const T = { year: 2026, month: 11, day: 9 };
test('same-date rules', () => {
  expect(countsBySameDate(parseFinish('2025-11-09', 1), T)).toBe(true);
  expect(countsBySameDate(parseFinish('2025-11-10', 1), T)).toBe(false);
  expect(countsBySameDate(parseFinish('2025-10-01', 2), T)).toBe(true);
  expect(countsBySameDate(parseFinish('2025-11-01', 2), T)).toBe(false);
  expect(countsBySameDate(parseFinish('2025-01-01', 3), T)).toBe(false);
  expect(countsBySameDate(parseFinish('2024-02-29', 1), { year: 2026, month: 3, day: 1 })).toBe(true);
});
