import { coverSrc } from '@/lib/hardcover/coverHosts';
import { averageColour, COVER_H, COVER_W } from './textures';

const MAX_LOADS = 6;
const IDLE_MS = 60_000;

export interface LoadedCover {
  /** Portrait, at the size the detailed cover canvas draws it (atlas cells downscale from it). */
  bitmap: ImageBitmap;
  colour: string;
}

export interface CoverStats {
  requested: number;
  loaded: number;
  failed: number;
  inFlight: number;
}

/** Fetches and decodes a cover off the main thread, downscaled to the detailed cover's draw size. */
async function decode(url: string): Promise<ImageBitmap | null> {
  const src = coverSrc(url);
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    // drawCover draws covers rotated a quarter turn, so the bitmap is COVER_H wide and COVER_W tall.
    return await createImageBitmap(await res.blob(), { resizeWidth: COVER_H, resizeHeight: COVER_W, resizeQuality: 'high' });
  } catch {
    return null;
  }
}

interface Pending {
  promise: Promise<LoadedCover | null>;
  resolve(c: LoadedCover | null): void;
}

/**
 * One loader for every cover the scene draws (atlas cells, detailed and popped books): each URL is fetched and decoded
 * once, at most MAX_LOADS at a time, and the decoded bitmaps are kept in a small LRU (and closed after IDLE_MS unused).
 * Average colours are kept for good.
 */
export class CoverStore {
  private bitmaps = new Map<string, { bitmap: ImageBitmap; usedAt: number }>();
  private colours = new Map<string, string>();
  private failed = new Set<string>();
  private pending = new Map<string, Pending>();
  private queue: string[] = [];
  private loading = 0;
  private stats = { requested: 0, loaded: 0, failed: 0 };
  private generation = 0;

  constructor(
    private capacity: number,
    private now: () => number = () => performance.now(),
  ) {}

  /** The decoded cover, if it is still cached. Draw it straight away: it may be closed once evicted. */
  get(url: string): LoadedCover | null {
    const entry = this.bitmaps.get(url);
    if (!entry) return null;
    this.bitmaps.delete(url);
    this.bitmaps.set(url, { bitmap: entry.bitmap, usedAt: this.now() });
    return { bitmap: entry.bitmap, colour: this.colours.get(url)! };
  }

  colour(url: string): string | undefined {
    return this.colours.get(url);
  }

  /** The cover decoded before but its bitmap has since been dropped, so a reload will bring it back. */
  evicted(url: string): boolean {
    return this.colours.has(url) && !this.bitmaps.has(url) && !this.failed.has(url);
  }

  /** Closes bitmaps unused for IDLE_MS. */
  trim(): void {
    const cutoff = this.now() - IDLE_MS;
    for (const [url, entry] of this.bitmaps) {
      if (entry.usedAt >= cutoff) break;
      this.bitmaps.delete(url);
      entry.bitmap.close();
    }
  }

  /** Resolves once the cover is decoded (null if it can't be). `urgent` jumps the queue (near books). */
  load(url: string, urgent = false): Promise<LoadedCover | null> {
    const cached = this.get(url);
    if (cached) return Promise.resolve(cached);
    if (this.failed.has(url)) return Promise.resolve(null);
    const existing = this.pending.get(url);
    if (existing) {
      if (urgent) this.bump(url);
      return existing.promise;
    }
    let resolve!: (c: LoadedCover | null) => void;
    const promise = new Promise<LoadedCover | null>((r) => (resolve = r));
    this.pending.set(url, { promise, resolve });
    this.stats.requested++;
    if (urgent) this.queue.unshift(url);
    else this.queue.push(url);
    this.pump();
    return promise;
  }

  status(): CoverStats {
    return { ...this.stats, inFlight: this.loading };
  }

  /** Drops every bitmap and pending load (unmount or context loss); colours survive. */
  clear(): void {
    this.generation++;
    for (const { bitmap } of this.bitmaps.values()) bitmap.close();
    this.bitmaps.clear();
    for (const p of this.pending.values()) p.resolve(null);
    this.pending.clear();
    this.queue = [];
    this.failed.clear();
  }

  private bump(url: string): void {
    const i = this.queue.indexOf(url);
    if (i > 0) {
      this.queue.splice(i, 1);
      this.queue.unshift(url);
    }
  }

  private pump(): void {
    while (this.loading < MAX_LOADS && this.queue.length > 0) {
      const url = this.queue.shift()!;
      const generation = this.generation;
      this.loading++;
      void decode(url).then((bitmap) => {
        this.loading--;
        if (generation !== this.generation) {
          bitmap?.close();
          this.pump();
          return;
        }
        this.settle(url, bitmap);
        this.pump();
      });
    }
  }

  private settle(url: string, bitmap: ImageBitmap | null): void {
    const pending = this.pending.get(url);
    this.pending.delete(url);
    let colour: string | null = null;
    if (bitmap) {
      try {
        colour = averageColour(bitmap);
      } catch {
        bitmap.close();
        bitmap = null;
      }
    }
    if (!bitmap || colour === null) {
      this.failed.add(url);
      this.stats.failed++;
      pending?.resolve(null);
      return;
    }
    this.stats.loaded++;
    this.colours.set(url, colour);
    this.bitmaps.set(url, { bitmap, usedAt: this.now() });
    while (this.bitmaps.size > this.capacity) {
      const [oldest, entry] = this.bitmaps.entries().next().value!;
      this.bitmaps.delete(oldest);
      entry.bitmap.close();
    }
    pending?.resolve({ bitmap, colour });
  }
}
