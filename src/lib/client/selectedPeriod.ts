import { useMemo } from 'react';
import type { Today } from '@/lib/domain/dates';
import { computeStats, groupsFor, type Group, type Stats, type View } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import { useUI } from './store';

export interface SelectedPeriod {
  year: number;
  years: Group[];
  periodBooks: StackBook[];
  stats: Stats;
}

function latestYear(books: StackBook[], fallback: number): number {
  const years = books.map((b) => b.finish.year).filter((y): y is number => y !== null);
  return years.length ? Math.max(...years) : fallback;
}

/** All time and Series → every book; Years and Months → the selected year (Months always uses its own year, per R16). */
export function selectPeriod(books: StackBook[], view: View, pickedYear: number | null, today: Today): SelectedPeriod {
  const year = view.kind === 'months' ? view.year : (pickedYear ?? latestYear(books, today.year));
  const years = groupsFor(books, { kind: 'years' }, today);
  const periodBooks = view.kind === 'all' || view.kind === 'series' ? books : (years.find((y) => y.key === String(year))?.books ?? []);
  return { year, years, periodBooks, stats: computeStats(periodBooks) };
}

export function useSelectedPeriod(books: StackBook[], today: Today): SelectedPeriod {
  const view = useUI((s) => s.view);
  const pickedYear = useUI((s) => s.pickedYear);
  return useMemo(() => selectPeriod(books, view, pickedYear, today), [books, view, pickedYear, today]);
}
