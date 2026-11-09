'use client';

import { DEFAULT_YEARS } from '@/lib/client/yearSelection';
import { formatHeight } from '@/lib/domain/format';
import type { Group } from '@/lib/domain/stacks';
import s from './panel.module.css';

interface Props {
  years: Group[];
  visible: number[];
  selected: number | null;
  onSelect(year: number): void;
  onChange(years: number[] | null): void;
}

export function YearBars({ years, visible, selected, onSelect, onChange }: Props) {
  const max = Math.max(...years.map((y) => y.height), 0.0001);
  const toggle = (y: number) =>
    onChange(visible.includes(y) ? visible.filter((v) => v !== y) : [...visible, y].sort((a, b) => a - b));
  return (
    <div className={s.card}>
      <div className={s.lbl}>By year</div>
      <div className={s.yearActions}>
        <button type="button" onClick={() => onChange(null)}>
          Last {DEFAULT_YEARS}
        </button>
        <button type="button" onClick={() => onChange(years.map((y) => Number(y.key)))}>
          All
        </button>
        <button type="button" onClick={() => onChange([])}>
          Clear
        </button>
      </div>
      {visible.length === 0 && <div className={s.muted}>Tick some years to compare</div>}
      {years.map((y) => {
        const n = Number(y.key);
        return (
          <div key={y.key} className={s.yrRow}>
            <input type="checkbox" aria-label={`Compare ${y.label}`} checked={visible.includes(n)} onChange={() => toggle(n)} />
            <button className={`${s.yr} ${n === selected ? s.sel : ''}`} onClick={() => onSelect(n)}>
              <span>{y.label}</span>
              <div className={s.bar} style={{ width: `${(y.height / max) * 100}%` }} />
              <span className={s.val}>{formatHeight(y.height)}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
