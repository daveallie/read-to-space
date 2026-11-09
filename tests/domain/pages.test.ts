import { expect, test } from 'vitest';
import { median, resolveFormat, resolvePages } from '@/lib/domain/pages';

const ed = (pages: number | null, fmt: number | null = 1, pf: string | null = null) => ({ pages, readingFormatId: fmt, physicalFormat: pf });

test('uses the read edition first', () => expect(resolvePages({ readEdition: ed(300), userBookEdition: ed(500), defaultPhysicalPages: 400, bookPages: 410 })).toBe(300));
test('falls back to user_book edition', () => expect(resolvePages({ readEdition: null, userBookEdition: ed(500), defaultPhysicalPages: 400, bookPages: 410 })).toBe(500));
test('skips audio and ebook editions', () => {
  expect(resolvePages({ readEdition: ed(12, 2), userBookEdition: null, defaultPhysicalPages: 400, bookPages: 410 })).toBe(400);
  expect(resolvePages({ readEdition: ed(900, 4), userBookEdition: null, defaultPhysicalPages: null, bookPages: 410 })).toBe(410);
});
test('skips editions with no pages', () => expect(resolvePages({ readEdition: ed(null), userBookEdition: ed(0), defaultPhysicalPages: null, bookPages: 222 })).toBe(222));
test('returns null when nothing is known', () => expect(resolvePages({ readEdition: null, userBookEdition: null, defaultPhysicalPages: null, bookPages: null })).toBeNull());
test('median', () => { expect(median([])).toBe(320); expect(median([100, 300, 200])).toBe(200); expect(median([100, 200])).toBe(150); });
test('format', () => {
  expect(resolveFormat(ed(1, 2))).toBe('audiobook'); expect(resolveFormat(ed(1, 4))).toBe('ebook');
  expect(resolveFormat(ed(1, 1, 'Hardcover'))).toBe('hardcover'); expect(resolveFormat(ed(1, 1, 'hardback'))).toBe('hardcover');
  expect(resolveFormat(ed(1, 1, 'Mass Market Paperback'))).toBe('paperback'); expect(resolveFormat(null)).toBe('paperback');
});
test('format from physicalFormat text', () => {
  const f = (pf: string | null) => resolveFormat(ed(1, 1, pf));
  for (const t of ['Leather Bound', 'Library Binding', 'HARDBACK']) expect(f(t)).toBe('hardcover');
  for (const t of ['Kindle Edition', 'ebook', 'E-Book', 'EPUB']) expect(f(t)).toBe('ebook');
  for (const t of ['Audible Audio', 'Audio CD']) expect(f(t)).toBe('audiobook');
  for (const t of ['Paperback', 'Mass Market Paperback', 'Spiral', null]) expect(f(t)).toBe('paperback');
  expect(resolveFormat(ed(1, 2, 'Hardcover'))).toBe('audiobook');
  expect(resolveFormat(ed(1, 4, 'Hardcover'))).toBe('ebook');
});
