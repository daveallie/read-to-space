'use client';

import { useEffect, useMemo, useState } from 'react';
import { useUI } from '@/lib/client/store';
import type { LibraryState } from '@/lib/client/useLibrary';
import { todayLocal } from '@/lib/domain/dates';
import { formatHeight } from '@/lib/domain/format';
import { computeStats, groupsFor, yearOnlyCount } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { canvasAspect, frameStack, setPendingFly, useCameraTween } from '../scene/cameraRig';
import { sceneLayout, viewFraming } from '../scene/layout';
import { ColourBy } from './ColourBy';
import { Legend } from './Legend';
import { NextCheckpoint } from './NextCheckpoint';
import s from './panel.module.css';
import { PeriodTabs } from './PeriodTabs';
import { SameDate } from './SameDate';
import { YearBars } from './YearBars';

function latestYear(books: Library['books'], fallback: number): number {
  const years = books.map((b) => b.finish.year).filter((y): y is number => y !== null);
  return years.length ? Math.max(...years) : fallback;
}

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
  const setColourMode = useUI((st) => st.setColourMode);
  const { tweenTo } = useCameraTween();
  const [today] = useState(todayLocal);
  const [pickedYear, setPickedYear] = useState(() => latestYear(library.books, today.year));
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
  const year = view.kind === 'months' ? view.year : pickedYear;
  const years = useMemo(() => groupsFor(books, { kind: 'years' }, today), [books, today]);
  const periodBooks = view.kind === 'all' ? books : (years.find((y) => y.key === String(year))?.books ?? []);
  const stats = computeStats(periodBooks);

  const selectTab = (kind: 'all' | 'years' | 'months') => {
    if (kind === 'all') setView({ kind: 'all' });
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
    const layout = sceneLayout(books, yearsView, today);
    const stack = layout.stacks.find((st) => st.key === String(y));
    if (!stack) return;
    const pose = frameStack(stack.x, stack.height, Math.max(2.5, viewFraming(layout, yearsView).minDist / 3), canvasAspect());
    if (view.kind === 'years') {
      tweenTo(pose);
    } else {
      setPendingFly(pose);
      setView(yearsView);
    }
  };

  const heading = view.kind === 'all' ? 'All time' : String(year);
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
      {view.kind === 'years' && <SameDate books={books} years={years.map((y) => Number(y.key))} today={today} />}
      <YearBars years={years} selected={view.kind === 'all' ? null : year} onSelect={selectYear} />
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
