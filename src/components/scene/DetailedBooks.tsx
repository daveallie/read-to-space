'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace, type Intersection, type Raycaster, type Texture } from 'three';
import type { StackBook } from '@/lib/domain/types';
import { bookPointerHandlers } from './bookPointer';
import { useBooks } from './InstancedBooks';
import { pickNear, viewTest, type NearCandidate } from './nearSet';
import { TextureCache } from './textureCache';
import type { CoverStore } from './coverStore';
import { COVER, PaintQueue, SPINE } from './paintQueue';
import { COVER_H, COVER_W, drawCover, drawEnd, drawSpine, END_H, END_W, SPINE_WIDTH, spineCanvasSize } from './textures';

const PICK_MS = 200;
// After textures are built, re-pick this soon so the new books swap in.
const REPICK_MS = 50;
const DETAIL_MS = 4;

export interface BookTextures {
  spineCanvas: HTMLCanvasElement;
  spine: MeshStandardMaterial;
  cover: MeshStandardMaterial;
  back: MeshStandardMaterial;
  /** Page-end faces for +x, -x and -z (the fore-edge). */
  ends: [MeshStandardMaterial, MeshStandardMaterial, MeshStandardMaterial];
  colour: string;
  disposed: boolean;
  dispose(): void;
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

export function createTextures(book: StackBook, colour: string, anisotropy: number, spineWidth: number, cover: CanvasImageSource | null = null): BookTextures {
  const size = spineCanvasSize(book, spineWidth);
  const spineCanvas = canvas(size.width, size.height);
  drawSpine(spineCanvas, book, colour);
  const coverCanvas = canvas(COVER_W, COVER_H);
  drawCover(coverCanvas, book, cover);
  const endMaterial = (spineSide: 'left' | 'right' | 'none') => {
    const c = canvas(END_W, END_H);
    drawEnd(c, book, colour, spineSide);
    return new MeshStandardMaterial({ map: texture(c, anisotropy), roughness: 0.95 });
  };
  return {
    spineCanvas,
    // +x has u=0 on the spine (+z) side; -x is mirrored.
    ends: [endMaterial('left'), endMaterial('right'), endMaterial('none')],
    spine: new MeshStandardMaterial({ map: texture(spineCanvas, anisotropy), roughness: 0.6 }),
    cover: new MeshStandardMaterial({ map: texture(coverCanvas, anisotropy), roughness: 0.55 }),
    back: new MeshStandardMaterial({ color: colour, roughness: 0.6 }),
    colour,
    disposed: false,
    dispose() {
      this.disposed = true;
      this.spine.map?.dispose();
      this.cover.map?.dispose();
      this.ends.forEach((m) => m.map?.dispose());
      [this.spine, this.cover, this.back, ...this.ends].forEach((m) => m.dispose());
    },
  };
}

/** Loads the book's cover onto its cover texture; resolves the image once drawn, else null. */
export function paintCoverImage(t: BookTextures, book: StackBook, image: CanvasImageSource): void {
  const coverCanvas = t.cover.map?.image as HTMLCanvasElement | undefined;
  if (t.disposed || !coverCanvas || !t.cover.map) return;
  drawCover(coverCanvas, book, image);
  t.cover.map.needsUpdate = true;
}

/** Uploads a book's textures now, so the cost lands inside the caller's frame budget rather than at render. */
export function uploadTextures(t: BookTextures, init: (map: Texture) => void): void {
  for (const m of [t.spine, t.cover, ...t.ends]) if (m.map) init(m.map);
}

/** Draws the book's cover from the shared store (loading it if needed), then recolours its spine to match. */
export function applyCover(t: BookTextures, book: StackBook, covers: CoverStore, onColour: (hex: string) => string): boolean {
  const loaded = book.coverUrl ? covers.get(book.coverUrl) : null;
  if (!loaded || t.disposed) return false;
  paintCoverImage(t, book, loaded.bitmap);
  repaintSpine(book, t, onColour(loaded.colour));
  return true;
}

export function repaintSpine(book: StackBook, t: BookTextures, colour: string): void {
  if (t.disposed || t.colour === colour) return;
  t.colour = colour;
  drawSpine(t.spineCanvas, book, colour);
  if (t.spine.map) t.spine.map.needsUpdate = true;
  t.ends.forEach((m, i) => {
    const map = m.map;
    if (!map) return;
    drawEnd(map.image as HTMLCanvasElement, book, colour, (['left', 'right', 'none'] as const)[i]);
    map.needsUpdate = true;
  });
  t.back.color.set(colour);
}

const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

// Hidden or pose-less detailed meshes must not catch rays (screenToBook, hover).
function visibleRaycast(this: Mesh, raycaster: Raycaster, out: Intersection[]): void {
  if (this.visible) Mesh.prototype.raycast.call(this, raycaster, out);
}

/** Textured spine/cover meshes for the books nearest the camera; their instanced copies are hidden. */
export function DetailedBooks() {
  const { books, bookIndex, layout, displayPoseOf, setHidden, colourOf, setCoverColour, covers } = useBooks();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const anisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const [lod] = useState(() => (coarsePointer() ? { count: 60, spineWidth: 512 } : { count: 150, spineWidth: SPINE_WIDTH }));
  const [near, setNear] = useState<Near[]>([]);
  const [shownIds] = useState(() => new Set<string>());
  const [cache] = useState(() => new TextureCache<BookTextures>(2 * lod.count, (id) => shownIds.has(id)));
  const meshes = useRef(new Map<string, { mesh: Mesh; book: StackBook }>());
  const lastPick = useRef(-Infinity);
  const pickedKey = useRef('');
  const latest = useRef({ colourOf, setCoverColour });
  // Cover draws and spine recolours (book index → COVER|SPINE), run within the per-frame budget.
  const [jobs] = useState(() => new PaintQueue());
  const createQueue = useRef<string[]>([]);

  useLayoutEffect(() => {
    latest.current = { colourOf, setCoverColour };
  }, [colourOf, setCoverColour]);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);

