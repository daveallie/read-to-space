import { del, delMany, get, setMany } from 'idb-keyval';
import type { Library } from '@/lib/domain/types';

const PREFIX = 'rts:library:v2:';
const LAST_USER = 'rts:library:last-user';
const LEGACY = 'rts:library:v1';

export async function getCachedLibrary(): Promise<Library | null> {
  const userId = await get<number>(LAST_USER);
  if (userId === undefined) return null;
  const lib = await get<Library>(PREFIX + userId);
  return lib?.userId === userId ? lib : null;
}

export async function setCachedLibrary(l: Library): Promise<void> {
  const prev = await get<number>(LAST_USER);
  if (prev !== undefined && prev !== l.userId) await del(PREFIX + prev);
  await setMany([
    [PREFIX + l.userId, l],
    [LAST_USER, l.userId],
  ]);
  await del(LEGACY);
}

export async function clearCachedLibrary(): Promise<void> {
  const prev = await get<number>(LAST_USER);
  await delMany([LAST_USER, LEGACY, ...(prev === undefined ? [] : [PREFIX + prev])]);
}
