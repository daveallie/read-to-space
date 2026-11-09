export const SPINE = 1;
export const COVER = 2;

/** Paint priority (lower first): on-screen books by distance, then off-screen ones, then books outside the current view (`onScreen` null). */
export function paintRank(onScreen: boolean | null, d2: number): number {
  if (onScreen === null) return Infinity;
  return onScreen ? d2 : 1e12 + d2;
}

/** Atlas cells waiting to be (re)painted, as a bitmask of SPINE/COVER per book index. */
export class PaintQueue {
  private pending = new Map<number, number>();
  private order: number[] = [];
  private pos = 0;

  get size(): number {
    return this.pending.size;
  }

  mark(index: number, mask: number): void {
    const had = this.pending.get(index);
    this.pending.set(index, (had ?? 0) | mask);
    if (had === undefined) this.order.push(index);
  }

  prioritise(rank: (index: number) => number): void {
    const ranks = new Map<number, number>();
    for (const i of this.pending.keys()) ranks.set(i, rank(i));
    this.order = [...ranks.keys()].sort((a, b) => ranks.get(a)! - ranks.get(b)! || a - b);
    this.pos = 0;
  }

  take(): { index: number; mask: number } | null {
    while (this.pos < this.order.length) {
      const index = this.order[this.pos++];
      const mask = this.pending.get(index);
      if (mask === undefined) continue;
      this.pending.delete(index);
      return { index, mask };
    }
    this.order = [];
    this.pos = 0;
    return null;
  }

  clear(): void {
    this.pending.clear();
    this.order = [];
    this.pos = 0;
  }
}
