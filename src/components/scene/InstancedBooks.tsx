'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type Intersection,
  type Raycaster,
} from 'three';
import { useUI } from '@/lib/client/store';
import { seriesColours, type ColourMode } from '@/lib/domain/colour';
import type { Placement } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import { poseAt, StackMotion } from './animation';
import { COARSE_ATLAS, DESKTOP_ATLAS, planAtlas } from './atlasLayout';
import { atlasAttributes, atlasUniforms, BookAtlas, FACE_KIND, patchAtlasShader, sameAtlasContent, type AtlasUniforms } from './bookAtlas';
import { bookPointerHandlers } from './bookPointer';
import { CoverStore } from './coverStore';
import { useHoverFollowsCamera } from './hoverFollowsCamera';
import { paletteColour } from './colours';
import type { SceneLayout } from './layout';
import { viewTest } from './nearSet';
import { paintRank } from './paintQueue';
import { exposeTestHooks } from './testHooks';
import { SPINE_WIDTH } from './textures';

export interface BooksContextValue {
  books: StackBook[];
  bookIndex: Map<string, number>;
  layout: SceneLayout;
  meshRef: RefObject<InstancedMesh | null>;
  /** Resting placement in the current view; null when the book isn't in it. */
  targetFor(id: string): Readonly<Placement> | null;
  /** Current, possibly mid-animation, pose; null when the book isn't in the view. */
  poseOf(id: string): Readonly<Placement> | null;
  setHidden(id: string, hidden: boolean): void;
  /** Pose as drawn: includes the hover slide-out; null when not in view or popped out. */
  displayPoseOf(id: string): Readonly<Placement> | null;
  /** Hides the popped-out book's resting copy (instanced and detailed) until it is put back. */
  setPoppedOut(id: string | null): void;
  /** Palette colour for the current mode; in cover mode, the loaded cover's average colour once known. */
  colourOf(id: string): string;
  /** Records a loaded cover's average colour so far (instanced) copies of that book match near ones. */
  setCoverColour(id: string, hex: string): void;
  /** The one cover loader the atlas, detailed and popped books share. */
  covers: CoverStore;
}

export const BooksContext = createContext<BooksContextValue | null>(null);

export function useBooks(): BooksContextValue {
  const ctx = useContext(BooksContext);
  if (!ctx) throw new Error('useBooks must be used inside <InstancedBooks>');
  return ctx;
}

// BoxGeometry face order: +x, -x, +y (cover), -y (back), +z (spine), -z; the three page edges lean cream, keeping a hint of the cover colour.
const EDGE_FACES = [0.8, 0.8, 0, 0, 0, 0.8];
const EDGE = new Color('#f1e8d4');

function bookGeometry(): BoxGeometry {
  const g = new BoxGeometry(1, 1, 1);
  g.setAttribute('aEdge', new Float32BufferAttribute(EDGE_FACES.flatMap((e) => [e, e, e, e]), 1));
  g.setAttribute('aFace', new Float32BufferAttribute(FACE_KIND.flatMap((k) => [k, k, k, k]), 1));
  g.setAttribute('aBookUv', g.getAttribute('uv'));
  return g;
}

function bookMaterial(atlas: AtlasUniforms): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.6 });
  m.onBeforeCompile = (shader) => {
    patchAtlasShader(shader, atlas);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(vColor.rgb, vec3(${EDGE.r.toFixed(4)}, ${EDGE.g.toFixed(4)}, ${EDGE.b.toFixed(4)}), aEdge);\n#endif`,
      );
  };
  m.customProgramCacheKey = () => 'book-atlas';
  return m;
}

const HOVER_SLIDE = 0.045;
const RANK_MS = 200;
const PAINT_MS = 4;
const PULL_EASE = 0.2;

const copy = (p: Placement | undefined): Readonly<Placement> | null => (p ? { ...p } : null);

const ZERO = new Matrix4().makeScale(0, 0, 0);
const UP = new Vector3(0, 1, 0);
const _m = new Matrix4();
const _p = new Vector3();
const _q = new Quaternion();
const _s = new Vector3();
const _c = new Color();

interface Props {
  books: StackBook[];
  layout: SceneLayout;
  colourMode: ColourMode;
  onSettled?(): void;
  children?: ReactNode;
}

