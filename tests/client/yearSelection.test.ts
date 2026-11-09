import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadYears, resolveYears, saveYears, STORAGE_KEY, yearsWithBooks } from '@/lib/client/yearSelection';
import { makeBook } from '../helpers/book';

const finishIn = (year: number | null) => ({ year, month: 1, day: 1, precision: year === null ? ('none' as const) : ('day' as const) });

describe('resolveYears', () => {
  const all = [2014, 2016, 2018, 2019, 2021, 2022, 2025];

  it('defaults to the 5 most recent years with books', () => {
    expect(resolveYears(all, null)).toEqual([2018, 2019, 2021, 2022, 2025]);
    expect(resolveYears([2020, 2021], null)).toEqual([2020, 2021]);
  });

  it('keeps an explicit selection, ignoring stale years', () => {
    expect(resolveYears(all, [2016, 2025, 1999])).toEqual([2016, 2025]);
  });

  it('keeps an explicit empty selection', () => {
    expect(resolveYears(all, [])).toEqual([]);
  });

  it('falls back to the default when every saved year is stale', () => {
    expect(resolveYears(all, [1990, 1991])).toEqual([2018, 2019, 2021, 2022, 2025]);
  });
});

describe('yearsWithBooks', () => {
  it('lists distinct dated years ascending', () => {
    const books = [2022, 2019, 2022, null].map((y) => makeBook({ finish: finishIn(y) }));
    expect(yearsWithBooks(books)).toEqual([2019, 2022]);
  });
});

describe('persistence', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips per username', () => {
    saveYears('ann', [2020, 2021]);
    saveYears('bob', []);
    expect(loadYears('ann')).toEqual([2020, 2021]);
    expect(loadYears('bob')).toEqual([]);
    expect(loadYears('cy')).toBeNull();
    expect(Object.keys(store)).toEqual([STORAGE_KEY]);
  });

  it('null removes the saved selection', () => {
    saveYears('ann', [2020]);
    saveYears('ann', null);
    expect(loadYears('ann')).toBeNull();
  });

  it('ignores corrupt data and unavailable storage', () => {
    store[STORAGE_KEY] = '{nope';
    expect(loadYears('ann')).toBeNull();
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(loadYears('ann')).toBeNull();
    expect(() => saveYears('ann', [2020])).not.toThrow();
  });
});
