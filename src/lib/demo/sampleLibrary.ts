import { GENRE_PALETTE } from '@/lib/domain/colour';
import type { Today } from '@/lib/domain/dates';
import { bookDimensions } from '@/lib/domain/dimensions';
import { hashSeed, mulberry32 } from '@/lib/domain/random';
import type { Finish, Format, Library, StackBook } from '@/lib/domain/types';

const ADJECTIVES = ['Quiet', 'Hollow', 'Golden', 'Last', 'Paper', 'Salt', 'Glass', 'Winter', 'Distant', 'Borrowed', 'Silver', 'Crooked', 'Midnight', 'Gentle', 'Burning', 'Forgotten', 'Narrow', 'Velvet'];
const NOUNS = ['Orchard', 'Lighthouse', 'Archive', 'Meridian', 'Harbour', 'Compass', 'Cartographer', 'Garden', 'Signal', 'Almanac', 'Citadel', 'Orbit', 'Tide', 'Lantern', 'Ledger', 'Coast', 'Atlas', 'Station'];
const FIRST = ['Maren', 'Teodor', 'Isla', 'Corvin', 'Ada', 'Bastian', 'Noor', 'Linus', 'Odette', 'Raphael', 'Sunniva', 'Emeric', 'Thea', 'Joaquin', 'Wren', 'Hollis'];
const LAST = ['Vandermeer', 'Okafor', 'Lindqvist', 'Ashworth', 'Delacroix', 'Nakamura', 'Fairweather', 'Castellan', 'Brightwater', 'Marlowe', 'Kowalczyk', 'Thornbury', 'Ibarra', 'Sorensen'];
const SERIES = [
  { name: 'The Ember Reach', genre: 'Fantasy' },
  { name: 'Station Zero', genre: 'Science Fiction' },
  { name: 'Inspector Vale', genre: 'Mystery' },
  { name: 'The Saltmarsh Cycle', genre: 'Fantasy' },
  { name: 'Drift Protocol', genre: 'Science Fiction' },
  { name: 'The Hollin Files', genre: 'Thriller' },
];
const GENRES = Object.keys(GENRE_PALETTE);
const YEARS = 4;

const pick = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)];
const kebab = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const daysInYear = (y: number) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365);

interface Row {
  title: string;
  author: string;
  genre: string;
  bookId: number;
  format: Format;
  pages: number;
  estimated: boolean;
  finish: Finish;
  series: { name: string; position: number | null } | null;
}

function compare(a: Row, b: Row): number {
  return (
    a.finish.year! - b.finish.year! ||
    (a.finish.month ?? 0) - (b.finish.month ?? 0) ||
    (a.finish.day ?? 0) - (b.finish.day ?? 0)
  );
}

