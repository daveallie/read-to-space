import type { Format } from './types';

export interface EditionLite {
  pages: number | null;
  readingFormatId: number | null;
  physicalFormat: string | null;
}

const AUDIO = 2;
const EBOOK = 4;
const DEFAULT_MEDIAN = 320;

const positive = (n: number | null | undefined): number | null => (n != null && n > 0 ? n : null);

function editionPages(e: EditionLite | null): number | null {
  if (!e || e.readingFormatId === AUDIO || e.readingFormatId === EBOOK) return null;
  return positive(e.pages);
}

export function resolvePages(i: {
  readEdition: EditionLite | null;
  userBookEdition: EditionLite | null;
  defaultPhysicalPages: number | null;
  bookPages: number | null;
}): number | null {
  return (
    editionPages(i.readEdition) ??
    editionPages(i.userBookEdition) ??
    positive(i.defaultPhysicalPages) ??
    positive(i.bookPages)
  );
}

export function resolveFormat(e: EditionLite | null): Format {
  if (e?.readingFormatId === AUDIO) return 'audiobook';
  if (e?.readingFormatId === EBOOK) return 'ebook';
  const text = e?.physicalFormat ?? '';
  if (/hard(cover|back)|leather|library binding/i.test(text)) return 'hardcover';
  if (/kindle|e-?book|epub/i.test(text)) return 'ebook';
  if (/audible|audio/i.test(text)) return 'audiobook';
  return 'paperback';
}

export function median(xs: number[]): number {
  if (xs.length === 0) return DEFAULT_MEDIAN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
