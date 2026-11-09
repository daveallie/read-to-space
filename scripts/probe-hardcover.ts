import { readFileSync } from 'node:fs';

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
const me = await run('me', 'query { me { id username } }');
const uid = me.data?.me?.[0]?.id ?? me.data?.me?.id;

const ub = await run(
  'user_books',
  `query($uid: Int!, $o: Int!) { user_books(where: {user_id: {_eq: $uid}, _or: [{status_id: {_eq: 3}}, {user_book_reads: {finished_at: {_is_null: false}}}]}, order_by: {id: asc}, limit: 5, offset: $o) {
    id book_id edition_id status_id last_read_date
    user_book_reads(where: {finished_at: {_is_null: false}}) { id finished_at finished_at_precision edition_id }
  } }`,
  { uid, o: 0 },
);
const rows = ub.data?.user_books ?? [];
const editionIds = [
  ...new Set(
    rows.flatMap((r: any) => [r.edition_id, ...r.user_book_reads.map((x: any) => x.edition_id)]).filter(Boolean),
  ),
];
const bookIds = [...new Set(rows.map((r: any) => r.book_id))];

await run(
  'editions',
  `query($ids: [Int!]) { editions(where: {id: {_in: $ids}}) { id pages reading_format_id physical_format image { url } } }`,
  { ids: editionIds },
);
await run(
  'books',
  `query($ids: [Int!]) { books(where: {id: {_in: $ids}}) {
    id title slug pages cached_contributors cached_tags image { url }
    default_physical_edition { pages physical_format }
    book_series { position series { name } }
  } }`,
  { ids: bookIds },
);
}

main();
