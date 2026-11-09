import { describe, expect, test } from 'vitest';
import { makeBook } from '../helpers/book';
import { GENRE_PALETTE, STANDALONE, colourKey, legend, seriesColours } from '@/lib/domain/colour';

const thick = (t: number) => ({ thickness: t, length: 0.2, width: 0.132 });

describe('colour', () => {
  test('legend groups standalone last', () => {
    const bs = [makeBook({ series: null }), makeBook({ series: { name: 'Dune', position: 1 } }), makeBook({ series: { name: 'Dune', position: 2 } })];
    expect(legend(bs, 'series').map((l) => [l.key, l.count])).toEqual([['Dune', 2], ['Standalone', 1]]);
  });
  test('unknown genre is Other', () => {
    expect(colourKey(makeBook({ genre: 'Zzz' }), 'genre')).toBe('Other');
    expect(colourKey(makeBook({ genre: null }), 'genre')).toBe('Other');
    expect(colourKey(makeBook({ genre: 'constructor' }), 'genre')).toBe('Other');
    expect(colourKey(makeBook({ genre: 'Fantasy' }), 'genre')).toBe('Fantasy');
  });
  test('series colours assigned by first appearance, standalone is fixed', () => {
    const bs = [makeBook({ series: { name: 'B', position: 1 } }), makeBook({ series: { name: 'A', position: 1 } })];
    const m = seriesColours(bs);
    expect([...m.keys()]).toEqual(['B', 'A']);
    expect(m.get('B')).not.toBe(m.get('A'));
    expect(legend([makeBook()], 'series')[0].colour).toBe(STANDALONE);
  });
  test('genre legend sorted by height with Other last', () => {
    const bs = [
      makeBook({ genre: null, dims: thick(0.1) }),
      makeBook({ genre: 'Fantasy' }),
      makeBook({ genre: 'Memoir', dims: thick(0.05) }),
    ];
    expect(legend(bs, 'genre').map((l) => l.key)).toEqual(['Memoir', 'Fantasy', 'Other']);
    expect(Object.keys(GENRE_PALETTE)).toHaveLength(11);
  });
});
