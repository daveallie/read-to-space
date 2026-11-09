import { hashSeed, mulberry32 } from './random';

const PAGE_THICKNESS = 0.00005;
const HARDCOVER = { length: 0.235, width: 0.155, covers: 0.004 };
const PAPERBACK_COVERS = 0.0012;

export function bookDimensions(
  pages: number,
  sizing: 'hardcover' | 'paperback',
  id: string,
): { thickness: number; length: number; width: number } {
  if (sizing === 'hardcover') {
    return { thickness: pages * PAGE_THICKNESS + HARDCOVER.covers, length: HARDCOVER.length, width: HARDCOVER.width };
  }
  const length = 0.2 + mulberry32(hashSeed(id))() * 0.015;
  return { thickness: pages * PAGE_THICKNESS + PAPERBACK_COVERS, length, width: length * 0.66 };
}
