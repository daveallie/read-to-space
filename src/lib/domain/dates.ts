import type { Finish } from './types';

export interface Today { year: number; month: number; day: number }

const NONE: Finish = { year: null, month: null, day: null, precision: 'none' };

export function parseFinish(finishedAt: string | null, precision: number | null): Finish {
  const m = finishedAt?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return NONE;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (precision === 3) return { year, month: null, day: null, precision: 'year' };
  if (precision === 2) return { year, month, day: null, precision: 'month' };
  return { year, month, day, precision: 'day' };
}

export function todayLocal(now: Date = new Date()): Today {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export function countsBySameDate(f: Finish, today: Today): boolean {
  if (f.precision === 'day') {
    return f.month! < today.month || (f.month === today.month && f.day! <= today.day);
  }
  if (f.precision === 'month') return f.month! < today.month;
  return false;
}
