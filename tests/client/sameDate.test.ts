import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SameDate } from '@/components/panel/SameDate';
import { makeBook } from '../helpers/book';

const today = { year: 2026, month: 11, day: 9 };
const render = (years: number[]) =>
  renderToStaticMarkup(
    createElement(SameDate, {
      books: years.map((y) => makeBook({ finish: { year: y, month: 1, day: 1, precision: 'day' } })),
      years: [...years, 2026],
      today,
    }),
  );
const lines = (html: string) => html.match(/By 9 Nov \d{4}/g) ?? [];

describe('SameDate', () => {
  it('shows only the 3 most recent past years plus a toggle when there are more', () => {
    const html = render([2021, 2022, 2023, 2024, 2025]);
    expect(lines(html)).toEqual(['By 9 Nov 2023', 'By 9 Nov 2024', 'By 9 Nov 2025']);
    expect(html).toContain('Show all 5 years');
    expect(html).toContain('aria-expanded="false"');
  });

  it('has no toggle with 3 or fewer past years', () => {
    const html = render([2023, 2024, 2025]);
    expect(lines(html)).toHaveLength(3);
    expect(html).not.toContain('<button');
  });
});
