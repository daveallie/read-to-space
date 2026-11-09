'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace, type Intersection, type Raycaster } from 'three';
import type { StackBook } from '@/lib/domain/types';
import { bookPointerHandlers } from './bookPointer';
import { useBooks } from './InstancedBooks';
import { pickNear, viewTest, type NearCandidate } from './nearSet';
import { TextureCache } from './textureCache';
import { averageColour, COVER_H, COVER_W, drawCover, drawEnd, drawSpine, END_H, END_W, loadCover, SPINE_WIDTH, spineCanvasSize } from './textures';

const PICK_MS = 200;
const NEW_PER_PICK = 20;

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

export function createTextures(book: StackBook, colour: string, anisotropy: number, spineWidth: number): BookTextures {
  const size = spineCanvasSize(book, spineWidth);
  const spineCanvas = canvas(size.width, size.height);
  drawSpine(spineCanvas, book, colour);
  const coverCanvas = canvas(COVER_W, COVER_H);
  drawCover(coverCanvas, book, null);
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
export async function paintCover(t: BookTextures, book: StackBook): Promise<HTMLImageElement | null> {
  const img = await loadCover(book.coverUrl);
  if (!img || t.disposed) return null;
  const coverCanvas = t.cover.map?.image as HTMLCanvasElement | undefined;
  if (coverCanvas) drawCover(coverCanvas, book, img);
  if (t.cover.map) t.cover.map.needsUpdate = true;
  return img;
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
  const { books, bookIndex, layout, displayPoseOf, setHidden, colourOf, setCoverColour } = useBooks();
  const camera = useThree((s) => s.camera);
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

  useLayoutEffect(() => {
    latest.current = { colourOf, setCoverColour };
  }, [colourOf, setCoverColour]);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);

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
    (book: StackBook): BookTextures => {
      const t = createTextures(book, latest.current.colourOf(book.id), anisotropy, lod.spineWidth);
      cache.set(book.id, t);
      paintCover(t, book).then((img) => {
        if (!img) return;
        let avg: string;
        try {
          avg = averageColour(img);
        } catch {
          return; // tainted canvas: keep the palette colour
        }
        latest.current.setCoverColour(book.id, avg);
        repaintSpine(book, t, latest.current.colourOf(book.id));
      });
      return t;
    },
    [anisotropy, cache, lod],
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
      const inView = viewTest(camera);
      const candidates: NearCandidate[] = [];
      for (const book of books) {
        const p = layout.placements.get(book.id);
        if (!p) continue;
        const d2 = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
        candidates.push({ id: book.id, d2, onScreen: inView(p, d2) });
      }
      // Books past the per-tick creation budget stay instanced until a later tick builds their textures.
      let budget = NEW_PER_PICK;
      const next: Near[] = [];
      for (const id of pickNear(candidates, shownIds, lod.count)) {
        const book = books[bookIndex.get(id)!];
        let tex = cache.get(id);
        if (!tex && budget > 0) {
          budget--;
          tex = createFor(book);
        }
        if (tex) next.push({ book, tex });
      }
      const key = next.map((n) => n.book.id).sort().join('|');
      if (key !== pickedKey.current) {
        pickedKey.current = key;
        setNear(next);
      }
    }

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

  const pointer = useMemo(() => bookPointerHandlers((e) => (e.object.userData.bookId as string | undefined) ?? null), []);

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
