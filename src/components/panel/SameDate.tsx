'use client';

import { useState } from 'react';
import type { Today } from '@/lib/domain/dates';
import { formatDelta, formatHeight } from '@/lib/domain/format';
import { sameDateHeight } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import s from './panel.module.css';

const RECENT = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function SameDate({ books, years, today }: { books: StackBook[]; years: number[]; today: Today }) {
  const [expanded, setExpanded] = useState(false);
  const past = years.filter((y) => y < today.year);
  if (past.length === 0) return null;
  const shown = expanded ? past : past.slice(-RECENT);
  const current = sameDateHeight(books, today.year, today);
  return (
    <div className={s.card}>
      <div className={s.lbl}>Same date, past years</div>
      {shown.map((y) => {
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
      {past.length > RECENT && (
        <button type="button" className={s.toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer' : `Show all ${past.length} years`}
        </button>
      )}
    </div>
  );
}
