import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/components/scene/textures', () => ({ COVER_W: 384, COVER_H: 256, averageColour: () => '#123456' }));

const { CoverStore } = await import('@/components/scene/coverStore');

const url = (n: number) => `https://assets.hardcover.app/${n}.jpg`;
let fetches: string[];
let releases: (() => void)[];
let closed: string[];

beforeEach(() => {
  fetches = [];
  releases = [];
  closed = [];
  vi.stubGlobal('fetch', (src: string) => {
    fetches.push(decodeURIComponent(src.split('u=')[1]));
    return new Promise((resolve) => releases.push(() => resolve({ ok: !src.includes('bad'), blob: async () => src })));
  });
  vi.stubGlobal('createImageBitmap', async (src: string) => ({ src, close: () => closed.push(decodeURIComponent(src.split('u=')[1])) }));
});

afterEach(() => vi.unstubAllGlobals());

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const releaseAll = async () => {
  while (releases.length) {
    releases.shift()!();
    await flush();
  }
};

test('each URL is fetched and decoded once, however many books ask', async () => {
  const store = new CoverStore(10);
  const a = store.load(url(1));
  const b = store.load(url(1), true);
  await releaseAll();
  expect(fetches).toEqual([url(1)]);
  expect((await a)?.colour).toBe('#123456');
  expect((await b)?.bitmap).toBe((await a)?.bitmap);
  await store.load(url(1));
  expect(fetches).toHaveLength(1);
  expect(store.status()).toMatchObject({ requested: 1, loaded: 1, failed: 0, inFlight: 0 });
});

test('loads run six at a time and urgent ones jump the queue', async () => {
  const store = new CoverStore(20);
  for (let i = 0; i < 8; i++) void store.load(url(i));
  void store.load(url(9), true);
  expect(fetches).toEqual([0, 1, 2, 3, 4, 5].map(url));
  releases.shift()!();
  await flush();
  expect(fetches.at(-1)).toBe(url(9));
});

test('least recently used bitmaps are closed beyond capacity; colours are kept', async () => {
  const store = new CoverStore(2);
  for (const n of [1, 2]) void store.load(url(n));
  await releaseAll();
  store.get(url(1));
  void store.load(url(3));
  await releaseAll();
  expect(closed).toEqual([url(2)]);
  expect(store.get(url(2))).toBeNull();
  expect(store.colour(url(2))).toBe('#123456');
  expect(store.get(url(1))).not.toBeNull();
});

test('failures resolve null and are not retried', async () => {
  const store = new CoverStore(2);
  const bad = 'https://assets.hardcover.app/bad.jpg';
  const p = store.load(bad);
  await releaseAll();
  expect(await p).toBeNull();
  expect(await store.load(bad)).toBeNull();
  expect(fetches).toHaveLength(1);
  expect(store.status().failed).toBe(1);
});

test('evicted: a cover that decoded before but lost its bitmap, until a reload fails', async () => {
  const store = new CoverStore(1);
  expect(store.evicted(url(1))).toBe(false);
  void store.load(url(1));
  await releaseAll();
  expect(store.evicted(url(1))).toBe(false);
  void store.load(url(2));
  await releaseAll();
  expect(store.evicted(url(1))).toBe(true);
  expect(store.evicted(url(2))).toBe(false);
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  expect(await store.load(url(1))).toBeNull();
  expect(store.evicted(url(1))).toBe(false);
});

test('trim closes bitmaps unused for 60 s', async () => {
  let now = 0;
  const store = new CoverStore(10, () => now);
  for (const n of [1, 2]) void store.load(url(n));
  await releaseAll();
  now = 30_000;
  store.get(url(2));
  now = 60_001;
  store.trim();
  expect(closed).toEqual([url(1)]);
  expect(store.get(url(1))).toBeNull();
  expect(store.get(url(2))).not.toBeNull();
});

test('clear closes bitmaps and resolves pending loads with null', async () => {
  const store = new CoverStore(5);
  void store.load(url(1));
  await releaseAll();
  const pending = store.load(url(2));
  store.clear();
  expect(await pending).toBeNull();
  expect(closed).toEqual([url(1)]);
});
