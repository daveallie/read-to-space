import { describe, expect, test } from 'vitest';
import { makeBook } from '../helpers/book';
import { COVER_PALETTE, paletteColour } from '@/components/scene/colours';
import { GENRE_PALETTE, STANDALONE, seriesColours } from '@/lib/domain/colour';

describe('paletteColour', () => {
  test('cover mode is a deterministic palette colour per book, shared by re-reads', () => {
    const a = makeBook({ bookId: 42, id: '1:a' });
    const b = makeBook({ bookId: 42, id: '1:b' });
    const series = seriesColours([a, b]);
    expect(COVER_PALETTE).toContain(paletteColour(a, 'cover', series));
    expect(paletteColour(a, 'cover', series)).toBe(paletteColour(b, 'cover', series));
  });

  test('series and genre modes use the domain palettes', () => {
    const s = makeBook({ series: { name: 'Dune', position: 1 }, genre: 'Fantasy' });
    const plain = makeBook({ genre: 'Unknown thing' });
    const series = seriesColours([s, plain]);
    expect(paletteColour(s, 'series', series)).toBe(series.get('Dune'));
    expect(paletteColour(plain, 'series', series)).toBe(STANDALONE);
    expect(paletteColour(s, 'genre', series)).toBe(GENRE_PALETTE.Fantasy);
    expect(paletteColour(plain, 'genre', series)).toBe(GENRE_PALETTE.Other);
  });
});
