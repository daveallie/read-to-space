'use client';

import { formatHeight } from '@/lib/domain/format';
import type { Group } from '@/lib/domain/stacks';
import s from './panel.module.css';

export function YearBars({ years, selected, onSelect }: { years: Group[]; selected: number | null; onSelect(year: number): void }) {
  const max = Math.max(...years.map((y) => y.height), 0.0001);
  return (
    <div className={s.card}>
      <div className={s.lbl}>By year</div>
      {years.map((y) => (
        <button key={y.key} className={`${s.yr} ${Number(y.key) === selected ? s.sel : ''}`} onClick={() => onSelect(Number(y.key))}>
          <span>{y.label}</span>
          <div className={s.bar} style={{ width: `${(y.height / max) * 100}%` }} />
          <span className={s.val}>{formatHeight(y.height)}</span>
        </button>
      ))}
    </div>
  );
}
