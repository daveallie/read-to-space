'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, MeshStandardMaterial, SRGBColorSpace, type Mesh } from 'three';
import type { StackBook } from '@/lib/domain/types';
import { useBooks } from './InstancedBooks';
import { averageColour, COVER_H, COVER_W, drawCover, drawSpine, loadCover, SPINE_WIDTH, spineHeight } from './textures';

const PICK_MS = 200;
const CACHE_BOOKS = 300;

interface BookTextures {
  spineCanvas: HTMLCanvasElement;
  spine: MeshStandardMaterial;
  cover: MeshStandardMaterial;
  back: MeshStandardMaterial;
  colour: string;
  disposed: boolean;
}

interface Near {
  book: StackBook;
  tex: BookTextures;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function texture(c: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function createTextures(book: StackBook, colour: string, anisotropy: number): BookTextures {
  const spineCanvas = canvas(SPINE_WIDTH, spineHeight(book));
  drawSpine(spineCanvas, book, colour);
  const coverCanvas = canvas(COVER_W, COVER_H);
  drawCover(coverCanvas, book, null);
  return {
    spineCanvas,
    spine: new MeshStandardMaterial({ map: texture(spineCanvas, anisotropy), roughness: 0.6 }),
    cover: new MeshStandardMaterial({ map: texture(coverCanvas, anisotropy), roughness: 0.55 }),
    back: new MeshStandardMaterial({ color: colour, roughness: 0.6 }),
    colour,
    disposed: false,
  };
}

function disposeTextures(t: BookTextures): void {
  t.disposed = true;
  t.spine.map?.dispose();
  t.cover.map?.dispose();
  [t.spine, t.cover, t.back].forEach((m) => m.dispose());
}

function repaintSpine(book: StackBook, t: BookTextures, colour: string): void {
  if (t.disposed || t.colour === colour) return;
  t.colour = colour;
  drawSpine(t.spineCanvas, book, colour);
  if (t.spine.map) t.spine.map.needsUpdate = true;
  t.back.color.set(colour);
}

/** LRU of per-book textures; evicted books have their GPU resources disposed. */
class TextureCache {
  private entries = new Map<string, BookTextures>();
  constructor(private cap: number) {}

  get(id: string): BookTextures | undefined {
    const t = this.entries.get(id);
    if (t) {
      this.entries.delete(id);
      this.entries.set(id, t);
    }
    return t;
  }

  set(id: string, t: BookTextures): void {
    this.entries.set(id, t);
    for (const [key, old] of this.entries) {
      if (this.entries.size <= this.cap) break;
      this.entries.delete(key);
      disposeTextures(old);
    }
  }

  forEach(fn: (t: BookTextures, id: string) => void): void {
    this.entries.forEach(fn);
  }

  clear(): void {
    this.entries.forEach(disposeTextures);
    this.entries.clear();
  }
}

function nearCount(): number {
  return window.matchMedia('(pointer: coarse)').matches ? 60 : 150;
}

/** Textured spine/cover meshes for the books nearest the camera; their instanced copies are hidden. */
export function DetailedBooks() {
  const { books, bookIndex, layout, poseOf, setHidden, colourOf, setCoverColour } = useBooks();
  const camera = useThree((s) => s.camera);
  const anisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const edge = useMemo(() => new MeshStandardMaterial({ color: '#f1e8d4', roughness: 0.95 }), []);
  const [cache] = useState(() => new TextureCache(CACHE_BOOKS));
  const [near, setNear] = useState<Near[]>([]);
  const meshes = useRef(new Map<string, { mesh: Mesh; book: StackBook }>());
  const lastPick = useRef(-Infinity);
  const pickedKey = useRef('');
  const latest = useRef({ colourOf, setCoverColour });

  useLayoutEffect(() => {
    latest.current = { colourOf, setCoverColour };
  }, [colourOf, setCoverColour]);

  useEffect(() => () => {
    geometry.dispose();
    edge.dispose();
  }, [geometry, edge]);

  // Clearing (not discarding) the cache lets StrictMode's remount re-pick with fresh textures.
  useEffect(
    () => () => {
      cache.clear();
      pickedKey.current = '';
      setNear([]);
    },
    [cache],
  );

  const texturesFor = useCallback(
    (book: StackBook): BookTextures => {
      const hit = cache.get(book.id);
      if (hit) return hit;
      const t = createTextures(book, latest.current.colourOf(book.id), anisotropy);
      cache.set(book.id, t);
      loadCover(book.coverUrl).then((img) => {
        if (!img || t.disposed) return;
        const coverCanvas = t.cover.map?.image as HTMLCanvasElement | undefined;
        if (coverCanvas) drawCover(coverCanvas, book, img);
        if (t.cover.map) t.cover.map.needsUpdate = true;
        try {
          latest.current.setCoverColour(book.id, averageColour(img));
        } catch {
          return; // tainted canvas: keep the palette colour
        }
        repaintSpine(book, t, latest.current.colourOf(book.id));
      });
      return t;
    },
    [anisotropy, cache],
  );

  useEffect(() => {
    cache.forEach((t, id) => {
      const i = bookIndex.get(id);
      if (i !== undefined) repaintSpine(books[i], t, colourOf(id));
    });
  }, [cache, books, bookIndex, colourOf]);

  useEffect(() => {
    lastPick.current = -Infinity;
    pickedKey.current = '';
  }, [layout]);

  useFrame(() => {
    const now = performance.now();
    if (now - lastPick.current >= PICK_MS) {
      lastPick.current = now;
      const cam = camera.position;
      const candidates: { book: StackBook; d: number }[] = [];
      for (const book of books) {
        const p = layout.placements.get(book.id);
        if (p) candidates.push({ book, d: (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2 });
      }
      candidates.sort((a, b) => a.d - b.d);
      const picked = candidates.slice(0, nearCount()).map((c) => c.book);
      const key = picked.map((b) => b.id).join('|');
      if (key !== pickedKey.current) {
        pickedKey.current = key;
        setNear(picked.map((book) => ({ book, tex: texturesFor(book) })));
      }
    }

    for (const [id, { mesh, book }] of meshes.current) {
      const pose = poseOf(id);
      mesh.visible = pose !== null;
      if (!pose) continue;
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.y = pose.rotY;
      mesh.scale.set(book.dims.length, book.dims.thickness, book.dims.width);
    }
  });

  useLayoutEffect(() => {
    near.forEach((n) => setHidden(n.book.id, true));
    return () => near.forEach((n) => setHidden(n.book.id, false));
  }, [near, setHidden]);

  const register = useCallback((id: string, book: StackBook, mesh: Mesh | null) => {
    if (!mesh) return;
    meshes.current.set(id, { mesh, book });
    return () => {
      meshes.current.delete(id);
    };
  }, []);

  return (
    <group name="detailed-books">
      {near.map(({ book, tex }) => (
        <mesh
          key={book.id}
          ref={(m) => register(book.id, book, m)}
          geometry={geometry}
          material={[edge, edge, tex.cover, tex.back, tex.spine, edge]}
          userData={{ bookId: book.id }}
          visible={false}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
