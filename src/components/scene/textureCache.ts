/** LRU keyed by book id; evicted (and cleared) values are disposed. Entries `inUse` are never evicted. */
export class TextureCache<V extends { dispose(): void }> {
  private entries = new Map<string, V>();
  constructor(
    readonly cap: number,
    private readonly inUse: (id: string) => boolean = () => false,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  /** Returns the value and marks it most recently used. */
  get(id: string): V | undefined {
    const v = this.entries.get(id);
    if (v) {
      this.entries.delete(id);
      this.entries.set(id, v);
    }
    return v;
  }

  set(id: string, v: V): void {
    this.entries.delete(id);
    this.entries.set(id, v);
    for (const [key, old] of this.entries) {
      if (this.entries.size <= this.cap) break;
      if (key === id || this.inUse(key)) continue;
      this.entries.delete(key);
      old.dispose();
    }
  }

  forEach(fn: (v: V, id: string) => void): void {
    this.entries.forEach(fn);
  }

  clear(): void {
    this.entries.forEach((v) => v.dispose());
    this.entries.clear();
  }
}
