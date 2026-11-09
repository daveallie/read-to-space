import { CHECKPOINTS, progress, type Checkpoint } from '@/lib/domain/checkpoints';
import type { Today } from '@/lib/domain/dates';
import { groupsFor, groupX, layoutStack, type Group, type Placement, type View } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';

export interface Stack extends Group { x: number }

export interface SceneLayout {
  stacks: Stack[];
  placements: Map<string, Placement>;
  stackIndex: Map<string, number>;
  minX: number;
  maxX: number;
  maxHeight: number;
}

export function sceneLayout(books: StackBook[], view: View, today: Today, years?: readonly number[]): SceneLayout {
  const groups = groupsFor(books, view, today, years);
  const placements = new Map<string, Placement>();
  const stackIndex = new Map<string, number>();
  const stacks = groups.map((g, i) => {
    const x = groupX(i, groups.length);
    layoutStack(g.books, x).forEach((p, j) => {
      placements.set(g.books[j].id, p);
      stackIndex.set(g.books[j].id, j);
    });
    return { ...g, x };
  });
  const xs = stacks.map((s) => s.x);
  return {
    stacks,
    placements,
    stackIndex,
    minX: xs.length ? Math.min(...xs) : 0,
    maxX: xs.length ? Math.max(...xs) : 0,
    maxHeight: Math.max(0, ...stacks.map((s) => s.height)),
  };
}

export const PERSON_OFFSET = 0.9;
// Checkpoint labels sit right of the line ends and the altimeter covers the left edge: widen the
// framing for both and shift right for the labels, so they don't flip over the last stack.
const EDGE_ROOM = 1.2;
const LABEL_SHIFT = 0.07;

// With no books yet, frame as for a ~1 m stack so the person reads as scale rather than filling the view.
const EMPTY_HEIGHT = 1;
const EMPTY_DIST = 6.5;

export function viewFraming(l: SceneLayout, view: View): { x: number; height: number; minDist: number } {
  if (l.maxHeight === 0) return { x: (l.minX - PERSON_OFFSET + l.maxX) / 2, height: EMPTY_HEIGHT, minDist: EMPTY_DIST };
  if (view.kind === 'all') return { x: 0, height: l.maxHeight, minDist: 2.5 };
  const left = l.minX - PERSON_OFFSET;
  const minDist = Math.max(2.5, (l.maxX - left + 2) * 1.2) * EDGE_ROOM;
  return { x: (left + l.maxX) / 2 + LABEL_SHIFT * minDist, height: l.maxHeight, minDist };
}

export const LANDMARK_MIN_STACK = 9;
const BOOK_HALF = 0.12;

/** The silhouette beside the tower (flown-to, or the next checkpoint once past 9 m) and the last one passed. */
export function landmarksFor(
  maxHeight: number,
  flyAltitude: number | null,
): { next: Checkpoint | null; trophy: Checkpoint | null } {
  if (flyAltitude === null && maxHeight <= LANDMARK_MIN_STACK) return { next: null, trophy: null };
  const p = progress(maxHeight);
  const next = flyAltitude === null ? p.next : (CHECKPOINTS.find((c) => c.height >= flyAltitude) ?? null);
  return { next, trophy: p.passed && p.passed !== next ? p.passed : null };
}

const ALOFT_SCALE = 0.06;

/** Drawn size and base height of a checkpoint's silhouette: true scale on the ground, a marker centred on its altitude when aloft. */
export function landmarkBox(cp: Checkpoint): { size: number; base: number } {
  if (!cp.aloft) return { size: cp.height, base: 0 };
  const size = cp.height * ALOFT_SCALE;
  return { size, base: cp.height - size / 2 };
}

export function landmarkLeft(l: SceneLayout, width: number): number {
  return l.maxX + BOOK_HALF + 0.6 * width;
}

export function landmarkFraming(l: SceneLayout, height: number, width: number): { x: number; height: number; minDist: number } {
  const left = l.minX - PERSON_OFFSET;
  const right = landmarkLeft(l, width) + width;
  return { x: (left + right) / 2, height: Math.max(height, l.maxHeight), minDist: Math.max(2.5, (right - left + 2) * 1.2) };
}

const SHADOW_MAX_HEIGHT = 300;

/** Half-size of the sun's shadow box; null once towers are too tall for useful shadows. */
export function shadowExtent(l: SceneLayout): number | null {
  if (l.maxHeight > SHADOW_MAX_HEIGHT) return null;
  return Math.max(6, l.maxHeight * 1.2, (l.maxX - l.minX + 2) * 1.2);
}
