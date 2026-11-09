import { ShapeGeometry } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import type { Checkpoint } from '@/lib/domain/checkpoints';

export interface Silhouette {
  /** 1 unit tall, base on y = 0, left edge on x = 0. */
  geometry: ShapeGeometry;
  /** Width ÷ height. */
  aspect: number;
}

const cache = new Map<string, Silhouette>();

export function silhouette(cp: Checkpoint): Silhouette {
  const hit = cache.get(cp.id);
  if (hit) return hit;
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${cp.silhouette}"/></svg>`);
  const geometry = new ShapeGeometry(svg.paths.flatMap((p) => p.toShapes()), 12);
  geometry.scale(1, -1, 1);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const h = max.y - min.y;
  const aspect = (max.x - min.x) / h;
  geometry.translate(-min.x, -min.y, 0).scale(1 / h, 1 / h, 1);
  geometry.computeBoundingBox();
  const s = { geometry, aspect };
  cache.set(cp.id, s);
  return s;
}
