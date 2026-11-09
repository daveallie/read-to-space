'use client';

import { useEffect, useMemo } from 'react';
import { BufferGeometry, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import type { Today } from '@/lib/domain/dates';
import { sameDateHeight, type View } from '@/lib/domain/stacks';
import type { StackBook } from '@/lib/domain/types';
import type { SceneLayout } from './layout';

const HALF_WIDTH = 0.16;

export function SameDateMarkers({ layout, books, view, today }: { layout: SceneLayout; books: StackBook[]; view: View; today: Today }) {
  const line = useMemo(() => {
    if (view.kind !== 'years') return null;
    const pts: Vector3[] = [];
    for (const st of layout.stacks) {
      const year = Number(st.key);
      if (year >= today.year) continue;
      const y = sameDateHeight(books, year, today);
      pts.push(new Vector3(st.x - HALF_WIDTH, y, 0.12), new Vector3(st.x + HALF_WIDTH, y, 0.12));
    }
    if (pts.length === 0) return null;
    const mat = new LineBasicMaterial({ color: 0xf4a261, depthTest: false });
    const l = new LineSegments(new BufferGeometry().setFromPoints(pts), mat);
    l.renderOrder = 10;
    return l;
  }, [layout, books, view, today]);

  useEffect(
    () => () => {
      line?.geometry.dispose();
      (line?.material as LineBasicMaterial | undefined)?.dispose();
    },
    [line],
  );

  return line ? <primitive object={line} /> : null;
}
