import {
  DataArrayTexture,
  DataTexture,
  InstancedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import type { StackBook } from '@/lib/domain/types';
import { cellRect, type AtlasPlan, type SheetLayout } from './atlasLayout';
import { COVER, PaintQueue, SPINE } from './paintQueue';
import { coverSrc } from '@/lib/hardcover/coverHosts';
import { averageColour, drawCover, drawSpine, spineBand, spineLayoutHeight } from './textures';

const MAX_COVER_LOADS = 6;
const MAX_CELLS_PER_FRAME = 64;

export interface AtlasAttributes {
  /** Content rect (u, v, du, dv) of each instance's spine and cover cells. */
  spineRect: InstancedBufferAttribute;
  coverRect: InstancedBufferAttribute;
  /** Atlas page (layer) of each instance's painted spine and cover; -1 until painted. */
  page: InstancedBufferAttribute;
  /** Top and bottom (0 = top edge) of the spine strip the spine cell holds; the face beyond it repeats the strip's edge rows. */
  spineBand: InstancedBufferAttribute;
}

export function atlasAttributes(plan: AtlasPlan, count: number): AtlasAttributes {
  const rects = (s: SheetLayout) => {
    const a = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const r = cellRect(s, i);
      a.set([r.u, r.v, r.du, r.dv], i * 4);
    }
    return new InstancedBufferAttribute(a, 4);
  };
  const band = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) band[i * 2 + 1] = 1;
  return {
    spineRect: rects(plan.spine),
    coverRect: rects(plan.cover),
    page: new InstancedBufferAttribute(new Float32Array(count * 2).fill(-1), 2),
    spineBand: new InstancedBufferAttribute(band, 2),
  };
}

export interface AtlasUniforms {
  uSpineAtlas: { value: DataArrayTexture | null };
  uCoverAtlas: { value: DataArrayTexture | null };
  uSpineSize: { value: Vector2 };
  uCoverSize: { value: Vector2 };
  /** Mip level range over which a cell fades to the instance colour, before neighbouring cells bleed in. */
  uSpineFade: { value: Vector2 };
  uCoverFade: { value: Vector2 };
}

export function atlasUniforms(): AtlasUniforms {
  return {
    uSpineAtlas: { value: null },
    uCoverAtlas: { value: null },
    uSpineSize: { value: new Vector2(1, 1) },
    uCoverSize: { value: new Vector2(1, 1) },
    uSpineFade: { value: new Vector2(98, 99) },
    uCoverFade: { value: new Vector2(98, 99) },
  };
}

/** BoxGeometry face order is +x, -x, +y, -y, +z, -z: the spine is +z and the cover +y. */
export const FACE_KIND = [0, 0, 2, 0, 1, 0];

