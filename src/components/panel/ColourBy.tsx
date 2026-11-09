'use client';

import type { ColourMode } from '@/lib/domain/colour';
import s from './panel.module.css';

const MODES: { mode: ColourMode; label: string }[] = [
  { mode: 'cover', label: 'Cover' },
  { mode: 'series', label: 'Series' },
  { mode: 'genre', label: 'Genre' },
];

export function ColourBy({ mode, onSelect }: { mode: ColourMode; onSelect(m: ColourMode): void }) {
  return (
    <div>
      <div className={s.lbl}>Colour by</div>
      <div className={s.seg}>
        {MODES.map((m) => (
          <button key={m.mode} className={mode === m.mode ? s.on : undefined} aria-pressed={mode === m.mode} onClick={() => onSelect(m.mode)}>
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}
