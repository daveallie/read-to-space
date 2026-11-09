'use client';

import { progress } from '@/lib/domain/checkpoints';
import { formatHeight } from '@/lib/domain/format';
import s from './panel.module.css';

export function NextCheckpoint({ height }: { height: number }) {
  const { passed, next, fraction, remaining } = progress(height);
  if (!next) {
    return (
      <div className={s.card}>
        <div className={s.lbl}>Next checkpoint</div>
        <div>You&apos;ve read to space! 🚀</div>
      </div>
    );
  }
  return (
    <div className={s.card}>
      <div className={s.lbl}>Next checkpoint</div>
      <div>
        {next.icon} {next.name} · {formatHeight(next.height)}
      </div>
      <div className={s.prog}>
        <div style={{ width: `${Math.round(fraction * 100)}%` }} />
      </div>
      <div className={s.muted}>
        {passed ? `Passed ${passed.icon} ${passed.name} · ` : ''}
        {formatHeight(remaining)} to go
      </div>
    </div>
  );
}
