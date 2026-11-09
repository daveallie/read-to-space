import { hardcoverQuery, HardcoverError } from './client';
import {
  BOOKS_CHUNK,
  BOOKS_QUERY,
  EDITIONS_CHUNK,
  EDITIONS_QUERY,
  ME_QUERY,
  USER_BOOKS_PAGE_SIZE,
  userBooksQuery,
} from './queries';
import type { RawBook, RawEdition, RawLibrary, RawUserBook } from './raw';

const MIN_GAP_MS = 1100;
const MAX_RETRIES = 3;

interface Deps {
  query?: typeof hardcoverQuery;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function fetchLibrary(token: string, deps: Deps = {}): Promise<RawLibrary> {
  const query = deps.query ?? hardcoverQuery;
  const sleep = deps.sleep ?? defaultSleep;
  let requests = 0;

  async function request<T>(q: string, variables: object = {}): Promise<T> {
    let wait = requests > 0 ? MIN_GAP_MS : 0;
    for (let attempt = 0; ; attempt++) {
      if (wait > 0) await sleep(wait);
      requests++;
      try {
        return await query<T>(token, q, variables);
      } catch (e) {
        if (!(e instanceof HardcoverError) || e.kind !== 'rate_limited' || attempt >= MAX_RETRIES) throw e;
        wait = Math.max((e.retryAfter ?? 5) * 1000, MIN_GAP_MS);
      }
    }
  }

  const { me: meRows } = await request<{ me: { id: number; username: string }[] }>(ME_QUERY);
  const me = meRows[0];
  if (!me) throw new HardcoverError('unauthorized', 'no current user');

  const userBooks: RawUserBook[] = [];
  for (let offset = 0; ; offset += USER_BOOKS_PAGE_SIZE) {
    const { user_books } = await request<{ user_books: RawUserBook[] }>(userBooksQuery(), { uid: me.id, o: offset });
    userBooks.push(...user_books);
    if (user_books.length < USER_BOOKS_PAGE_SIZE) break;
  }

  const editionIds = new Set<number>();
  const bookIds = new Set<number>();
  for (const ub of userBooks) {
    bookIds.add(ub.book_id);
    if (ub.edition_id != null) editionIds.add(ub.edition_id);
    for (const r of ub.user_book_reads) if (r.edition_id != null) editionIds.add(r.edition_id);
  }

  const editions: Record<number, RawEdition> = {};
  for (const ids of chunk([...editionIds], EDITIONS_CHUNK)) {
    const res = await request<{ editions: RawEdition[] }>(EDITIONS_QUERY, { ids });
    for (const e of res.editions) editions[e.id] = e;
  }

  const books: Record<number, RawBook> = {};
  for (const ids of chunk([...bookIds], BOOKS_CHUNK)) {
    const res = await request<{ books: RawBook[] }>(BOOKS_QUERY, { ids });
    for (const b of res.books) books[b.id] = b;
  }

  return { me, userBooks, editions, books };
}
