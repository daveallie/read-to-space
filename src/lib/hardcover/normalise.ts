import { parseFinish } from '@/lib/domain/dates';
import { bookDimensions } from '@/lib/domain/dimensions';
import { median, resolveFormat, resolvePages, type EditionLite } from '@/lib/domain/pages';
import type { Finish, Library, StackBook } from '@/lib/domain/types';
import type { RawBook, RawEdition, RawLibrary } from './raw';

const READ_STATUS = 3;
const PHYSICAL_FORMATS = new Set([1, 3]);

interface Copy {
  id: string;
  finish: Finish;
  edition: RawEdition | null;
  userBookEdition: RawEdition | null;
  book: RawBook | undefined;
  bookId: number;
}

const lite = (e: RawEdition | null): EditionLite | null =>
  e && { pages: e.pages, readingFormatId: e.reading_format_id, physicalFormat: e.edition_format };

function compareFinish(a: { finish: Finish; id: string }, b: { finish: Finish; id: string }): number {
  const undated = Number(b.finish.precision === 'none') - Number(a.finish.precision === 'none');
  if (undated) return undated;
  return (
    (a.finish.year ?? 0) - (b.finish.year ?? 0) ||
    (a.finish.month ?? 0) - (b.finish.month ?? 0) ||
    (a.finish.day ?? 0) - (b.finish.day ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

function author(book: RawBook | undefined): string {
  const c = book?.cached_contributors?.find((x) => !x.contribution || /^author$/i.test(x.contribution));
  return c?.author?.name ?? '';
}

function cover(edition: RawEdition | null, book: RawBook | undefined): string | null {
  const fromEdition =
    edition && PHYSICAL_FORMATS.has(edition.reading_format_id ?? 0) ? edition.image?.url : null;
  return fromEdition || book?.image?.url || null;
}

function series(book: RawBook | undefined): StackBook['series'] {
  const s = book?.book_series?.[0];
  return s?.series ? { name: s.series.name, position: s.position } : null;
}

export function normaliseLibrary(raw: RawLibrary, fetchedAt: string): Library {
  const copies: (Copy & { readIndex: number; readCount: number })[] = [];

  for (const ub of raw.userBooks) {
    const userBookEdition = (ub.edition_id != null && raw.editions[ub.edition_id]) || null;
    const book = raw.books[ub.book_id];
    const base = { userBookEdition, book, bookId: ub.book_id };
    const own: Copy[] = ub.user_book_reads
      .filter((r) => r.finished_at)
      .map((r) => {
        const editionId = r.edition_id ?? ub.edition_id;
        return {
          ...base,
          id: `${ub.id}:${r.id}`,
          finish: parseFinish(r.finished_at, r.finished_at_precision),
          edition: (editionId != null && raw.editions[editionId]) || null,
        };
      });
    if (own.length === 0 && ub.status_id === READ_STATUS) {
      own.push({ ...base, id: `${ub.id}:ub`, finish: parseFinish(ub.last_read_date, 1), edition: userBookEdition });
    }
    own.sort(compareFinish);
    own.forEach((c, i) => copies.push({ ...c, readIndex: i + 1, readCount: own.length }));
  }

  const resolved = copies.map((c) =>
    resolvePages({
      readEdition: lite(c.edition),
      userBookEdition: lite(c.userBookEdition),
      defaultPhysicalPages: c.book?.default_physical_edition?.pages ?? null,
      bookPages: c.book?.pages ?? null,
    }),
  );
  const pagesByBook = new Map<number, number>();
  copies.forEach((c, i) => {
    const p = resolved[i];
    if (p !== null) pagesByBook.set(c.bookId, p);
  });
  const fallbackPages = Math.round(median([...pagesByBook.values()]));

  const books: StackBook[] = copies.map((c, i) => {
    const pages = resolved[i] ?? fallbackPages;
    const format = resolveFormat(lite(c.edition));
    const sizing = format === 'hardcover' ? 'hardcover' : 'paperback';
    return {
      id: c.id,
      bookId: c.bookId,
      title: c.book?.title ?? 'Unknown book',
      author: author(c.book),
      slug: c.book?.slug ?? '',
      pages,
      pagesEstimated: resolved[i] === null,
      format,
      sizing,
      dims: bookDimensions(pages, sizing, c.id),
      coverUrl: cover(c.edition, c.book),
      finish: c.finish,
      series: series(c.book),
      genre: c.book?.cached_tags?.Genre?.[0]?.tag ?? null,
      readIndex: c.readIndex,
      readCount: c.readCount,
    };
  });
  books.sort(compareFinish);

  return { userId: raw.me.id, username: raw.me.username, fetchedAt, books };
}
