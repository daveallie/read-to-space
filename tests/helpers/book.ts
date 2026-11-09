import type { StackBook } from '@/lib/domain/types';

let n = 0;

export function makeBook(over: Partial<StackBook> = {}): StackBook {
  n += 1;
  return {
    id: `${n}:r`,
    bookId: n,
    title: `Book ${n}`,
    author: 'Author',
    slug: `book-${n}`,
    pages: 400,
    pagesEstimated: false,
    format: 'paperback',
    sizing: 'paperback',
    dims: { thickness: 0.02, length: 0.2, width: 0.132 },
    coverUrl: null,
    finish: { year: 2025, month: 1, day: 1, precision: 'day' },
    series: null,
    genre: null,
    readIndex: 1,
    readCount: 1,
    ...over,
  };
}