export function sampleLibrary(today: Today): Library {
  const r = mulberry32(hashSeed(`demo:${today.year}-${today.month}-${today.day}`));
  const firstYear = today.year - (YEARS - 1);
  const todayOrdinal = Math.round((Date.UTC(today.year, today.month - 1, today.day) - Date.UTC(today.year, 0, 1)) / 86_400_000) + 1;

  const weights = Array.from({ length: YEARS }, (_, i) =>
    i === YEARS - 1 ? Math.max(todayOrdinal / daysInYear(today.year), 0.1) : 1,
  );
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  const total = 148 + Math.floor(r() * 31);

  const dateIn = (year: number): Finish => {
    const maxDay = year === today.year ? todayOrdinal : daysInYear(year);
    const d = new Date(Date.UTC(year, 0, 1 + Math.floor(r() * maxDay)));
    const roll = r();
    const month = d.getUTCMonth() + 1;
    if (roll < 0.03) return { year, month: null, day: null, precision: 'year' };
    if (roll < 0.07) return { year, month, day: null, precision: 'month' };
    return { year, month, day: d.getUTCDate(), precision: 'day' };
  };

  const used = new Set<string>();
  const rows: Row[] = [];
  for (let i = 0; i < total; i++) {
    let w = r() * weightTotal;
    let yi = 0;
    while (yi < YEARS - 1 && w >= weights[yi]) w -= weights[yi++];

    let title: string;
    do {
      title = `The ${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}`;
      if (used.has(title)) title = `${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}s`;
    } while (used.has(title));
    used.add(title);

    const fmtRoll = r();
    const format: Format = fmtRoll < 0.78 ? 'paperback' : fmtRoll < 0.92 ? 'hardcover' : fmtRoll < 0.97 ? 'ebook' : 'audiobook';
    const estimated = r() < 0.05;
    rows.push({
      title,
      author: `${pick(r, FIRST)} ${pick(r, LAST)}`,
      genre: pick(r, GENRES),
      bookId: i + 1,
      format,
      pages: estimated ? 320 : 150 + Math.floor(Math.pow(r(), 1.5) * 650),
      estimated,
      finish: dateIn(firstYear + yi),
      series: null,
    });
  }

  // Re-reads: later copies of two early books.
  for (const src of rows.filter((x) => x.finish.year! <= firstYear + 1).slice(0, 2)) {
    rows.push({ ...src, finish: dateIn(today.year) });
  }

  rows.sort(compare);

  const next = new Map<string, number>();
  const seen = new Set<number>();
  for (const row of rows) {
    const first = !seen.has(row.bookId);
    seen.add(row.bookId);
    if (!first || r() >= 0.25) continue;
    const s = SERIES[row.bookId % SERIES.length];
    const position = (next.get(s.name) ?? 0) + 1;
    next.set(s.name, position);
    row.series = { name: s.name, position };
    row.genre = s.genre;
  }
  for (const row of rows) {
    const owner = rows.find((x) => x.bookId === row.bookId && x.series);
    if (owner && !row.series) {
      row.series = owner.series;
      row.genre = owner.genre;
    }
  }

  const copies = new Map<number, number>();
  for (const row of rows) copies.set(row.bookId, (copies.get(row.bookId) ?? 0) + 1);
  const index = new Map<number, number>();

  const books: StackBook[] = rows.map((row) => {
    const readIndex = (index.get(row.bookId) ?? 0) + 1;
    index.set(row.bookId, readIndex);
    const id = `${row.bookId}:${readIndex}`;
    const sizing = row.format === 'hardcover' ? 'hardcover' : 'paperback';
    return {
      id,
      bookId: row.bookId,
      title: row.title,
      author: row.author,
      slug: kebab(row.title),
      pages: row.pages,
      pagesEstimated: row.estimated,
      format: row.format,
      sizing,
      dims: bookDimensions(row.pages, sizing, id),
      coverUrl: null,
      finish: row.finish,
      series: row.series,
      genre: row.genre,
      readIndex,
      readCount: copies.get(row.bookId)!,
    };
  });

  const iso = `${today.year}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`;
  return { userId: 0, username: 'demo', fetchedAt: iso, books };
}

/** Each book `factor` times over, with distinct ids and bookIds (for exercising large libraries). */
export function scaleLibrary(library: Library, factor: number): Library {
  const books = library.books.flatMap((b) =>
    Array.from({ length: factor }, (_, k) => (k === 0 ? b : { ...b, id: `${b.id}#${k}`, bookId: b.bookId + k * 1_000_000 })),
  );
  return { ...library, books };
}

/** Adds one very thick (4000-page) book on top of the newest stack, for checking spine aspect. */
export function withThickBook(library: Library): Library {
  const id = 'thick:1';
  const book: StackBook = {
    id,
    bookId: 9_999_999,
    title: 'Worm',
    author: 'Wildbow',
    slug: 'worm',
    pages: 4000,
    pagesEstimated: false,
    format: 'paperback',
    sizing: 'paperback',
    dims: bookDimensions(4000, 'paperback', id),
    coverUrl: null,
    finish: library.books.at(-1)?.finish ?? { year: null, month: null, day: null, precision: 'none' },
    series: null,
    genre: null,
    readIndex: 1,
    readCount: 1,
  };
  return { ...library, books: [...library.books, book] };
}
