'use client';

import { useMemo, useState } from 'react';
import { useSelectedPeriod } from '@/lib/client/selectedPeriod';
import { useUI } from '@/lib/client/store';
import { useVisibleYears } from '@/lib/client/yearSelection';
import { CHECKPOINTS, gaugePosition } from '@/lib/domain/checkpoints';
import { todayLocal } from '@/lib/domain/dates';
import type { StackBook } from '@/lib/domain/types';
import { formatHeight } from '@/lib/domain/format';
import { canvasAspect, flyHome, frameStack, useCameraTween } from './scene/cameraRig';
import { sceneLayout, viewFraming } from './scene/layout';

const MIN_GAP = 0.03;
const COLUMN_PX = 22;
const GAUGE_X = 112;
const COMPACT_GAUGE_X = 6;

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

/** `compact` is the 28 px phone gauge: notches become ticks and the stack marker drops its text. */
export function Altimeter({ books, compact = false }: { books: StackBook[]; compact?: boolean }) {
  const view = useUI((s) => s.view);
  const flyTo = useUI((s) => s.flyTo);
  const [today] = useState(todayLocal);
  const { visible } = useVisibleYears(books);
  const layout = useMemo(() => sceneLayout(books, view, today, visible), [books, view, today, visible]);
  const { year, stats } = useSelectedPeriod(books, today);
  const { tweenTo } = useCameraTween();
  const height = stats.height;
  const positions = CHECKPOINTS.map((c) => gaugePosition(c.height));
  const columns = notchColumns(positions);
  const gaugeX = compact ? COMPACT_GAUGE_X : GAUGE_X;
  const youText = `Your stack ${formatHeight(height)}`;

  return (
    <nav
      data-testid="altimeter"
      aria-label="Altimeter"
      style={{
        position: 'absolute',
        left: compact ? 8 : 16,
        top: compact ? 64 : '12vh',
        bottom: compact ? 24 : '12vh',
        width: compact ? 28 : 180,
        pointerEvents: 'none',
        font: '11px system-ui, sans-serif',
      }}
    >
      <div style={{ position: 'absolute', left: compact ? 0 : GAUGE_X - 14, top: -18, color: '#fff', textShadow: '0 1px 2px #000', whiteSpace: 'nowrap', fontSize: compact ? 9 : undefined }}>
        100 km
      </div>
      <div
        style={{
          position: 'absolute',
          left: gaugeX,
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
        aria-label={compact ? youText : undefined}
        onClick={() => {
          flyTo(null);
          const stack = view.kind === 'years' ? layout.stacks.find((st) => st.key === String(year)) : undefined;
          if (!stack) return flyHome(layout, view, canvasAspect());
          tweenTo(frameStack(stack.x, stack.height, Math.max(2.5, viewFraming(layout, view).minDist / 3), canvasAspect()));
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
          ...(compact && {
            right: undefined,
            left: gaugeX - 4,
            width: 12,
            height: 12,
            padding: 0,
            background: '#f4a261',
            boxShadow: '0 0 0 2px rgba(10,14,40,.8)',
          }),
        }}
      >
        {compact ? null : `${youText} ▸`}
      </button>
      {CHECKPOINTS.map((c, i) => {
        const ahead = c.height > height;
        const label = ahead ? `${c.name}: ${formatHeight(c.height - height)} to go` : `${c.name}: ${formatHeight(c.height)}`;
        const notch = compact
          ? { left: gaugeX + 7, width: 14, height: 10, fontSize: 8, lineHeight: '8px', borderRadius: 3 }
          : { left: GAUGE_X + 8 + columns[i] * COLUMN_PX, width: 20, height: 18, fontSize: 11, lineHeight: '16px', borderRadius: 5 };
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
              ...notch,
              bottom: pct(positions[i]),
              transform: 'translateY(50%)',
              padding: 0,
              border: ahead ? '1px dashed rgba(255,255,255,.6)' : '1px solid rgba(255,255,255,.9)',
              background: ahead ? 'rgba(10,14,40,.35)' : 'rgba(255,255,255,.85)',
              opacity: ahead ? 0.7 : 1,
              filter: ahead ? 'grayscale(1)' : undefined,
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
