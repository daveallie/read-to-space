'use client';

import type { Today } from '@/lib/domain/dates';
import { formatDelta, formatHeight } from '@/lib/domain/format';
import { sameDateHeight } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import s from './panel.module.css';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function SameDate({ books, years, today }: { books: StackBook[]; years: number[]; today: Today }) {
  const past = years.filter((y) => y < today.year);
  if (past.length === 0) return null;
  const current = sameDateHeight(books, today.year, today);
  return (
    <div className={s.card}>
      <div className={s.lbl}>Same date, past years</div>
      {past.map((y) => {
        const h = sameDateHeight(books, y, today);
        const delta = current - h;
        return (
          <div key={y} className={s.same}>
            By {today.day} {MONTHS[today.month - 1]} {y}: {formatHeight(h)}{' '}
            <span className={delta >= 0 ? s.ahead : s.behind}>
              ({formatDelta(delta)} {delta >= 0 ? 'ahead' : 'behind'})
            </span>
          </div>
        );
      })}
    </div>
  );
}
