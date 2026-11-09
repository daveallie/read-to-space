import { expect, test } from 'vitest';
import { endStrips, fitSpineText, spineCanvasSize } from '@/components/scene/textures';

const m = (t: string, f: string) => t.length * parseFloat(f.match(/(\d+(\.\d+)?)px/)![1]) * 0.55;

test('short title fits at full size', () => {
  const r = fitSpineText({ title: 'Dune', author: 'Frank Herbert', width: 1024, height: 96, measure: m });
  expect(r.title).toBe('Dune');
  expect(r.fontSize).toBeCloseTo(49.92, 1);
});

test('long title shrinks before truncating', () => {
  const r = fitSpineText({ title: 'The Lord of the Rings', author: 'J.R.R. Tolkien', width: 1024, height: 120, measure: m });
  expect(r.title).toBe('The Lord of the Rings');
  expect(r.fontSize).toBeLessThan(120 * 0.52);
});

test('very long title truncates and never overlaps', () => {
  const r = fitSpineText({ title: 'A'.repeat(150), author: 'Someone', width: 1024, height: 40, measure: m });
  expect(r.title.endsWith('…')).toBe(true);
  expect(m(r.title, `${r.fontSize}px x`) + m(r.author, `${r.authorFontSize}px x`) + 96 + 40).toBeLessThanOrEqual(1024);
});

test('empty author gives the title the full width', () => {
  expect(fitSpineText({ title: 'Untitled Thing', author: '', width: 1024, height: 96, measure: m }).author).toBe('');
});

test('CJK and emoji pass through untouched when they fit', () => {
  expect(fitSpineText({ title: '三体 🚀', author: '刘慈欣', width: 1024, height: 96, measure: m }).title).toBe('三体 🚀');
});

test('very long author truncates to 40% of the width', () => {
  const r = fitSpineText({ title: 'Short', author: 'B'.repeat(200), width: 1024, height: 96, measure: m });
  expect(r.author.endsWith('…')).toBe(true);
  expect(m(r.author, `${r.authorFontSize}px x`)).toBeLessThanOrEqual(1024 * 0.4);
  expect(r.title).toBe('Short');
});

const spineBook = (thickness: number, length = 0.2) => ({ dims: { thickness, length, width: length * 0.66 } });

test('spine canvases keep the face aspect: thin, normal and very thick books', () => {
  const thin = spineCanvasSize(spineBook(0.004));
  expect(thin.width).toBe(1024);
  expect(thin.height / thin.width).toBeCloseTo(0.004 / 0.2, 2);

  expect(spineCanvasSize(spineBook(0.025))).toEqual({ width: 1024, height: 128 });

  // A 4000-page book is about as thick as it is long: a narrower canvas within the same pixel budget.
  const thick = spineCanvasSize(spineBook(0.2012, 0.21));
  expect(thick.width).toBeLessThan(1024);
  expect(thick.height / thick.width).toBeCloseTo(0.2012 / 0.21, 2);
  expect(thick.width * thick.height).toBeLessThanOrEqual(1024 * 180);
});

test('narrow (coarse-pointer) spine canvases keep the aspect at a quarter of the pixels', () => {
  const thick = spineCanvasSize(spineBook(0.2), 512);
  expect(thick.height / thick.width).toBeCloseTo(1, 2);
  expect(thick.width * thick.height).toBeLessThanOrEqual((1024 * 180) / 4);
  expect(spineCanvasSize(spineBook(0.025), 512)).toEqual({ width: 512, height: 64 });
});

test('a very tall spine keeps a normal font size and stacks the title above the author', () => {
  const r = fitSpineText({ title: 'Worm', author: 'Wildbow', width: 1024, height: 1000, measure: m });
  expect(r.stacked).toBe(true);
  expect(r.fontSize).toBeLessThanOrEqual(180 * 0.52);
  expect(r.title).toBe('Worm');
  expect(r.author).toBe('Wildbow');
  expect(fitSpineText({ title: 'Worm', author: 'Wildbow', width: 1024, height: 120, measure: m }).stacked).toBe(false);
});

test('a moderately tall spine stays on one row with the font capped', () => {
  const r = fitSpineText({ title: 'Dune', author: 'Frank Herbert', width: 1024, height: 220, measure: m });
  expect(r.stacked).toBe(false);
  expect(r.fontSize).toBeCloseTo(180 * 0.52, 1);
});

test('end strips: hardcover boards are thicker, both stay visible and bounded', () => {
  const dims = { thickness: 0.03, length: 0.2, width: 0.13 };
  const hard = endStrips({ sizing: 'hardcover', dims });
  const soft = endStrips({ sizing: 'paperback', dims });
  expect(hard.board).toBeGreaterThan(soft.board);
  expect(soft.board).toBeGreaterThanOrEqual(2);
  expect(endStrips({ sizing: 'hardcover', dims: { ...dims, thickness: 0.005 } }).board).toBeLessThanOrEqual(32 * 0.3);
});
