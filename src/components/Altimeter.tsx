'use client';

import { useMemo, useState } from 'react';
import { useUI } from '@/lib/client/store';
import { CHECKPOINTS, gaugePosition } from '@/lib/domain/checkpoints';
import { todayLocal } from '@/lib/domain/dates';
import type { StackBook } from '@/lib/domain/types';
import { formatHeight } from '@/lib/domain/format';
import { flyHome } from './scene/cameraRig';
import { sceneLayout } from './scene/layout';

const MIN_GAP = 0.03;
const COLUMN_PX = 22;
const GAUGE_X = 112;

/** Low checkpoints crowd together on a log scale, so spill close notches into extra columns. */
function notchColumns(positions: number[]): number[] {
  const last: number[] = [];
  return positions.map((p) => {
    let c = last.findIndex((q) => p - q >= MIN_GAP);
    if (c === -1) c = last.length;
    last[c] = p;
    return c;
  });
}

const pct = (p: number) => `${(p * 100).toFixed(3)}%`;

export function Altimeter({ books }: { books: StackBook[] }) {
  const view = useUI((s) => s.view);
  const flyTo = useUI((s) => s.flyTo);
  const [today] = useState(todayLocal);
  const layout = useMemo(() => sceneLayout(books, view, today), [books, view, today]);
  const height = layout.maxHeight;
  const positions = CHECKPOINTS.map((c) => gaugePosition(c.height));
  const columns = notchColumns(positions);

  return (
    <nav
      data-testid="altimeter"
      aria-label="Altimeter"
      style={{ position: 'absolute', left: 16, top: '12vh', bottom: '12vh', width: 180, pointerEvents: 'none', font: '11px system-ui, sans-serif' }}
    >
      <div style={{ position: 'absolute', left: GAUGE_X - 14, top: -18, color: '#fff', textShadow: '0 1px 2px #000' }}>100 km</div>
      <div
        style={{
          position: 'absolute',
          left: GAUGE_X,
          top: 0,
          bottom: 0,
          width: 4,
          borderRadius: 2,
          background: 'linear-gradient(to top, #a9d4f5, #03040c)',
          boxShadow: '0 0 0 1px rgba(255,255,255,.5)',
        }}
      />
      <button
        type="button"
        data-testid="altimeter-you"
        title="Fly back to your stack"
        onClick={() => {
          flyTo(null);
          flyHome(layout, view);
        }}
        style={{
          position: 'absolute',
          right: `calc(100% - ${GAUGE_X - 2}px)`,
          bottom: pct(gaugePosition(height)),
          transform: 'translateY(50%)',
          whiteSpace: 'nowrap',
          color: '#fff',
          fontWeight: 600,
          background: 'rgba(10,14,40,.7)',
          padding: '1px 5px',
          border: 'none',
          borderRadius: 6,
          font: 'inherit',
          cursor: 'pointer',
          pointerEvents: 'auto',
        }}
      >
        Your stack {formatHeight(height)} ▸
      </button>
      {CHECKPOINTS.map((c, i) => {
        const ahead = c.height > height;
        const label = ahead ? `${c.name}: ${formatHeight(c.height - height)} to go` : `${c.name}: ${formatHeight(c.height)}`;
        return (
          <button
            key={c.id}
            type="button"
            data-checkpoint={c.id}
            title={label}
            aria-label={label}
            onClick={() => flyTo(c.height)}
            style={{
              position: 'absolute',
              left: GAUGE_X + 8 + columns[i] * COLUMN_PX,
              bottom: pct(positions[i]),
              transform: 'translateY(50%)',
              width: 20,
              height: 18,
              padding: 0,
              border: ahead ? '1px dashed rgba(255,255,255,.6)' : '1px solid rgba(255,255,255,.9)',
              borderRadius: 5,
              background: ahead ? 'rgba(10,14,40,.35)' : 'rgba(255,255,255,.85)',
              opacity: ahead ? 0.7 : 1,
              filter: ahead ? 'grayscale(1)' : undefined,
              fontSize: 11,
              lineHeight: '16px',
              cursor: 'pointer',
              pointerEvents: 'auto',
            }}
          >
            {c.icon}
          </button>
        );
      })}
    </nav>
  );
}
