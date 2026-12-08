'use client';

import { useEffect, useState } from 'react';
import { useSelectedPeriod } from '@/lib/client/selectedPeriod';
import { useUI } from '@/lib/client/store';
import { useVisibleYears } from '@/lib/client/yearSelection';
import type { LibraryState } from '@/lib/client/useLibrary';
import { todayLocal } from '@/lib/domain/dates';
import { formatHeight } from '@/lib/domain/format';
import { yearOnlyCount, type View } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { canvasAspect, setPendingFly, useCameraTween, yearStackPose } from '../scene/cameraRig';
import { sceneLayout } from '../scene/layout';
import { ColourBy } from './ColourBy';
import { Legend } from './Legend';
import { NextCheckpoint } from './NextCheckpoint';
import s from './panel.module.css';
import { PeriodTabs } from './PeriodTabs';
import { SameDate } from './SameDate';
import { YearBars } from './YearBars';

function ago(fetchedAt: string, now: number): string {
  const min = Math.max(0, Math.round((now - Date.parse(fetchedAt)) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

interface Props {
  library: Library;
  status: LibraryState['status'];
  onRefresh(): void;
}

export function StatsPanel({ library, status, onRefresh }: Props) {
  const view = useUI((st) => st.view);
  const colourMode = useUI((st) => st.colourMode);
  const setView = useUI((st) => st.setView);
  const setPickedYear = useUI((st) => st.setPickedYear);
  const setColourMode = useUI((st) => st.setColourMode);
  const { tweenTo } = useCameraTween();
  const [today] = useState(todayLocal);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [library.fetchedAt]);

  const { books } = library;
  const { year, years, periodBooks, stats } = useSelectedPeriod(books, today);
  const { visible } = useVisibleYears(books);
  const setSelectedYears = useUI((st) => st.setSelectedYears);

  const selectTab = (kind: View['kind']) => {
    if (kind === 'all') setView({ kind: 'all' });
    else if (kind === 'series') setView({ kind: 'series' });
    else if (kind === 'years') setView({ kind: 'years' });
    else setView({ kind: 'months', year });
  };

  const selectYear = (y: number) => {
    setPickedYear(y);
    if (view.kind === 'months') {
      setView({ kind: 'months', year: y });
      return;
    }
    const yearsView = { kind: 'years' } as const;
    const ticked = visible.includes(y);
    const shown = ticked ? visible : [...visible, y].sort((a, b) => a - b);
    const layout = sceneLayout(books, yearsView, today, shown);
    const stack = layout.stacks.find((st) => st.key === String(y));
    if (!stack) return;
    const pose = yearStackPose(layout, stack, canvasAspect());
    if (view.kind === 'years' && ticked) {
      tweenTo(pose);
      return;
    }
    setPendingFly(pose);
    if (!ticked) setSelectedYears(shown);
    if (view.kind !== 'years') setView(yearsView);
  };

  const allTime = view.kind === 'all' || view.kind === 'series';
  const heading = allTime ? 'All time' : String(year);
  const yearOnly = view.kind === 'months' ? yearOnlyCount(books, year) : 0;

  return (
    <aside className={s.panel} data-testid="stats-panel">
      <h1 className={s.title}>🚀 Read to Space</h1>
      <PeriodTabs view={view} onSelect={selectTab} />
      <ColourBy mode={colourMode} onSelect={setColourMode} />
      <div className={s.card}>
        <div className={s.lbl}>{heading}</div>
        <div className={s.big} data-testid="period-height">
          {formatHeight(stats.height)}
        </div>
        <div className={s.muted} data-testid="period-books">
          {stats.books} books · {stats.pages.toLocaleString('en-US')} pages
          {stats.estimated > 0 ? ` · ${stats.estimated} estimated` : ''}
        </div>
        {yearOnly > 0 && <div className={s.muted}>+{yearOnly} books finished sometime in {year}</div>}
      </div>
      <Legend books={periodBooks} mode={colourMode} />
      <NextCheckpoint height={stats.height} />
      {view.kind === 'years' && <SameDate books={books} years={visible} today={today} />}
      <YearBars
        years={years}
        visible={visible}
        selected={allTime ? null : year}
        onSelect={selectYear}
        onChange={setSelectedYears}
      />
      <div className={s.refresh}>
        <span className={s.muted}>Updated {now === null ? '…' : ago(library.fetchedAt, now)}</span>
        <button onClick={onRefresh} disabled={status === 'refreshing'} aria-busy={status === 'refreshing'}>
          {status === 'refreshing' && <span className={s.spinner} role="status" aria-label="Refreshing" />}
          Refresh
        </button>
      </div>
    </aside>
  );
}
