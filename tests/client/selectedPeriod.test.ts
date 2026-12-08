import { describe, expect, it } from 'vitest';
import { selectPeriod } from '@/lib/client/selectedPeriod';
import { makeBook } from '../helpers/book';

const today = { year: 2026, month: 11, day: 9 };
const t = (n: number) => ({ dims: { thickness: n, length: 0.2, width: 0.132 } });
const books = [
  makeBook({ ...t(0.1), finish: { year: 2019, month: 3, day: 1, precision: 'day' } }),
  makeBook({ ...t(0.2), finish: { year: 2019, month: 4, day: 1, precision: 'day' } }),
  makeBook({ ...t(0.05), finish: { year: 2026, month: 2, day: 1, precision: 'day' } }),
  makeBook({ ...t(0.01), finish: { year: null, month: null, day: null, precision: 'none' } }),
];

describe('selectPeriod', () => {
  it('All time totals every book, including undated', () => {
    expect(selectPeriod(books, { kind: 'all' }, 2019, today).stats.height).toBeCloseTo(0.36);
  });

  it('Series totals every book, like All time', () => {
    expect(selectPeriod(books, { kind: 'series' }, 2019, today).stats.height).toBeCloseTo(0.36);
  });

  it('Years uses the picked year, not the tallest stack', () => {
    const p = selectPeriod(books, { kind: 'years' }, 2026, today);
    expect(p.year).toBe(2026);
    expect(p.stats.height).toBeCloseTo(0.05);
  });

  it('defaults to the latest dated year when none is picked', () => {
    expect(selectPeriod(books, { kind: 'years' }, null, today).year).toBe(2026);
  });

  it('Months uses its own year regardless of the picked year', () => {
    const p = selectPeriod(books, { kind: 'months', year: 2019 }, 2026, today);
    expect(p.year).toBe(2019);
    expect(p.stats.height).toBeCloseTo(0.3);
  });
});
