import { useMemo } from 'react';
import type { StackBook } from '@/lib/domain/types';
import { useUI } from './store';

export const STORAGE_KEY = 'rts:years:v1';
export const DEFAULT_YEARS = 5;

export function yearsWithBooks(books: StackBook[]): number[] {
  const ys = books.map((b) => b.finish.year).filter((y): y is number => y !== null);
  return [...new Set(ys)].sort((a, b) => a - b);
}

/** null means the default: the most recent years with books. Stale years are dropped. */
export function resolveYears(all: number[], selected: number[] | null): number[] {
  const recent = all.slice(-DEFAULT_YEARS);
  if (selected === null) return recent;
  const kept = all.filter((y) => selected.includes(y));
  return kept.length === 0 && selected.length > 0 ? recent : kept;
}

export function loadYears(username: string): number[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    const v = all[username];
    return Array.isArray(v) && v.every((y) => Number.isInteger(y)) ? (v as number[]) : null;
  } catch {
    return null;
  }
}

export function saveYears(username: string, years: number[] | null): void {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    if (years === null) delete all[username];
    else all[username] = years;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // storage unavailable: the selection just won't persist
  }
}

export function useVisibleYears(books: StackBook[]): { all: number[]; visible: number[] } {
  const selected = useUI((s) => s.selectedYears);
  const all = useMemo(() => yearsWithBooks(books), [books]);
  const visible = useMemo(() => resolveYears(all, selected), [all, selected]);
  return { all, visible };
}
