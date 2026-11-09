import { describe, expect, test, vi } from 'vitest';
import { ApiError, loadLibrary, type LibraryState, type LoadDeps, type LoadOptions } from '@/lib/client/useLibrary';
import type { Library } from '@/lib/domain/types';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const lib = (fetchedAt: string, username = 'u', userId = 1): Library => ({ userId, username, fetchedAt, books: [] });
const fresh = lib(new Date(NOW - 10 * 60_000).toISOString(), 'cached');
const stale = lib(new Date(NOW - 2 * 3_600_000).toISOString(), 'cached');
const incoming = lib(new Date(NOW).toISOString(), 'new');

function setup(cached: Library | null, fetchJson: LoadDeps['fetchJson']) {
  const store = { value: cached };
  const deps: LoadDeps = {
    fetchJson,
    now: () => NOW,
    cache: {
      get: async () => store.value,
      set: async (l) => void (store.value = l),
    },
  };
  const states: LibraryState[] = [];
  return {
    deps,
    store,
    states,
    run: (opts?: LoadOptions) => loadLibrary((s) => states.push(s), deps, opts),
  };
}

describe('loadLibrary', () => {
  test('shows cache immediately and skips fetch when fresh', async () => {
    const fetchJson = vi.fn();
    const t = setup(fresh, fetchJson);
    await t.run();
    expect(t.states).toEqual([{ library: fresh, status: 'ready', error: null }]);
    expect(fetchJson).not.toHaveBeenCalled();
  });

  test('stale cache refreshes in background', async () => {
    const t = setup(stale, async () => incoming);
    await t.run();
    expect(t.states).toEqual([
      { library: stale, status: 'ready', error: null },
      { library: stale, status: 'refreshing', error: null },
      { library: incoming, status: 'ready', error: null },
    ]);
    expect(t.store.value).toEqual(incoming);
  });

  test('empty cache goes loading then ready', async () => {
    const t = setup(null, async () => incoming);
    await t.run();
    expect(t.states.map((s) => s.status)).toEqual(['loading', 'ready']);
    expect(t.store.value).toEqual(incoming);
  });

  test('error keeps cached library', async () => {
    const t = setup(stale, async () => {
      throw new ApiError('rate_limited');
    });
    await t.run();
    expect(t.states.at(-1)).toEqual({ library: stale, status: 'error', error: 'rate_limited' });
    expect(t.store.value).toEqual(stale);
  });

  test('network failure maps to offline', async () => {
    const t = setup(null, async () => {
      throw new TypeError('Failed to fetch');
    });
    await t.run();
    expect(t.states.at(-1)).toEqual({ library: null, status: 'error', error: 'offline' });
  });

  test('401 reports unauthorized but keeps the cached stack', async () => {
    const t = setup(stale, async () => {
      throw new ApiError('unauthorized');
    });
    await t.run();
    expect(t.states.at(-1)).toEqual({ library: stale, status: 'error', error: 'unauthorized' });
    expect(t.store.value).toEqual(stale);
  });

  test('an invalid fetchedAt counts as stale', async () => {
    const broken = lib('not a date', 'cached');
    const fetchJson = vi.fn(async () => incoming);
    const t = setup(broken, fetchJson);
    await t.run();
    expect(fetchJson).toHaveBeenCalledOnce();
    expect(t.states.at(-1)).toEqual({ library: incoming, status: 'ready', error: null });
  });

  test('after a fresh login the cache is never shown before the fetch confirms the user', async () => {
    const other = lib(new Date(NOW).toISOString(), 'other', 2);
    const t = setup(fresh, async () => other);
    await t.run({ verifyUser: true });
    expect(t.states).toEqual([
      { library: null, status: 'loading', error: null },
      { library: other, status: 'ready', error: null },
    ]);
  });

  test('after a fresh login a failed fetch does not fall back to the cache', async () => {
    const t = setup(fresh, async () => {
      throw new ApiError('upstream');
    });
    await t.run({ verifyUser: true });
    expect(t.states.every((s) => s.library === null)).toBe(true);
    expect(t.states.at(-1)).toEqual({ library: null, status: 'error', error: 'upstream' });
  });

  test('force refresh fetches even when fresh', async () => {
    const fetchJson = vi.fn(async () => incoming);
    const t = setup(fresh, fetchJson);
    await t.run({ force: true });
    expect(fetchJson).toHaveBeenCalledOnce();
    expect(t.states.at(-1)).toEqual({ library: incoming, status: 'ready', error: null });
  });
});
