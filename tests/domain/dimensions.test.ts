import { expect, test } from 'vitest';
import { bookDimensions } from '@/lib/domain/dimensions';

test('thickness formula', () => {
  expect(bookDimensions(400, 'paperback', 'a').thickness).toBeCloseTo(0.0212, 6);
  expect(bookDimensions(400, 'hardcover', 'a').thickness).toBeCloseTo(0.024, 6);
});
test('hardcover footprint', () => expect(bookDimensions(100, 'hardcover', 'a')).toMatchObject({ length: 0.235, width: 0.155 }));
test('paperback footprint is seeded and in range', () => {
  const a = bookDimensions(100, 'paperback', 'x'), b = bookDimensions(100, 'paperback', 'x');
  expect(a).toEqual(b); expect(a.length).toBeGreaterThanOrEqual(0.2); expect(a.length).toBeLessThanOrEqual(0.215);
  expect(a.width).toBeCloseTo(a.length * 0.66, 6);
});
