import type { Finish, Format } from './types';

export function formatHeight(m: number): string {
  if (m < 1) return `${Math.round(m * 100)} cm`;
  if (m < 9.995) return `${m.toFixed(2)} m`;
  if (m < 999.5) return `${Math.round(m)} m`;
  const km = m / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDelta(m: number): string {
  const abs = Math.abs(m);
  const text = abs < 1 ? `${Math.round(abs * 100)} cm` : formatHeight(abs);
  return `${m < 0 ? '−' : '+'}${text}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatFinish(f: Finish): string {
  if (f.precision === 'day' && f.year && f.month && f.day) return `${f.day} ${MONTHS[f.month - 1]} ${f.year}`;
  if ((f.precision === 'day' || f.precision === 'month') && f.year && f.month) return `${MONTHS[f.month - 1]} ${f.year}`;
  if (f.precision !== 'none' && f.year) return String(f.year);
  return 'Date unknown';
}

export function formatThickness(m: number): string {
  return `${(m * 1000).toFixed(1)} mm`;
}

const FORMAT_NAMES: Record<Format, string> = { hardcover: 'Hardcover', paperback: 'Paperback', ebook: 'Ebook', audiobook: 'Audiobook' };

export const formatName = (f: Format): string => FORMAT_NAMES[f];
