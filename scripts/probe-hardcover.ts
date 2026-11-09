import { readFileSync } from 'node:fs';
import { BOOKS_QUERY, EDITIONS_QUERY, ME_QUERY, userBooksQuery } from '../src/lib/hardcover/queries';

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

async function run(name: string, query: string, variables: object = {}) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'user-agent': 'ReadToSpace/1.0' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  console.log(`--- ${name} (HTTP ${res.status})`);
  console.log(JSON.stringify(json, null, 2));
  await new Promise((r) => setTimeout(r, 1100));
  return json;
}

async function main() {
  const me = await run('me', ME_QUERY);
  const uid = me.data?.me?.[0]?.id;

  const ub = await run('user_books', userBooksQuery(5), { uid, o: 0 });
  const rows = ub.data?.user_books ?? [];
  const editionIds = [
    ...new Set(
      rows.flatMap((r: any) => [r.edition_id, ...r.user_book_reads.map((x: any) => x.edition_id)]).filter(Boolean),
    ),
  ];
  const bookIds = [...new Set(rows.map((r: any) => r.book_id))];

  await run('editions', EDITIONS_QUERY, { ids: editionIds });
  await run('books', BOOKS_QUERY, { ids: bookIds });
}

main();
