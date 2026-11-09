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

export function sceneLayout(books: StackBook[], view: View, today: Today): SceneLayout {
  const groups = groupsFor(books, view, today);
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

export function viewFraming(l: SceneLayout, view: View): { x: number; height: number; minDist: number } {
  if (view.kind === 'all') return { x: 0, height: l.maxHeight, minDist: 2.5 };
  const left = l.minX - PERSON_OFFSET;
  return { x: (left + l.maxX) / 2, height: l.maxHeight, minDist: Math.max(2.5, (l.maxX - left + 2) * 1.2) };
}
