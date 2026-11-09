import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { clearCachedLibrary, getCachedLibrary, setCachedLibrary } from '@/lib/client/libraryCache';
import { makeBook } from '../helpers/book';

test('cache round-trips', async () => {
  const L = { userId: 1, username: 'u', fetchedAt: '2026-01-01T00:00:00Z', books: [makeBook()] };
  expect(await getCachedLibrary()).toBeNull();
  await setCachedLibrary(L);
  expect(await getCachedLibrary()).toEqual(L);
  await clearCachedLibrary();
  expect(await getCachedLibrary()).toBeNull();
});
