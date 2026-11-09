'use client';

import { useFrame } from '@react-three/fiber';
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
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
import { bookPointerHandlers } from './bookPointer';
import { paletteColour } from './colours';
import type { SceneLayout } from './layout';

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
  return g;
}

function bookMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.6 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(vColor.rgb, vec3(${EDGE.r.toFixed(4)}, ${EDGE.g.toFixed(4)}, ${EDGE.b.toFixed(4)}), aEdge);\n#endif`,
      );
  };
  m.customProgramCacheKey = () => 'book-edges';
  return m;
}

const HOVER_SLIDE = 0.045;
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
  const material = useMemo(() => bookMaterial(), []);
  const [motion] = useState(() => new StackMotion());
  const { poses, tweens } = motion;
  const hidden = useRef(new Set<string>());
  const poppedOut = useRef<string | null>(null);
  const pulls = useRef(new Map<string, number>());
  const settled = useRef(false);

  const bookIndex = useMemo(() => new Map(books.map((b, i) => [b.id, i])), [books]);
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

  const pointer = useMemo(
    () => bookPointerHandlers((e) => (e.instanceId === undefined ? null : (books[e.instanceId]?.id ?? null))),
    [books],
  );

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
      setCoverColour(id, hex) {
        const i = bookIndex.get(id);
        if (i === undefined) return;
        const bookId = books[i].bookId;
        coverColours.current.set(bookId, hex);
        const mesh = meshRef.current;
        if (!mesh || colourMode !== 'cover') return;
        books.forEach((b, j) => b.bookId === bookId && mesh.setColorAt(j, _c.set(hex)));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
    }),
    [books, bookIndex, layout, poses, writeMatrix, colourFor, colourMode],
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
          {...pointer}
        />
      )}
      {children}
    </BooksContext.Provider>
  );
}
