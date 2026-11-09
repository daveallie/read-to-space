'use client';

import { useMemo } from 'react';
import { legend, type ColourMode } from '@/lib/domain/colour';
import { formatHeight } from '@/lib/domain/format';
import type { StackBook } from '@/lib/domain/types';
import s from './panel.module.css';

export function Legend({ books, mode }: { books: StackBook[]; mode: ColourMode }) {
  const rows = useMemo(() => legend(books, mode), [books, mode]);
  if (mode === 'cover') return null;
  return (
    <div className={s.card} data-testid="legend">
      <div className={s.lbl}>{mode === 'series' ? 'Series' : 'Genres'}</div>
      <ul className={s.legend}>
        {rows.map((r) => (
          <li key={r.key}>
            <i style={{ background: r.colour }} />
            <span>{r.key}</span>
            <span className={s.muted}>
              {r.count} · {formatHeight(r.height)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
