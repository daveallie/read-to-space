import 'fake-indexeddb/auto';
import { get, set } from 'idb-keyval';
import { beforeEach, expect, test } from 'vitest';
import { clearCachedLibrary, getCachedLibrary, setCachedLibrary } from '@/lib/client/libraryCache';
import type { Library } from '@/lib/domain/types';
import { makeBook } from '../helpers/book';

const lib = (userId: number): Library => ({
  userId,
  username: `u${userId}`,
  fetchedAt: '2026-01-01T00:00:00Z',
  books: [makeBook()],
});

beforeEach(clearCachedLibrary);

test('cache round-trips', async () => {
  const L = lib(1);
  expect(await getCachedLibrary()).toBeNull();
  await setCachedLibrary(L);
  expect(await getCachedLibrary()).toEqual(L);
  await clearCachedLibrary();
  expect(await getCachedLibrary()).toBeNull();
});

test('keys by user and drops the previous user on switch', async () => {
  const second = lib(2);
  await setCachedLibrary(lib(1));
  await setCachedLibrary(second);
  expect(await getCachedLibrary()).toEqual(second);
  expect(await get('rts:library:v2:1')).toBeUndefined();
  expect(await get('rts:library:v2:2')).toEqual(second);
});

test('clear removes the user entry and the pointer', async () => {
  await setCachedLibrary(lib(3));
  await clearCachedLibrary();
  expect(await get('rts:library:v2:3')).toBeUndefined();
  expect(await get('rts:library:last-user')).toBeUndefined();
});

test('ignores an entry whose userId does not match the pointer', async () => {
  await set('rts:library:last-user', 4);
  await set('rts:library:v2:4', lib(5));
  expect(await getCachedLibrary()).toBeNull();
});

test('ignores and removes the unkeyed v1 cache', async () => {
  await set('rts:library:v1', lib(6));
  expect(await getCachedLibrary()).toBeNull();
  await setCachedLibrary(lib(7));
  expect(await get('rts:library:v1')).toBeUndefined();
});