/** Samples the spine atlas on +z and the cover atlas on +y for painted instances; everything else keeps the instance colour. */
export function patchAtlasShader(shader: WebGLProgramParametersWithUniforms, uniforms: AtlasUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
attribute float aFace;
attribute vec2 aBookUv;
attribute vec4 aSpineRect;
attribute vec4 aCoverRect;
attribute vec2 aAtlasPage;
attribute vec2 aSpineBand;
varying vec2 vAtlasCell;
varying vec4 vAtlasRect;
varying float vAtlasLayer;
varying float vAtlasKind;`,
    )
    .replace(
      '#include <color_vertex>',
      `#include <color_vertex>
vAtlasKind = 0.0;
vAtlasCell = vec2(aBookUv.x, 1.0 - aBookUv.y);
vAtlasRect = vec4(0.0);
vAtlasLayer = 0.0;
if (aFace > 0.5 && aFace < 1.5 && aAtlasPage.x >= 0.0) {
  vAtlasKind = 1.0;
  vAtlasCell.y = (vAtlasCell.y - aSpineBand.x) / (aSpineBand.y - aSpineBand.x);
  vAtlasRect = aSpineRect;
  vAtlasLayer = aAtlasPage.x;
} else if (aFace > 1.5 && aAtlasPage.y >= 0.0) {
  vAtlasKind = 2.0;
  vAtlasRect = aCoverRect;
  vAtlasLayer = aAtlasPage.y;
}`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
uniform sampler2DArray uSpineAtlas;
uniform sampler2DArray uCoverAtlas;
uniform vec2 uSpineSize;
uniform vec2 uCoverSize;
uniform vec2 uSpineFade;
uniform vec2 uCoverFade;
varying vec2 vAtlasCell;
varying vec4 vAtlasRect;
varying float vAtlasLayer;
varying float vAtlasKind;`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
vec2 atlasUv = vAtlasRect.xy + vAtlasCell * vAtlasRect.zw;
vec2 atlasDx = dFdx(atlasUv);
vec2 atlasDy = dFdy(atlasUv);
if (vAtlasKind > 0.5) {
  bool isCover = vAtlasKind > 1.5;
  vec2 size = isCover ? uCoverSize : uSpineSize;
  vec2 fade = isCover ? uCoverFade : uSpineFade;
  vec2 dx = atlasDx * size;
  vec2 dy = atlasDy * size;
  // Only the levels each cell uploads itself exist; fade.y is the last of them.
  float lod = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0, fade.y);
  // Keep the filter footprint (half a texel of this mip level) inside the cell so neighbouring cells never bleed in.
  vec2 inset = min(0.5 * exp2(lod) / size, 0.5 * vAtlasRect.zw);
  vec3 uv = vec3(vAtlasRect.xy + clamp(vAtlasCell * vAtlasRect.zw, inset, vAtlasRect.zw - inset), vAtlasLayer);
  vec4 cell = isCover ? textureLod(uCoverAtlas, uv, lod) : textureLod(uSpineAtlas, uv, lod);
  diffuseColor.rgb = mix(cell.rgb, diffuseColor.rgb, smoothstep(fade.x, fade.y, lod));
}`,
    );
}

interface Level {
  canvas: HTMLCanvasElement;
  staging: DataTexture;
}

interface Sheet {
  layout: SheetLayout;
  texture: DataArrayTexture;
  /** A cell's content is drawn here (optionally supersampled), then scaled into level 0 with its edges smeared into the gutter. */
  content: HTMLCanvasElement;
  /** The slot at each mip level the cell uploads itself, halving from the full slot. */
  levels: Level[];
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Covers are drawn rotated, which Chrome resamples poorly; drawing larger and then downscaling unrotated keeps them smooth.
const COVER_SUPERSAMPLE = 4;

/** Mip levels a slot can fill on its own: while halving keeps every slot whole and aligned. */
export function cellMipLevels(slotW: number, slotH: number): number {
  let n = 1;
  while (slotW % 2 ** n === 0 && slotH % 2 ** n === 0) n++;
  return n;
}

// Software-backed canvases: cells are read back with getImageData (uploading a canvas to an array texture is very slow), and GPU canvases stall on readback.
function softCanvas(w: number, h: number): HTMLCanvasElement {
  const c = canvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) g.imageSmoothingQuality = 'high';
  return c;
}

function makeSheet(layout: SheetLayout, supersample = 1): Sheet {
  const t = new DataArrayTexture(null, layout.width, layout.height, layout.pages);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  // Allocates the full mip chain; each cell uploads its own levels, so the whole array is never regenerated.
  t.generateMipmaps = true;
  t.mipmapsAutoUpdate = false;
  t.source.dataReady = false;
  t.needsUpdate = true;
  const levels = Array.from({ length: cellMipLevels(layout.slotW, layout.slotH) }, (_, k): Level => {
    const w = layout.slotW >> k;
    const h = layout.slotH >> k;
    return { canvas: softCanvas(w, h), staging: new DataTexture(new Uint8Array(w * h * 4), w, h) };
  });
  const content = softCanvas((layout.slotW - 2 * layout.gutter) * supersample, (layout.slotH - 2 * layout.gutter) * supersample);
  return { layout, texture: t, content, levels };
}

/** Mip range over which cells fade to the instance colour, ending at the last level cells upload. */
function fadeRange(s: Sheet): Vector2 {
  const last = s.levels.length - 1;
  return new Vector2(Math.max(0, last - 2), last);
}

export interface AtlasStatus {
  total: number;
  /** Instances whose spine and cover cells are both painted and visible. */
  painted: number;
  pending: number;
  pages: number;
  scale: number;
  /** Estimated GPU bytes for both atlases, mipmaps included. */
  bytes: number;
  /** Time from creation (or the last context restore) until every cell was first painted; null while filling. */
  fillMs: number | null;
  covers: { requested: number; loaded: number; failed: number; inFlight: number; lastDoneMs: number | null };
  contextResets: number;
}

export interface BookAtlasOptions {
  renderer: WebGLRenderer;
  books: StackBook[];
  plan: AtlasPlan;
  attributes: AtlasAttributes;
  /** Width of the detailed spine canvas, so atlas spines lay out their text exactly as the detailed ones do. */
  detailSpineWidth: number;
  colourOf(index: number): string;
  onCoverColour(index: number, hex: string): void;
}

/** Whether two libraries would paint identical atlas cells, index for index. */
export function sameAtlasContent(a: readonly StackBook[], b: readonly StackBook[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => {
    const y = b[i];
    return (
      x.id === y.id &&
      x.title === y.title &&
      x.author === y.author &&
      x.coverUrl === y.coverUrl &&
      x.dims.thickness === y.dims.thickness &&
      x.dims.length === y.dims.length
    );
  });
}

interface LoadedCover {
  bitmap: ImageBitmap;
  colour: string;
  /** Cells still to paint from this bitmap; it is closed after the last one. */
  remaining: number;
}

/** Fetches and decodes a cover off the main thread, downscaled to the size the atlas draws it at. */
async function loadCoverBitmap(url: string, width: number, height: number): Promise<ImageBitmap | null> {
  const src = coverSrc(url);
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob(), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  } catch {
    return null;
  }
}

const _pos = new Vector3();

/** Low-resolution spines and covers for every book, painted progressively into two texture arrays. */
export class BookAtlas {
  readonly queue = new PaintQueue();
  private spine: Sheet;
  private cover: Sheet;
  private spineColours: (string | null)[];
  private spineViews: { height: number; band: number }[];
  private byUrl = new Map<string, number[]>();
  private covers = new Map<string, LoadedCover>();
  private requested = new Set<string>();
  private loadQueue: string[] = [];
  private loading = 0;
  private coverStats = { loaded: 0, failed: 0, lastDoneMs: null as number | null };
  private startedAt = performance.now();
  private fillMs: number | null = null;
  private contextResets = 0;
  private generation = 0;
  private disposed = false;

  constructor(private o: BookAtlasOptions) {
    this.spine = makeSheet(o.plan.spine);
    this.cover = makeSheet(o.plan.cover, COVER_SUPERSAMPLE);
    this.spineColours = o.books.map(() => null);
    this.spineViews = o.books.map((b) => {
      const height = spineLayoutHeight(b, o.detailSpineWidth);
      return { height, band: spineBand(height) };
    });
    const band = o.attributes.spineBand.array;
    this.spineViews.forEach(({ height, band: h }, i) => {
      band[i * 2] = (height - h) / 2 / height;
      band[i * 2 + 1] = 1 - band[i * 2];
    });
    o.attributes.spineBand.needsUpdate = true;
    o.books.forEach((b, i) => {
      if (b.coverUrl) this.byUrl.set(b.coverUrl, [...(this.byUrl.get(b.coverUrl) ?? []), i]);
    });
    this.refill();
  }

  bind(u: AtlasUniforms): void {
    u.uSpineAtlas.value = this.spine.texture;
    u.uCoverAtlas.value = this.cover.texture;
    u.uSpineSize.value.set(this.spine.layout.width, this.spine.layout.height);
    u.uCoverSize.value.set(this.cover.layout.width, this.cover.layout.height);
    u.uSpineFade.value.copy(fadeRange(this.spine));
    u.uCoverFade.value.copy(fadeRange(this.cover));
  }

  /** After a WebGL context restore the arrays come back empty: show plain colours and paint everything again. */
  contextRestored(): void {
    this.contextResets++;
    this.refill();
  }

  /** Queues spines whose painted background no longer matches the book's colour. */
  refreshSpine(index: number): void {
    const painted = this.spineColours[index];
    if (painted !== null && painted !== this.o.colourOf(index)) this.queue.mark(index, SPINE);
  }

  refreshSpines(): void {
    for (let i = 0; i < this.spineColours.length; i++) this.refreshSpine(i);
  }

  /** Paints queued cells, mip levels included, until the time budget runs out; returns how many books were painted. */
  paint(budgetMs: number): number {
    const start = performance.now();
    let n = 0;
    while (n < MAX_CELLS_PER_FRAME && performance.now() - start < budgetMs) {
      const job = this.queue.take();
      if (!job) break;
      if (job.mask & SPINE) this.paintSpine(job.index);
      if (job.mask & COVER) this.paintCover(job.index);
      n++;
    }
    if (n > 0) this.o.attributes.page.needsUpdate = true;
    if (this.queue.size === 0 && this.fillMs === null) this.fillMs = performance.now() - this.startedAt;
    return n;
  }

  status(): AtlasStatus {
    const page = this.o.attributes.page.array;
    let painted = 0;
    for (let i = 0; i < page.length; i += 2) if (page[i] >= 0 && page[i + 1] >= 0) painted++;
    return {
      total: this.o.books.length,
      painted,
      pending: this.queue.size,
      pages: this.spine.layout.pages + this.cover.layout.pages,
      scale: this.o.plan.scale,
      bytes: this.o.plan.bytes,
      fillMs: this.fillMs,
      covers: { requested: this.requested.size, ...this.coverStats, inFlight: this.loading },
      contextResets: this.contextResets,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.queue.clear();
    this.dropCovers();
    this.o.attributes.page.array.fill(-1);
    this.o.attributes.page.needsUpdate = true;
    for (const s of [this.spine, this.cover]) {
      s.texture.dispose();
      s.levels.forEach((l) => l.staging.dispose());
    }
  }

  private refill(): void {
    this.generation++;
    this.dropCovers();
    this.requested.clear();
    this.loadQueue = [];
    this.spineColours.fill(null);
    this.queue.clear();
    this.o.books.forEach((_, i) => this.queue.mark(i, SPINE | COVER));
    this.o.attributes.page.array.fill(-1);
    this.o.attributes.page.needsUpdate = true;
    this.startedAt = performance.now();
    this.fillMs = null;
  }

  private dropCovers(): void {
    for (const c of this.covers.values()) c.bitmap.close();
    this.covers.clear();
  }

  private paintSpine(i: number): void {
    const book = this.o.books[i];
    const colour = this.o.colourOf(i);
    drawSpine(this.spine.content, book, colour, this.spineViews[i]);
    this.upload(this.spine, i, 0);
    this.spineColours[i] = colour;
  }

  private paintCover(i: number): void {
    const book = this.o.books[i];
    const url = book.coverUrl;
    const loaded = url ? this.covers.get(url) : undefined;
    drawCover(this.cover.content, book, loaded?.bitmap ?? null);
    this.upload(this.cover, i, 1);
    if (loaded && url) {
      this.o.onCoverColour(i, loaded.colour);
      if (--loaded.remaining === 0) {
        loaded.bitmap.close();
        this.covers.delete(url);
      }
    } else if (url) this.requestCover(url);
  }

  private upload(s: Sheet, i: number, component: 0 | 1): void {
    const { slotW, slotH, gutter } = s.layout;
    const r = cellRect(s.layout, i);
    s.levels.forEach(({ canvas: c, staging }, k) => {
      const g = c.getContext('2d');
      if (!g) return;
      if (k === 0) {
        g.drawImage(s.content, 0, 0, slotW, slotH);
        g.drawImage(s.content, gutter, gutter, slotW - 2 * gutter, slotH - 2 * gutter);
      } else {
        g.drawImage(s.levels[k - 1].canvas, 0, 0, c.width, c.height);
      }
      (staging.image.data as Uint8Array).set(g.getImageData(0, 0, c.width, c.height).data);
      this.o.renderer.copyTextureToTexture(staging, s.texture, null, _pos.set((r.x - gutter) >> k, (r.y - gutter) >> k, r.page), 0, k);
    });
    this.o.attributes.page.array[i * 2 + component] = r.page;
  }

  private requestCover(url: string): void {
    if (this.requested.has(url)) return;
    this.requested.add(url);
    this.loadQueue.push(url);
    this.pumpCovers();
  }

  private pumpCovers(): void {
    const generation = this.generation;
    // drawCover draws the cover rotated into the content canvas, so it is portrait here.
    const { width: h, height: w } = this.cover.content;
    while (this.loading < MAX_COVER_LOADS && this.loadQueue.length > 0) {
      const url = this.loadQueue.shift()!;
      this.loading++;
      void loadCoverBitmap(url, w, h).then((bitmap) => {
        this.loading--;
        if (this.disposed || generation !== this.generation) {
          bitmap?.close();
          return;
        }
        if (bitmap) this.coverLoaded(url, bitmap);
        else this.coverStats.failed++;
        this.coverStats.lastDoneMs = performance.now() - this.startedAt;
        this.pumpCovers();
      });
    }
  }

  private coverLoaded(url: string, bitmap: ImageBitmap): void {
    let colour: string;
    try {
      colour = averageColour(bitmap);
    } catch {
      bitmap.close();
      this.coverStats.failed++;
      return;
    }
    this.coverStats.loaded++;
    const indices = this.byUrl.get(url) ?? [];
    this.covers.set(url, { bitmap, colour, remaining: indices.length });
    for (const i of indices) this.queue.mark(i, COVER);
  }
}
