import { countsBySameDate, type Today } from './dates';
import { hashSeed, mulberry32 } from './random';
import type { StackBook } from './types';

export type View = { kind: 'all' } | { kind: 'years' } | { kind: 'months'; year: number } | { kind: 'series' };

export interface Group { key: string; label: string; books: StackBook[]; height: number }

export interface Placement { x: number; y: number; z: number; rotY: number }

export interface Stats { books: number; pages: number; height: number; estimated: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const heightOf = (books: StackBook[]) => books.reduce((s, b) => s + b.dims.thickness, 0);

const group = (key: string, label: string, books: StackBook[]): Group => ({ key, label, books, height: heightOf(books) });

export const STANDALONE_KEY = 'Standalone';

/** One stack per series, each in series order, tallest first; standalone books last. */
function seriesGroups(books: StackBook[]): Group[] {
  const by = new Map<string, StackBook[]>();
  for (const b of books) {
    const key = b.series?.name ?? STANDALONE_KEY;
    const list = by.get(key);
    if (list) list.push(b);
    else by.set(key, [b]);
  }
  const pos = (b: StackBook) => b.series?.position ?? Infinity;
  return [...by]
    .map(([key, bs]) => group(key, key, key === STANDALONE_KEY ? bs : [...bs].sort((a, b) => pos(a) - pos(b))))
    .sort((a, b) => Number(a.key === STANDALONE_KEY) - Number(b.key === STANDALONE_KEY) || b.height - a.height || a.key.localeCompare(b.key));
}

/** `onlyYears` narrows the years view to those years. */
export function groupsFor(books: StackBook[], view: View, today: Today, onlyYears?: readonly number[]): Group[] {
  if (view.kind === 'all') return [group('all', 'All time', books)];
  if (view.kind === 'series') return seriesGroups(books);

  if (view.kind === 'years') {
    const years = [...new Set(books.map((b) => b.finish.year).filter((y): y is number => y !== null))].sort((a, b) => a - b);
    return years
      .filter((y) => !onlyYears || onlyYears.includes(y))
      .map((y) => group(String(y), String(y), books.filter((b) => b.finish.year === y)));
  }

  const last = view.year === today.year ? today.month : 12;
  const out: Group[] = [];
  for (let m = 1; m <= last; m++) {
    const inMonth = books.filter((b) => b.finish.year === view.year && b.finish.month === m && b.finish.precision !== 'year');
    out.push(group(`${view.year}-${String(m).padStart(2, '0')}`, MONTHS[m - 1], inMonth));
  }
  return out;
}

export function yearOnlyCount(books: StackBook[], year: number): number {
  return books.filter((b) => b.finish.precision === 'year' && b.finish.year === year).length;
}

export function layoutStack(books: StackBook[], x: number): Placement[] {
  let top = 0;
  return books.map((b) => {
    const rnd = mulberry32(hashSeed(b.id));
    const t = b.dims.thickness;
    const p = {
      x: x + (rnd() * 2 - 1) * 0.008,
      y: top + t / 2,
      z: (rnd() * 2 - 1) * 0.008,
      rotY: (rnd() * 2 - 1) * 0.07,
    };
    top += t;
    return p;
  });
}

export function groupX(index: number, count: number): number {
  return (index - (count - 1) / 2) * 0.35;
}

export function computeStats(books: StackBook[]): Stats {
  return {
    books: books.length,
    pages: books.reduce((s, b) => s + b.pages, 0),
    height: heightOf(books),
    estimated: books.filter((b) => b.pagesEstimated).length,
  };
}

export function sameDateHeight(books: StackBook[], year: number, today: Today): number {
  return heightOf(books.filter((b) => b.finish.year === year && countsBySameDate(b.finish, today)));
}
