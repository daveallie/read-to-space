import type { StackBook } from './types';

export type ColourMode = 'cover' | 'series' | 'genre';

export const STANDALONE = '#cfc6b4';

export const GENRE_PALETTE: Record<string, string> = {
  Fantasy: '#7b5ea7',
  'Science Fiction': '#3f7fbf',
  'Literary Fiction': '#c0614f',
  Classics: '#a8844a',
  Mystery: '#4a6670',
  'Non-fiction': '#5c9a6b',
  Memoir: '#d08a4e',
  Romance: '#d46a8f',
  Thriller: '#b6403f',
  'Historical Fiction': '#8a6a52',
  Other: STANDALONE,
};

const SERIES_PALETTE = [
  '#c0614f', '#3f7fbf', '#5c9a6b', '#d08a4e', '#7b5ea7', '#d46a8f',
  '#4a9a9a', '#a8844a', '#6f8f3f', '#b6403f', '#5a6fb5', '#9a6a9a',
];

export function seriesColours(books: StackBook[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of books) {
    if (b.series && !m.has(b.series.name)) m.set(b.series.name, SERIES_PALETTE[m.size % SERIES_PALETTE.length]);
  }
  return m;
}

export function colourKey(b: StackBook, mode: ColourMode): string {
  if (mode === 'series') return b.series?.name ?? 'Standalone';
  return b.genre && Object.hasOwn(GENRE_PALETTE, b.genre) ? b.genre : 'Other';
}

export function legend(books: StackBook[], mode: ColourMode): { key: string; colour: string; count: number; height: number }[] {
  if (mode === 'cover') return [];
  const series = seriesColours(books);
  const colourOf = (key: string) =>
    mode === 'series' ? (series.get(key) ?? STANDALONE) : GENRE_PALETTE[key];
  const last = mode === 'series' ? 'Standalone' : 'Other';

  const acc = new Map<string, { count: number; height: number }>();
  for (const b of books) {
    const key = colourKey(b, mode);
    const e = acc.get(key) ?? { count: 0, height: 0 };
    e.count += 1;
    e.height += b.dims.thickness;
    acc.set(key, e);
  }
  return [...acc]
    .map(([key, v]) => ({ key, colour: colourOf(key), ...v }))
    .sort((a, b) => Number(a.key === last) - Number(b.key === last) || b.height - a.height);
}
