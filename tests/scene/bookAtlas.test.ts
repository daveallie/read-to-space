import { expect, test } from 'vitest';
import { cellMipLevels, sameAtlasContent } from '@/components/scene/bookAtlas';

test('cells fill every mip level at which they stay whole and aligned', () => {
  expect(cellMipLevels(256, 32)).toBe(6); // down to 8×1
  expect(cellMipLevels(96, 64)).toBe(6); // down to 3×2
  expect(cellMipLevels(192, 24)).toBe(4); // 0.75 scale: down to 24×3
  expect(cellMipLevels(7, 5)).toBe(1);
});
import { makeBook } from '../helpers/book';

test('a refetched library with the same books keeps the atlas; any drawn change rebuilds it', () => {
  const books = [makeBook(), makeBook({ coverUrl: 'https://assets.hardcover.app/a.jpg' })];
  const copy = books.map((b) => ({ ...b, dims: { ...b.dims }, finish: { ...b.finish }, genre: 'Fantasy' }));
  expect(sameAtlasContent(books, copy)).toBe(true);

  expect(sameAtlasContent(books, copy.slice(0, 1))).toBe(false);
  expect(sameAtlasContent(books, [copy[1], copy[0]])).toBe(false);
  expect(sameAtlasContent(books, [copy[0], { ...copy[1], title: 'Renamed' }])).toBe(false);
  expect(sameAtlasContent(books, [copy[0], { ...copy[1], coverUrl: null }])).toBe(false);
  expect(sameAtlasContent(books, [copy[0], { ...copy[1], dims: { ...copy[1].dims, thickness: 0.05 } }])).toBe(false);
});
