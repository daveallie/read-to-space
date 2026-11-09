import { del, get, set } from 'idb-keyval';
import type { Library } from '@/lib/domain/types';

const KEY = 'rts:library:v1';

export async function getCachedLibrary(): Promise<Library | null> {
  return (await get<Library>(KEY)) ?? null;
}

export async function setCachedLibrary(l: Library): Promise<void> {
  await set(KEY, l);
}

export async function clearCachedLibrary(): Promise<void> {
  await del(KEY);
}
