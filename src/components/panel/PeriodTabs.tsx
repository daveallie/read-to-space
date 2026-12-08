'use client';

import type { View } from '@/lib/domain/stacks';
import s from './panel.module.css';

const TABS: { kind: View['kind']; label: string }[] = [
  { kind: 'all', label: 'All time' },
  { kind: 'years', label: 'Years' },
  { kind: 'months', label: 'Months' },
  { kind: 'series', label: 'Series' },
];

export function PeriodTabs({ view, onSelect }: { view: View; onSelect(kind: View['kind']): void }) {
  return (
    <div className={s.tabs}>
      {TABS.map((t) => (
        <button key={t.kind} className={view.kind === t.kind ? s.on : undefined} aria-pressed={view.kind === t.kind} onClick={() => onSelect(t.kind)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