  // Compile the detailed-book shader off the frame (parallel compile) before the first one is built; a synchronous
  // compile on first draw stalls a frame for ~200 ms.
  const scene = useThree((s) => s.scene);
  const [compiled, setCompiled] = useState(false);
  const sample = books[0];
  useEffect(() => {
    if (compiled || !sample) return;
    let live = true;
    const t = createTextures(sample, '#808080', anisotropy, lod.spineWidth);
    const probe = new Mesh(geometry, [t.ends[0], t.ends[1], t.cover, t.back, t.spine, t.ends[2]]);
    probe.castShadow = probe.receiveShadow = true;
    void gl
      .compileAsync(probe, camera, scene)
      .catch(() => {})
      .then(() => {
        t.dispose();
        if (live) setCompiled(true);
      });
    return () => {
      live = false;
    };
  }, [compiled, sample, anisotropy, lod, geometry, gl, camera, scene]);

  // Clearing (not discarding) the cache lets StrictMode's remount re-pick with fresh textures.
  useEffect(
    () => () => {
      cache.clear();
      pickedKey.current = '';
      setNear([]);
    },
    [cache],
  );

  const createFor = useCallback(
    (book: StackBook, index: number): BookTextures => {
      const url = book.coverUrl;
      const loaded = url ? covers.get(url) : null;
      if (loaded) latest.current.setCoverColour(book.id, loaded.colour);
      const t = createTextures(book, latest.current.colourOf(book.id), anisotropy, lod.spineWidth, loaded?.bitmap ?? null);
      cache.set(book.id, t);
      uploadTextures(t, (map) => gl.initTexture(map));
      if (url && !loaded) {
        void covers.load(url, true).then((c) => {
          if (c && !t.disposed) jobs.mark(index, COVER);
        });
      }
      return t;
    },
    [anisotropy, cache, covers, gl, jobs, lod],
  );

  const runJob = useCallback(
    (index: number, mask: number) => {
      const book = books[index];
      const t = book ? cache.get(book.id) : undefined;
      if (!t || t.disposed) return;
      const { colourOf: colour, setCoverColour: setColour } = latest.current;
      if (mask & COVER) {
        const drawn = applyCover(t, book, covers, (hex) => {
          setColour(book.id, hex);
          return colour(book.id);
        });
        if (!drawn && book.coverUrl) {
          // Evicted before its turn: load it again (from the HTTP cache).
          void covers.load(book.coverUrl, true).then((c) => c && jobs.mark(index, COVER));
        }
      }
      if (mask & SPINE) repaintSpine(book, t, colour(book.id));
      uploadTextures(t, (map) => gl.initTexture(map));
    },
    [books, cache, covers, gl, jobs],
  );

