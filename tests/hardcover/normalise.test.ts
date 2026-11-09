import { describe, expect, test } from 'vitest';
import { normaliseLibrary } from '@/lib/hardcover/normalise';
import type { RawBook, RawEdition, RawLibrary, RawRead, RawUserBook } from '@/lib/hardcover/raw';
import me from '../fixtures/hardcover/me.json';
import userBooksPage from '../fixtures/hardcover/user_books_page.json';
import editions from '../fixtures/hardcover/editions.json';
import books from '../fixtures/hardcover/books.json';

const FETCHED = '2026-11-09T00:00:00.000Z';

function edition(id: number, over: Partial<RawEdition> = {}): RawEdition {
  return { id, pages: 300, reading_format_id: 1, edition_format: 'Paperback', image: null, ...over };
}

function book(id: number, over: Partial<RawBook> = {}): RawBook {
  return {
    id,
    title: `Book ${id}`,
    slug: `book-${id}`,
    pages: null,
    cached_contributors: [],
    cached_tags: {},
    image: null,
    default_physical_edition: null,
    book_series: [],
    ...over,
  };
}

function read(id: number, finished_at: string | null, over: Partial<RawRead> = {}): RawRead {
  return { id, finished_at, finished_at_precision: null, edition_id: null, ...over };
}

function userBook(id: number, over: Partial<RawUserBook> = {}): RawUserBook {
  return { id, book_id: id, edition_id: id, status_id: 3, last_read_date: null, user_book_reads: [], ...over };
}

function lib(userBooks: RawUserBook[], eds: RawEdition[] = [], bks: RawBook[] = []): RawLibrary {
  const editionsById = Object.fromEntries(
    [...userBooks.map((u) => edition(u.edition_id ?? 0)), ...eds].map((e) => [e.id, e]),
  );
  const booksById = Object.fromEntries([...userBooks.map((u) => book(u.book_id)), ...bks].map((b) => [b.id, b]));
  return { me: { id: 1, username: 'tester' }, userBooks, editions: editionsById, books: booksById };
}

