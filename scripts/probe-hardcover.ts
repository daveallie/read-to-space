import { readFileSync } from 'node:fs';
import { BOOKS_QUERY, EDITIONS_QUERY, ME_QUERY, userBooksQuery } from '../src/lib/hardcover/queries';
import type { RawUserBook } from '../src/lib/hardcover/raw';

const ENDPOINT = 'https://api.hardcover.app/v1/graphql';

function loadToken(): string {
  if (process.env.HARDCOVER_DEV_TOKEN) return process.env.HARDCOVER_DEV_TOKEN;
  const file = process.env.ENV_FILE;
  if (file) {
    const m = readFileSync(file, 'utf8').match(/^HARDCOVER_DEV_TOKEN=(.*)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('HARDCOVER_DEV_TOKEN not set');
}

const token = loadToken().replace(/^Bearer\s+/i, '');

interface GraphQLResult<T> {
  data?: T;
  errors?: unknown;
}

async function run<T>(name: string, query: string, variables: object = {}): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'user-agent': 'ReadToSpace/1.0' },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json().catch(() => null)) as GraphQLResult<T> | null;
  console.log(`--- ${name} (HTTP ${res.status})`);
  console.log(JSON.stringify(json, null, 2));
  if (!res.ok || !json?.data) throw new Error(`${name} failed with HTTP ${res.status}`);
  await new Promise((r) => setTimeout(r, 1100));
  return json.data;
}

async function main() {
  const me = await run<{ me: { id: number }[] }>('me', ME_QUERY);
  const uid = me.me[0]?.id;
  if (uid === undefined) throw new Error('no current user');

  const { user_books: rows } = await run<{ user_books: RawUserBook[] }>('user_books', userBooksQuery(5), { uid, o: 0 });
  const editionIds = [
    ...new Set(rows.flatMap((r) => [r.edition_id, ...r.user_book_reads.map((x) => x.edition_id)]).filter((id) => id != null)),
  ];
  const bookIds = [...new Set(rows.map((r) => r.book_id))];

  await run('editions', EDITIONS_QUERY, { ids: editionIds });
  await run('books', BOOKS_QUERY, { ids: bookIds });
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