  useEffect(() => {
    jobs.clear();
    createQueue.current = [];
  }, [books, jobs]);

  // A colour-mode change recolours cached spines a few per frame rather than all at once.
  useEffect(() => {
    cache.forEach((t, id) => {
      const i = bookIndex.get(id);
      if (i !== undefined && t.colour !== colourOf(id)) jobs.mark(i, SPINE);
    });
  }, [cache, bookIndex, colourOf, jobs]);

  useEffect(() => {
    lastPick.current = -Infinity;
    pickedKey.current = '';
  }, [layout]);

  useFrame(() => {
    const now = performance.now();
    if (now - lastPick.current >= PICK_MS) {
      lastPick.current = now;
      const cam = camera.position;
      const inView = viewTest(camera);
      const candidates: NearCandidate[] = [];
      for (const book of books) {
        const p = layout.placements.get(book.id);
        if (!p) continue;
        const d2 = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
        candidates.push({ id: book.id, d2, onScreen: inView(p, d2) });
      }
      // Picked books without textures stay instanced until the frame budget builds them (nearest first).
      const next: Near[] = [];
      const missing: string[] = [];
      for (const id of pickNear(candidates, shownIds, lod.count)) {
        const tex = cache.get(id);
        if (tex) next.push({ book: books[bookIndex.get(id)!], tex });
        else missing.push(id);
      }
      createQueue.current = missing;
      const key = next.map((n) => n.book.id).sort().join('|');
      if (key !== pickedKey.current) {
        pickedKey.current = key;
        setNear(next);
      }
    }

    const start = performance.now();
    for (let job = jobs.take(); job; job = performance.now() - start < DETAIL_MS ? jobs.take() : null) runJob(job.index, job.mask);
    let created = 0;
    while (compiled && createQueue.current.length > 0 && performance.now() - start < DETAIL_MS) {
      const id = createQueue.current.shift()!;
      const i = bookIndex.get(id);
      if (i === undefined || cache.get(id)) continue;
      const url = books[i].coverUrl;
      // Its atlas cell already shows the real cover: stay instanced until the bitmap is back rather than flash a generated one.
      if (url && covers.evicted(url)) {
        void covers.load(url, true).then((c) => {
          if (c) lastPick.current = -Infinity;
        });
        continue;
      }
      createFor(books[i], i);
      created++;
    }
    if (created > 0) lastPick.current = Math.min(lastPick.current, now - PICK_MS + REPICK_MS);

    for (const [id, { mesh, book }] of meshes.current) {
      const pose = displayPoseOf(id);
      mesh.visible = pose !== null;
      if (!pose) continue;
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.y = pose.rotY;
      mesh.scale.set(book.dims.length, book.dims.thickness, book.dims.width);
    }
  });

  useLayoutEffect(() => {
    shownIds.clear();
    near.forEach((n) => {
      shownIds.add(n.book.id);
      setHidden(n.book.id, true);
    });
    return () => near.forEach((n) => setHidden(n.book.id, false));
  }, [near, setHidden, shownIds]);

  const register = useCallback((id: string, book: StackBook, mesh: Mesh | null) => {
    if (!mesh) return;
    mesh.raycast = visibleRaycast;
    meshes.current.set(id, { mesh, book });
    return () => {
      meshes.current.delete(id);
    };
  }, []);

  const pointer = useMemo(() => bookPointerHandlers(), []);

  return (
    <group name="detailed-books">
      {near.map(({ book, tex }) => (
        <mesh
          key={book.id}
          ref={(m) => register(book.id, book, m)}
          geometry={geometry}
          material={[tex.ends[0], tex.ends[1], tex.cover, tex.back, tex.spine, tex.ends[2]]}
          userData={{ bookId: book.id, tex }}
          visible={false}
          castShadow
          receiveShadow
          {...pointer}
        />
      ))}
    </group>
  );
}