describe('normaliseLibrary', () => {
  test('one copy per finished read, re-reads counted', () => {
    const out = normaliseLibrary(
      lib([userBook(1, { user_book_reads: [read(12, '2022-05-01'), read(11, '2020-03-04')] })]),
      FETCHED,
    );
    expect(out.books.map((b) => [b.id, b.readIndex, b.readCount])).toEqual([
      ['1:11', 1, 2],
      ['1:12', 2, 2],
    ]);
    expect(out).toMatchObject({ userId: 1, username: 'tester', fetchedAt: FETCHED });
  });

  test('currently-reading book keeps earlier finished reads', () => {
    const out = normaliseLibrary(
      lib([userBook(1, { status_id: 2, last_read_date: '2024-01-01', user_book_reads: [read(11, '2021-06-07')] })]),
      FETCHED,
    );
    expect(out.books.map((b) => b.id)).toEqual(['1:11']);
  });

  test('read with no dated reads uses last_read_date, else undated', () => {
    const out = normaliseLibrary(
      lib([userBook(1, { last_read_date: '2023-02-03' }), userBook(2, { last_read_date: null })]),
      FETCHED,
    );
    expect(out.books.map((b) => [b.id, b.finish])).toEqual([
      ['2:ub', { year: null, month: null, day: null, precision: 'none' }],
      ['1:ub', { year: 2023, month: 2, day: 3, precision: 'day' }],
    ]);
    expect(out.books.map((b) => [b.readIndex, b.readCount])).toEqual([
      [1, 1],
      [1, 1],
    ]);
  });

  test('want-to-read without reads is excluded', () => {
    expect(normaliseLibrary(lib([userBook(1, { status_id: 1 })]), FETCHED).books).toEqual([]);
  });

  test('audiobook read is sized from default physical edition', () => {
    const out = normaliseLibrary(
      lib(
        [userBook(1, { edition_id: 50, user_book_reads: [read(11, '2022-01-01')] })],
        [edition(50, { reading_format_id: 2, pages: 10, edition_format: 'Audible Audio' })],
        [book(1, { pages: 999, default_physical_edition: { pages: 350, edition_format: 'Hardcover' } })],
      ),
      FETCHED,
    );
    const [b] = out.books;
    expect(b).toMatchObject({ pages: 350, pagesEstimated: false, format: 'audiobook', sizing: 'paperback' });
    expect(b.dims.thickness).toBeCloseTo(350 * 0.00005 + 0.0012);
  });

  test('read edition overrides the user book edition', () => {
    const out = normaliseLibrary(
      lib(
        [userBook(1, { edition_id: 50, user_book_reads: [read(11, '2022-01-01', { edition_id: 51 })] })],
        [edition(50, { pages: 200 }), edition(51, { pages: 500, edition_format: 'Hardcover' })],
      ),
      FETCHED,
    );
    expect(out.books[0]).toMatchObject({ pages: 500, format: 'hardcover', sizing: 'hardcover' });
    expect(out.books[0].dims).toEqual({ thickness: 500 * 0.00005 + 0.004, length: 0.235, width: 0.155 });
  });

  test('unknown pages use the median and are flagged', () => {
    const out = normaliseLibrary(
      lib(
        [
          userBook(1, { last_read_date: '2020-01-01' }),
          userBook(2, { last_read_date: '2020-01-02' }),
          userBook(3, { last_read_date: '2020-01-03' }),
        ],
        [edition(1, { pages: 100 }), edition(2, { pages: 300 }), edition(3, { pages: null })],
      ),
      FETCHED,
    );
    expect(out.books.map((b) => [b.pages, b.pagesEstimated])).toEqual([
      [100, false],
      [300, false],
      [200, true],
    ]);
  });

  test('page median counts each book once and rounds', () => {
    const run = (pages: (number | null)[], reReads = 0) =>
      normaliseLibrary(
        lib(
          pages.map((_, i) =>
            userBook(i + 1, {
              last_read_date: `2020-01-0${i + 1}`,
              user_book_reads: i === 0 && reReads ? [read(101, '2019-01-01'), read(102, '2019-02-01')] : [],
            }),
          ),
          pages.map((p, i) => edition(i + 1, { pages: p })),
        ),
        FETCHED,
      ).books;
    const books = run([100, 300, null, null], 1);
    expect(books.filter((b) => b.bookId === 1)).toHaveLength(2);
    expect(books.filter((b) => b.pagesEstimated).map((b) => b.pages)).toEqual([200, 200]);
    const even = run([100, 201, null]).find((b) => b.pagesEstimated);
    expect(even?.pages).toBe(151);
  });

  test('copy whose book is missing is kept with placeholder fields', () => {
    const raw = lib([userBook(1, { last_read_date: '2020-01-01' })]);
    delete raw.books[1];
    const out = normaliseLibrary(raw, FETCHED);
    expect(out.books).toHaveLength(1);
    expect(out.books[0]).toMatchObject({ title: 'Unknown book', author: '', slug: '' });
  });

  test('covers prefer physical read edition then book', () => {
    const img = (url: string) => ({ url });
    const out = normaliseLibrary(
      lib(
        [
          userBook(1, { last_read_date: '2020-01-01' }),
          userBook(2, { last_read_date: '2020-01-02' }),
          userBook(3, { last_read_date: '2020-01-03' }),
          userBook(4, { last_read_date: '2020-01-04' }),
        ],
        [
          edition(1, { reading_format_id: 1, image: img('https://assets.hardcover.app/edition/1/a.jpg') }),
          edition(2, { reading_format_id: 3, image: img('https://assets.hardcover.app/edition/2/a.jpg') }),
          edition(3, { reading_format_id: 4, image: img('https://assets.hardcover.app/edition/3/a.jpg') }),
          edition(4, { reading_format_id: 2, image: null }),
        ],
        [
          book(1, { image: img('https://assets.hardcover.app/book/1/b.jpg') }),
          book(3, { image: img('https://assets.hardcover.app/book/3/b.jpg') }),
          book(4, { image: null }),
        ],
      ),
      FETCHED,
    );
    expect(out.books.map((b) => b.coverUrl)).toEqual([
      'https://assets.hardcover.app/edition/1/a.jpg',
      'https://assets.hardcover.app/edition/2/a.jpg',
      'https://assets.hardcover.app/book/3/b.jpg',
      null,
    ]);
  });

  test('author, genre and series come from the book', () => {
    const contributor = (name: string, contribution: string | null) => ({ author: { name }, contribution });
    const out = normaliseLibrary(
      lib(
        [userBook(1, { last_read_date: '2020-01-01' }), userBook(2, { last_read_date: '2020-01-02' })],
        [],
        [
          book(1, {
            cached_contributors: [contributor('X. Narrator', 'Narrator'), contributor('Y. Writer', 'Author')],
            cached_tags: { Mood: [{ tag: 'Dark' }], Genre: [{ tag: 'Horror' }, { tag: 'Fiction' }] },
            book_series: [
              { position: 3, series: { name: 'First Series' } },
              { position: 1, series: { name: 'Second Series' } },
            ],
          }),
          book(2, { cached_contributors: [contributor('Z. Plain', null)], cached_tags: null }),
        ],
      ),
      FETCHED,
    );
    expect(out.books.map((b) => [b.author, b.genre, b.series])).toEqual([
      ['Y. Writer', 'Horror', { name: 'First Series', position: 3 }],
      ['Z. Plain', null, null],
    ]);
  });

  test('sorted oldest first with undated at the bottom', () => {
    const out = normaliseLibrary(
      lib([
        userBook(1, { user_book_reads: [read(11, '2021-05-20', { finished_at_precision: 1 })] }),
        userBook(2, { user_book_reads: [read(21, '2021-05-03', { finished_at_precision: 2 })] }),
        userBook(3, { user_book_reads: [read(31, '2021-09-09', { finished_at_precision: 3 })] }),
        userBook(4),
        userBook(5, { user_book_reads: [read(51, '2019-12-31')] }),
        userBook(6, { user_book_reads: [read(61, '2021-05-20')] }),
      ]),
      FETCHED,
    );
    expect(out.books.map((b) => b.id)).toEqual(['4:ub', '5:51', '3:31', '2:21', '1:11', '6:61']);
  });

  test('fixture library normalises without throwing and every book has dims', () => {
    const raw: RawLibrary = {
      me: me.data.me[0],
      userBooks: userBooksPage.data.user_books as RawUserBook[],
      editions: Object.fromEntries(editions.data.editions.map((e) => [e.id, e as RawEdition])),
      books: Object.fromEntries(books.data.books.map((b) => [b.id, b as RawBook])),
    };
    const out = normaliseLibrary(raw, FETCHED);
    expect(out.books.map((b) => b.id)).toEqual(['5002:ub', '5001:6002', '5003:6003', '5001:6001']);
    for (const b of out.books) {
      expect(b.dims.thickness).toBeGreaterThan(0);
      expect(b.dims.length).toBeGreaterThan(0);
      expect(b.dims.width).toBeGreaterThan(0);
    }
    expect(out.books.find((b) => b.id === '5001:6001')).toMatchObject({
      title: 'The Lantern Orchard',
      author: 'A. Example',
      slug: 'the-lantern-orchard',
      pages: 412,
      format: 'hardcover',
      sizing: 'hardcover',
      genre: 'Fantasy',
      series: { name: 'Orchard Cycle', position: 2 },
      readIndex: 2,
      readCount: 2,
      coverUrl: 'https://assets.hardcover.app/edition/7001/example-cover.jpg',
    });
    expect(out.books.find((b) => b.id === '5003:6003')).toMatchObject({
      pages: 176,
      format: 'audiobook',
      sizing: 'paperback',
      coverUrl: 'https://assets.hardcover.app/external_data/9003/example-cover.jpeg',
    });
    expect(out.books.find((b) => b.id === '5002:ub')).toMatchObject({ pagesEstimated: true, author: '', coverUrl: null });
  });
});
