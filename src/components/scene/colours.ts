import { colourKey, GENRE_PALETTE, STANDALONE, type ColourMode } from '@/lib/domain/colour';
import { hashSeed } from '@/lib/domain/random';
import type { StackBook } from '@/lib/domain/types';

export const COVER_PALETTE = [
  '#e76f51', '#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#6d597a', '#b56576', '#355070',
  '#588157', '#bc4749', '#3d405b', '#81b29a', '#f2cc8f', '#22223b', '#9a3b3b', '#457b9d',
];

export function paletteColour(b: StackBook, mode: ColourMode, series: Map<string, string>): string {
  if (mode === 'cover') return COVER_PALETTE[hashSeed(String(b.bookId)) % COVER_PALETTE.length];
  if (mode === 'series') return (b.series && series.get(b.series.name)) ?? STANDALONE;
  return GENRE_PALETTE[colourKey(b, 'genre')];
}
