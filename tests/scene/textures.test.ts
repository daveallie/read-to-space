import { expect, test } from 'vitest';
import { fitSpineText } from '@/components/scene/textures';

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