export function InstancedBooks({ books, layout, colourMode, onSettled, children }: Props) {
  const meshRef = useRef<InstancedMesh | null>(null);
  const geometry = useMemo(() => bookGeometry(), []);
  const [uniforms] = useState(atlasUniforms);
  const material = useMemo(() => bookMaterial(uniforms), [uniforms]);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const [coarse] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  // Bitmaps are only needed while a texture is drawn; an evicted one reloads from the HTTP cache.
  const [covers] = useState(() => new CoverStore(coarse ? 60 : 120));
  const atlasRef = useRef<BookAtlas | null>(null);
  const lastRank = useRef(-Infinity);
  const [motion] = useState(() => new StackMotion());
  const { poses, tweens } = motion;
  const hidden = useRef(new Set<string>());
  const poppedOut = useRef<string | null>(null);
  const pulls = useRef(new Map<string, number>());
  const settled = useRef(false);

  const bookIndex = useMemo(() => new Map(books.map((b, i) => [b.id, i])), [books]);
  const byBookId = useMemo(() => {
    const m = new Map<number, number[]>();
    books.forEach((b, i) => m.set(b.bookId, [...(m.get(b.bookId) ?? []), i]));
    return m;
  }, [books]);
  // A refetched library with the same content keeps its painted atlas.
  const [atlasBooks, setAtlasBooks] = useState(books);
  if (atlasBooks !== books && !sameAtlasContent(atlasBooks, books)) setAtlasBooks(books);
  const series = useMemo(() => seriesColours(books), [books]);
  const coverColours = useRef(new Map<number, string>());
  const colourFor = useCallback(
    (b: StackBook) => (colourMode === 'cover' && coverColours.current.get(b.bookId)) || paletteColour(b, colourMode, series),
    [colourMode, series],
  );

  const shown = useCallback(
    (id: string) => layout.placements.has(id) && !hidden.current.has(id) && poppedOut.current !== id,
    [layout],
  );

  const writeMatrix = useCallback(
    (mesh: InstancedMesh, i: number) => {
      const b = books[i];
      const pose = poses.get(b.id);
      if (!pose || !shown(b.id)) {
        mesh.setMatrixAt(i, ZERO);
        return;
      }
      _q.setFromAxisAngle(UP, pose.rotY);
      _m.compose(_p.set(pose.x, pose.y, pose.z + (pulls.current.get(b.id) ?? 0) * HOVER_SLIDE), _q, _s.set(b.dims.length, b.dims.thickness, b.dims.width));
      mesh.setMatrixAt(i, _m);
    },
    [books, poses, shown],
  );

  const touched = (mesh: InstancedMesh) => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
    mesh.boundingBox = null;
  };

  useLayoutEffect(() => {
    if (motion.apply(books.map((b) => b.id), layout, performance.now())) settled.current = false;
    const mesh = meshRef.current;
    if (!mesh) return;
    books.forEach((_, i) => writeMatrix(mesh, i));
    touched(mesh);
  }, [books, layout, motion, writeMatrix]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    books.forEach((b, i) => mesh.setColorAt(i, _c.set(colourFor(b))));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [books, colourFor]);

  const latestColour = useRef(colourFor);
  useLayoutEffect(() => {
    latestColour.current = colourFor;
    atlasRef.current?.refreshSpines();
  }, [colourFor]);

  const applyCoverColour = useCallback(
    (id: string, hex: string) => {
      const i = bookIndex.get(id);
      if (i === undefined) return;
      const bookId = books[i].bookId;
      if (coverColours.current.get(bookId) === hex) return;
      coverColours.current.set(bookId, hex);
      if (colourMode !== 'cover') return;
      const mesh = meshRef.current;
      for (const j of byBookId.get(bookId) ?? []) {
        mesh?.setColorAt(j, _c.set(hex));
        atlasRef.current?.refreshSpine(j);
      }
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    [books, bookIndex, byBookId, colourMode],
  );
  const latestCoverColour = useRef(applyCoverColour);
  const latestBooks = useRef(books);
  useLayoutEffect(() => {
    latestCoverColour.current = applyCoverColour;
    latestBooks.current = books;
  }, [applyCoverColour, books]);

  const atlasLayout = useMemo(() => {
    const plan = planAtlas(atlasBooks.length, coarse ? COARSE_ATLAS : DESKTOP_ATLAS);
    return { plan, attributes: atlasAttributes(plan, atlasBooks.length) };
  }, [atlasBooks.length, coarse]);

  useLayoutEffect(() => {
    const { spineRect, coverRect, page, spineBand } = atlasLayout.attributes;
    geometry.setAttribute('aSpineRect', spineRect);
    geometry.setAttribute('aCoverRect', coverRect);
    geometry.setAttribute('aAtlasPage', page);
    geometry.setAttribute('aSpineBand', spineBand);
  }, [geometry, atlasLayout]);

  // A layout effect, so no frame draws new books with the previous library's cells.
  useLayoutEffect(() => {
    const atlas = new BookAtlas({
      renderer: gl,
      books: atlasBooks,
      ...atlasLayout,
      detailSpineWidth: coarse ? SPINE_WIDTH / 2 : SPINE_WIDTH,
      covers,
      colourOf: (i) => latestColour.current(latestBooks.current[i]),
      onCoverColour: (i, hex) => latestCoverColour.current(latestBooks.current[i].id, hex),
    });
    atlas.bind(uniforms);
    atlasRef.current = atlas;
    lastRank.current = -Infinity;
    exposeTestHooks({ atlasStatus: () => atlas.status() });
    const restored = () => atlas.contextRestored();
    gl.domElement.addEventListener('webglcontextrestored', restored);
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      atlas.dispose();
      atlasRef.current = null;
      uniforms.uSpineAtlas.value = null;
      uniforms.uCoverAtlas.value = null;
    };
  }, [gl, atlasBooks, atlasLayout, coarse, uniforms, covers]);

  // Clearing (not discarding) lets StrictMode's remount keep using the store.
  useEffect(() => () => covers.clear(), [covers]);

  useEffect(() => {
    const timer = setInterval(() => covers.trim(), 15_000);
    return () => clearInterval(timer);
  }, [covers]);

  useEffect(() => {
    lastRank.current = -Infinity;
  }, [layout]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    // Zero-scale (hidden) instances invert to a degenerate ray and can report bogus hits.
    mesh.raycast = function (raycaster: Raycaster, out: Intersection[]) {
      const hits: Intersection[] = [];
      InstancedMesh.prototype.raycast.call(this, raycaster, hits);
      for (const h of hits) if (h.instanceId !== undefined && shown(books[h.instanceId].id)) out.push(h);
    };
  }, [books, shown]);

  useFrame(() => {
    const atlas = atlasRef.current;
    if (atlas && atlas.queue.size > 0) {
      const now = performance.now();
      if (now - lastRank.current >= RANK_MS) {
        lastRank.current = now;
        const inView = viewTest(camera);
        const cam = camera.position;
        atlas.queue.prioritise((i) => {
          const p = layout.placements.get(books[i].id);
          if (!p) return paintRank(null, 0);
          const d2 = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
          return paintRank(inView(p, d2), d2);
        });
      }
    }
    atlas?.paint(PAINT_MS);

    const mesh = meshRef.current;
    const { hoveredId, poppedId } = useUI.getState();
    const pulled = poppedId ? null : hoveredId;
    if (pulled && !pulls.current.has(pulled)) pulls.current.set(pulled, 0);
    for (const [id, p] of pulls.current) {
      const target = id === pulled ? 1 : 0;
      const next = Math.abs(target - p) < 0.001 ? target : p + (target - p) * PULL_EASE;
      if (next === 0) pulls.current.delete(id);
      else pulls.current.set(id, next);
      const i = bookIndex.get(id);
      if (mesh && i !== undefined && next !== p) {
        writeMatrix(mesh, i);
        touched(mesh);
      }
    }
    if (tweens.size === 0) {
      if (!settled.current) {
        settled.current = true;
        mesh?.computeBoundingSphere();
        onSettled?.();
      }
      return;
    }
    const now = performance.now();
    for (const [id, t] of tweens) {
      const { pose, done } = poseAt(t, now);
      poses.set(id, pose);
      if (done) tweens.delete(id);
      const i = bookIndex.get(id);
      if (mesh && i !== undefined) writeMatrix(mesh, i);
    }
    if (mesh) touched(mesh);
  });

  const pointer = useMemo(() => bookPointerHandlers(), []);
  const userData = useMemo(() => ({ bookIds: books.map((b) => b.id) }), [books]);
  useHoverFollowsCamera();

  const value = useMemo<BooksContextValue>(
    () => ({
      books,
      bookIndex,
      layout,
      meshRef,
      targetFor: (id) => copy(layout.placements.get(id)),
      poseOf: (id) => (layout.placements.has(id) ? copy(poses.get(id)) : null),
      displayPoseOf(id) {
        const pose = layout.placements.has(id) && poppedOut.current !== id ? poses.get(id) : undefined;
        return pose ? { ...pose, z: pose.z + (pulls.current.get(id) ?? 0) * HOVER_SLIDE } : null;
      },
      setPoppedOut(id) {
        const prev = poppedOut.current;
        poppedOut.current = id;
        const mesh = meshRef.current;
        if (!mesh) return;
        for (const x of [prev, id]) {
          const i = x === null ? undefined : bookIndex.get(x);
          if (i !== undefined) writeMatrix(mesh, i);
        }
        touched(mesh);
      },
      setHidden(id, h) {
        if (h) hidden.current.add(id);
        else hidden.current.delete(id);
        const mesh = meshRef.current;
        const i = bookIndex.get(id);
        if (!mesh || i === undefined) return;
        writeMatrix(mesh, i);
        touched(mesh);
      },
      colourOf: (id) => {
        const i = bookIndex.get(id);
        return i === undefined ? '#ffffff' : colourFor(books[i]);
      },
      setCoverColour: applyCoverColour,
      covers,
    }),
    [books, bookIndex, layout, poses, writeMatrix, colourFor, applyCoverColour, covers],
  );

  return (
    <BooksContext.Provider value={value}>
      {books.length > 0 && (
        <instancedMesh
          key={books.length}
          ref={meshRef}
          args={[geometry, material, books.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
          userData={userData}
          {...pointer}
        />
      )}
      {children}
    </BooksContext.Provider>
  );
}
