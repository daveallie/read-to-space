import { describe, expect, test } from 'vitest';
import { HardcoverError, type hardcoverQuery } from '@/lib/hardcover/client';
import { fetchLibrary } from '@/lib/hardcover/fetchLibrary';
import type { RawBook, RawEdition, RawUserBook } from '@/lib/hardcover/raw';
import me from '../fixtures/hardcover/me.json';
import userBooksPage from '../fixtures/hardcover/user_books_page.json';
import editions from '../fixtures/hardcover/editions.json';
import books from '../fixtures/hardcover/books.json';

type Query = typeof hardcoverQuery;
interface Call {
  op: string;
  variables: Record<string, unknown>;
}

function userBook(i: number): RawUserBook {
  return { id: i, book_id: i, edition_id: i, status_id: 3, last_read_date: null, user_book_reads: [] };
}

function harness(userBookRows: RawUserBook[]) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const query = (async (_t: string, q: string, variables: Record<string, unknown> = {}) => {
    const op = /query (\w+)/.exec(q)![1];
    calls.push({ op, variables });
    if (op === 'Me') return me.data;
    if (op === 'UserBooks') {
      const o = variables.o as number;
      return { user_books: userBookRows.slice(o, o + 500) };
    }
    if (op === 'Editions') return { editions: (variables.ids as number[]).map((id) => ({ id }) as RawEdition) };
    return { books: (variables.ids as number[]).map((id) => ({ id }) as RawBook) };
  }) as unknown as Query;
  const sleep = async (ms: number) => void sleeps.push(ms);
  return { calls, sleeps, query, sleep };
}

const ops = (calls: Call[], op: string) => calls.filter((c) => c.op === op);

describe('fetchLibrary', () => {
  test('assembles a library from fixtures', async () => {
    const query = (async (_t: string, q: string) => {
      const op = /query (\w+)/.exec(q)![1];
      return { Me: me, UserBooks: userBooksPage, Editions: editions, Books: books }[op]!.data;
    }) as unknown as Query;
    const lib = await fetchLibrary('t', { query, sleep: async () => {} });
    expect(lib.me).toEqual({ id: 1001, username: 'tester' });
    expect(lib.userBooks).toHaveLength(3);
    expect(Object.keys(lib.editions).map(Number).sort()).toEqual([7001, 7003]);
    expect(Object.keys(lib.books).map(Number).sort()).toEqual([9001, 9002, 9003]);
  });

  test('pages user_books until a short page', async () => {
    const h = harness(Array.from({ length: 620 }, (_, i) => userBook(i + 1)));
    const lib = await fetchLibrary('t', h);
    const pages = ops(h.calls, 'UserBooks');
    expect(pages.map((c) => c.variables.o)).toEqual([0, 500]);
    expect(lib.userBooks).toHaveLength(620);
  });

  test('chunks edition and book ids', async () => {
    const h = harness(Array.from({ length: 1200 }, (_, i) => userBook(i + 1)));
    await fetchLibrary('t', h);
    expect(ops(h.calls, 'Books').map((c) => (c.variables.ids as number[]).length)).toEqual([500, 500, 200]);
    expect(ops(h.calls, 'Editions').map((c) => (c.variables.ids as number[]).length)).toEqual([1000, 200]);
  });

  test('retries a rate-limited call then succeeds', async () => {
    const h = harness([]);
    let first = true;
    const query = (async (...args: Parameters<Query>) => {
      if (first) {
        first = false;
        throw new HardcoverError('rate_limited', undefined, 2);
      }
      return (h.query as Query)(...args);
    }) as Query;
    const lib = await fetchLibrary('t', { query, sleep: h.sleep });
    expect(lib.me.username).toBe('tester');
    expect(h.sleeps).toEqual([2000, 1100]);
  });

  test('gives up after 3 rate-limited retries', async () => {
    let n = 0;
    const query = (async () => {
      n++;
      throw new HardcoverError('rate_limited', undefined, 1);
    }) as unknown as Query;
    await expect(fetchLibrary('t', { query, sleep: async () => {} })).rejects.toMatchObject({ kind: 'rate_limited' });
    expect(n).toBe(4);
  });

  test('does not retry other errors', async () => {
    let n = 0;
    const query = (async () => {
      n++;
      throw new HardcoverError('unauthorized');
    }) as unknown as Query;
    await expect(fetchLibrary('t', { query, sleep: async () => {} })).rejects.toMatchObject({ kind: 'unauthorized' });
    expect(n).toBe(1);
  });

  test('does not retry a capacity 403', async () => {
    let n = 0;
    const query = (async () => {
      n++;
      throw new HardcoverError('upstream', 'request_exceeds_capacity');
    }) as unknown as Query;
    await expect(fetchLibrary('t', { query, sleep: async () => {} })).rejects.toMatchObject({ kind: 'upstream' });
    expect(n).toBe(1);
  });

  test('retry wait is at least the pacing gap', async () => {
    let first = true;
    const h = harness([]);
    const query = (async (...args: Parameters<Query>) => {
      if (first) {
        first = false;
        throw new HardcoverError('rate_limited', undefined, 0.5);
      }
      return (h.query as Query)(...args);
    }) as Query;
    await fetchLibrary('t', { query, sleep: h.sleep });
    expect(h.sleeps[0]).toBe(1100);
  });

  test('paces requests at least 1100 ms apart', async () => {
    const h = harness(Array.from({ length: 3 }, (_, i) => userBook(i + 1)));
    await fetchLibrary('t', h);
    expect(h.calls).toHaveLength(4);
    expect(h.sleeps).toHaveLength(h.calls.length - 1);
    expect(h.sleeps.every((ms) => ms >= 1100)).toBe(true);
  });

  test('caps each request timeout by the overall deadline and stops past it', async () => {
    let clock = 0;
    const timeouts: (number | undefined)[] = [];
    const h = harness(Array.from({ length: 3 }, (_, i) => userBook(i + 1)));
    const query = (async (...args: Parameters<Query>) => {
      timeouts.push(args[4]);
      clock += 20_000;
      return (h.query as Query)(...args);
    }) as Query;
    await expect(
      fetchLibrary('t', { query, sleep: async () => {}, now: () => clock, deadlineMs: 50_000 }),
    ).rejects.toMatchObject({ kind: 'upstream' });
    expect(timeouts).toEqual([25_000, 25_000, 10_000]);
  });

  test('a rate limit whose wait would overrun the budget surfaces as rate_limited', async () => {
    let clock = 0;
    const query = (async () => {
      clock += 1000;
      throw new HardcoverError('rate_limited', undefined, 30);
    }) as unknown as Query;
    await expect(
      fetchLibrary('t', { query, sleep: async (ms) => void (clock += ms), now: () => clock, deadlineMs: 45_000 }),
    ).rejects.toMatchObject({ kind: 'rate_limited', retryAfter: 30 });
  });
});
