import { describe, expect, test } from 'vitest';
import { sampleLibrary, scaleLibrary, withThickBook } from '@/lib/demo/sampleLibrary';

const today = { year: 2026, month: 3, day: 14 };

describe('sampleLibrary', () => {
  test('is deterministic for the same today', () => {
    expect(sampleLibrary(today)).toEqual(sampleLibrary(today));
  });

  test('has 150-180 books across exactly 4 years', () => {
    const { books } = sampleLibrary(today);
    expect(books.length).toBeGreaterThanOrEqual(150);
    expect(books.length).toBeLessThanOrEqual(180);
    expect(new Set(books.map((b) => b.finish.year)).size).toBe(4);
  });

  test('every thickness is positive and nothing finishes after today', () => {
    const { books } = sampleLibrary(today);
    for (const b of books) expect(b.dims.thickness).toBeGreaterThan(0);
    for (const b of books.filter((x) => x.finish.year === today.year && x.finish.month)) {
      expect(b.finish.month!).toBeLessThanOrEqual(today.month);
      if (b.finish.month === today.month && b.finish.day) expect(b.finish.day).toBeLessThanOrEqual(today.day);
    }
  });

  test('is sorted by (year, month, day)', () => {
    const keys = sampleLibrary(today).books.map(
      (b) => b.finish.year! * 10000 + (b.finish.month ?? 0) * 100 + (b.finish.day ?? 0),
    );
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
  });

  test('includes series, re-reads, estimated pages and varied formats', () => {
    const { books } = sampleLibrary(today);
    expect(books.some((b) => b.series)).toBe(true);
    expect(books.filter((b) => b.readCount === 2).length).toBeGreaterThanOrEqual(2);
    expect(new Set(books.map((b) => b.format)).size).toBeGreaterThan(2);
    expect(new Set(books.map((b) => b.id)).size).toBe(books.length);
  });
});

describe('demo variants', () => {
  test('scaleLibrary repeats each book in place with distinct ids and bookIds', () => {
    const base = sampleLibrary(today);
    const { books } = scaleLibrary(base, 3);
    expect(books).toHaveLength(base.books.length * 3);
    expect(new Set(books.map((b) => b.id)).size).toBe(books.length);
    expect(new Set(books.map((b) => b.bookId)).size).toBe(new Set(base.books.map((b) => b.bookId)).size * 3);
    expect(books.slice(0, 3).map((b) => b.title)).toEqual(Array(3).fill(base.books[0].title));
  });

  test('withThickBook adds a 4000-page book on top', () => {
    const { books } = withThickBook(sampleLibrary(today));
    const thick = books.at(-1)!;
    expect(thick.pages).toBe(4000);
    expect(thick.dims.thickness).toBeGreaterThan(0.2);
  });
});
