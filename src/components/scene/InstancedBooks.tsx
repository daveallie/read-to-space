'use client';

import { useFrame } from '@react-three/fiber';
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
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
import { seriesColours, type ColourMode } from '@/lib/domain/colour';
import type { Placement } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import { dropIn, moveTo, poseAt, type Tween } from './animation';
import { paletteColour } from './colours';
import type { SceneLayout } from './layout';

export interface BooksContextValue {
  books: StackBook[];
  bookIndex: Map<string, number>;
  layout: SceneLayout;
  meshRef: RefObject<InstancedMesh | null>;
  /** Resting placement in the current view; null when the book isn't in it. */
  targetFor(id: string): Placement | null;
  /** Current, possibly mid-animation, pose; null when the book isn't in the view. */
  poseOf(id: string): Placement | null;
  setHidden(id: string, hidden: boolean): void;
  colourOf(id: string): string;
}

export const BooksContext = createContext<BooksContextValue | null>(null);

export function useBooks(): BooksContextValue {
  const ctx = useContext(BooksContext);
  if (!ctx) throw new Error('useBooks must be used inside <InstancedBooks>');
  return ctx;
}

// BoxGeometry face order: +x, -x, +y (cover), -y (back), +z (spine), -z; the three page edges stay cream.
const EDGE_FACES = [1, 1, 0, 0, 0, 1];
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
  const poses = useRef(new Map<string, Placement>());
  const tweens = useRef(new Map<string, Tween>());
  const hidden = useRef(new Set<string>());
  const settled = useRef(false);

  const bookIndex = useMemo(() => new Map(books.map((b, i) => [b.id, i])), [books]);
  const series = useMemo(() => seriesColours(books), [books]);

  const shown = useCallback((id: string) => layout.placements.has(id) && !hidden.current.has(id), [layout]);

  const writeMatrix = useCallback(
    (mesh: InstancedMesh, i: number) => {
      const b = books[i];
      const pose = poses.current.get(b.id);
      if (!pose || !shown(b.id)) {
        mesh.setMatrixAt(i, ZERO);
        return;
      }
      _q.setFromAxisAngle(UP, pose.rotY);
      _m.compose(_p.set(pose.x, pose.y, pose.z), _q, _s.set(b.dims.length, b.dims.thickness, b.dims.width));
      mesh.setMatrixAt(i, _m);
    },
    [books, shown],
  );

  const touched = (mesh: InstancedMesh) => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
    mesh.boundingBox = null;
  };

  useLayoutEffect(() => {
    const now = performance.now();
    const ids = new Set(books.map((b) => b.id));
    for (const id of [...poses.current.keys()]) if (!ids.has(id)) poses.current.delete(id);
    tweens.current.clear();
    for (const b of books) {
      const to = layout.placements.get(b.id);
      if (!to) continue;
      const index = layout.stackIndex.get(b.id) ?? 0;
      const from = poses.current.get(b.id);
      const t = from ? moveTo(from, to, index, now) : dropIn(to, index, now);
      tweens.current.set(b.id, t);
      poses.current.set(b.id, t.from);
    }
    settled.current = false;
    const mesh = meshRef.current;
    if (!mesh) return;
    books.forEach((_, i) => writeMatrix(mesh, i));
    touched(mesh);
  }, [books, layout, writeMatrix]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    books.forEach((b, i) => mesh.setColorAt(i, _c.set(paletteColour(b, colourMode, series))));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [books, colourMode, series]);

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
    if (tweens.current.size === 0) {
      if (!settled.current) {
        settled.current = true;
        mesh?.computeBoundingSphere();
        onSettled?.();
      }
      return;
    }
    const now = performance.now();
    for (const [id, t] of tweens.current) {
      const { pose, done } = poseAt(t, now);
      poses.current.set(id, pose);
      if (done) tweens.current.delete(id);
      const i = bookIndex.get(id);
      if (mesh && i !== undefined) writeMatrix(mesh, i);
    }
    if (mesh) touched(mesh);
  });

  const value = useMemo<BooksContextValue>(
    () => ({
      books,
      bookIndex,
      layout,
      meshRef,
      targetFor: (id) => layout.placements.get(id) ?? null,
      poseOf: (id) => (layout.placements.has(id) ? (poses.current.get(id) ?? null) : null),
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
        return i === undefined ? '#ffffff' : paletteColour(books[i], colourMode, series);
      },
    }),
    [books, bookIndex, layout, writeMatrix, colourMode, series],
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
        />
      )}
      {children}
    </BooksContext.Provider>
  );
}
