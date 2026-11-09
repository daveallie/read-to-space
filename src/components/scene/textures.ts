import { coverSrc } from '@/lib/hardcover/coverHosts';
import type { StackBook } from '@/lib/domain/types';
import { paletteColour } from './colours';

export const SPINE_WIDTH = 1024;
export const COVER_W = 384;
export const COVER_H = 256;

const titleFont = (fs: number) => `600 ${fs}px Georgia, serif`;
const authorFont = (fs: number) => `${fs}px system-ui`;

type Measure = (text: string, font: string) => number;

function truncate(text: string, max: number, font: string, measure: Measure): string {
  if (measure(text, font) <= max) return text;
  // Code points, so emoji and other astral characters are never split.
  const chars = Array.from(text);
  while (chars.length > 0 && measure(chars.join('').trimEnd() + '…', font) > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}

// Title size never exceeds what a 180-unit-tall spine gets, so thick books keep normal-sized text.
const MAX_FONT = 180 * 0.52;
// Room for a title line, a gap and an author line at MAX_FONT, with margins.
const STACK_HEIGHT = MAX_FONT * 2.6;
const STACK_GAP = 0.35;

export function fitSpineText(p: { title: string; author: string; width: number; height: number; measure: Measure }): {
  title: string;
  author: string;
  fontSize: number;
  authorFontSize: number;
  /** Title on its own line above the author (very thick spines). */
  stacked: boolean;
} {
  const { width, height, measure } = p;
  const stacked = height >= STACK_HEIGHT && p.author !== '';
  const fit = (fs: number) => {
    const font = authorFont(fs * 0.78);
    if (stacked) return { author: truncate(p.author, width - 96, font, measure), space: width - 96 };
    const author = p.author ? truncate(p.author, width * 0.4, font, measure) : '';
    const space = author ? width - 96 - measure(author, font) - 40 : width - 96;
    return { author, space };
  };

  let fontSize = Math.min(height * 0.52, MAX_FONT);
  let f = fit(fontSize);
  const minSize = Math.max(9, Math.min(height, 180) * 0.3);
  while (measure(p.title, titleFont(fontSize)) > f.space && fontSize > minSize) {
    fontSize *= 0.92;
    f = fit(fontSize);
  }
  return {
    title: truncate(p.title, f.space, titleFont(fontSize), measure),
    author: f.author,
    fontSize,
    authorFontSize: fontSize * 0.78,
    stacked,
  };
}

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

const inkFor = (bg: string) => (luminance(bg) > 0.55 ? '#1d1d1d' : '#f8f3e8');

// Pixel budget of a full-width (1024) spine canvas; narrower canvases get it scaled by width².
const SPINE_PIXELS = SPINE_WIDTH * 180;

/** Spine canvas with the face's true aspect: `maxWidth` px wide, or narrower for thick books so it stays within the pixel budget. */
export function spineCanvasSize(b: Pick<StackBook, 'dims'>, maxWidth = SPINE_WIDTH): { width: number; height: number } {
  const aspect = b.dims.thickness / b.dims.length;
  const budget = SPINE_PIXELS * (maxWidth / SPINE_WIDTH) ** 2;
  const width = Math.min(maxWidth, Math.floor(Math.sqrt(budget / aspect)));
  return { width, height: Math.max(1, Math.round(width * aspect)) };
}

/** Height in 1024-wide layout units of the spine drawn on a detailed canvas at most `maxWidth` px wide. */
export function spineLayoutHeight(b: StackBook, maxWidth = SPINE_WIDTH): number {
  const { width, height } = spineCanvasSize(b, maxWidth);
  return (height * SPINE_WIDTH) / width;
}

// Tallest strip (layout units) of a thick spine an atlas cell holds: the text block plus plain margins.
const SPINE_BAND = 320;

/** Height (layout units) of the central strip of a spine `layoutHeight` tall that an atlas cell stores; rows beyond it are plain. */
export function spineBand(layoutHeight: number): number {
  return Math.min(layoutHeight, SPINE_BAND);
}

/**
 * Without `view`, the canvas has the spine's own aspect. With it (atlas cells), the spine is laid out `height` units tall and
 * the central `band` units are stretched to fill the canvas.
 */
export function drawSpine(canvas: HTMLCanvasElement, book: StackBook, colour: string, view?: { height: number; band: number }): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  // Lay out in 1024-wide units so narrow (mobile) canvases keep the same text fit.
  const scale = canvas.width / SPINE_WIDTH;
  const W = SPINE_WIDTH;
  const H = view?.height ?? canvas.height / scale;
  const band = view?.band ?? H;
  const sy = canvas.height / band;
  g.setTransform(scale, 0, 0, sy, 0, (-(H - band) / 2) * sy);
  g.fillStyle = colour;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,.2)';
  g.fillRect(0, 0, 28, H);
  g.fillRect(W - 28, 0, 28, H);

  const measure: Measure = (text, font) => {
    g.font = font;
    return g.measureText(text).width;
  };
  const fit = fitSpineText({ title: book.title, author: book.author, width: W, height: H, measure });
  g.fillStyle = inkFor(colour);
  g.textBaseline = 'middle';
  g.font = titleFont(fit.fontSize);
  g.textAlign = 'left';
  if (fit.stacked) {
    const block = fit.fontSize * (1 + STACK_GAP) + fit.authorFontSize;
    const top = (H - block) / 2;
    g.fillText(fit.title, 48, top + fit.fontSize / 2);
    g.font = authorFont(fit.authorFontSize);
    g.fillText(fit.author, 48, top + block - fit.authorFontSize / 2);
    return;
  }
  g.fillText(fit.title, 48, H / 2 + 1);
  if (fit.author) {
    g.font = authorFont(fit.authorFontSize);
    g.textAlign = 'right';
    g.fillText(fit.author, W - 48, H / 2 + 1);
  }
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] += '…';
  }
  return lines;
}

export function typographicCover(book: StackBook): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  // Software-backed: it is only drawn into other canvases or read back, both of which stall on a GPU canvas.
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return c;
  const bg = paletteColour(book, 'cover', new Map());
  const fg = inkFor(bg);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 384);
  g.strokeStyle = fg;
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.strokeRect(14, 14, 228, 356);
  g.globalAlpha = 1;
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.font = 'bold 30px Georgia, serif';
  wrap(g, book.title, 200, 5).forEach((l, i) => g.fillText(l, 128, 110 + i * 36, 220));
  g.font = '18px system-ui';
  g.fillText(book.author, 128, 340, 220);
  return c;
}

export function drawCover(canvas: HTMLCanvasElement, book: StackBook, image: CanvasImageSource | null): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { width: w, height: h } = canvas;
  g.save();
  g.clearRect(0, 0, w, h);
  // Rotated so the cover's left edge (its spine) faces the stack's spine side (+z).
  g.translate(0, h);
  g.rotate(-Math.PI / 2);
  g.drawImage(image ?? typographicCover(book), 0, 0, h, w);
  g.restore();
}

export function loadCover(url: string | null): Promise<HTMLImageElement | null> {
  const src = coverSrc(url);
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function averageColour(img: CanvasImageSource): string {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return '#808080';
  g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  let r = 0;
  let gr = 0;
  let b = 0;
  for (let i = 0; i < d.length; i += 4) {
    r += d[i];
    gr += d[i + 1];
    b += d[i + 2];
  }
  const n = d.length / 4;
  return '#' + [r, gr, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('');
}

export const END_W = 64;
export const END_H = 32;
const PAGES = '#f1e8d4';
const MIN_STRIP_PX = 2;

/** Cover-board strip sizes in canvas px: one at the top and bottom, plus the wrapped spine on the spine side. */
export function endStrips(b: Pick<StackBook, 'sizing' | 'dims'>, w = END_W, h = END_H): { board: number; spine: number } {
  const board = b.sizing === 'hardcover' ? 0.004 : 0.0012;
  return {
    board: Math.min(h * 0.3, Math.max(MIN_STRIP_PX, (board / 2 / b.dims.thickness) * h)),
    spine: Math.min(w * 0.2, Math.max(MIN_STRIP_PX, (board / b.dims.width) * w)),
  };
}

/** Page-end face: cover-coloured boards above and below cream pages; `spine` is the canvas side the spine is on. */
export function drawEnd(canvas: HTMLCanvasElement, book: StackBook, colour: string, spine: 'left' | 'right' | 'none'): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { width: w, height: h } = canvas;
  const s = endStrips(book, w, h);
  g.fillStyle = PAGES;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(90,70,40,.07)';
  for (let y = s.board + 1; y < h - s.board; y += 2) g.fillRect(0, y, w, 1);
  g.fillStyle = colour;
  g.fillRect(0, 0, w, s.board);
  g.fillRect(0, h - s.board, w, s.board);
  if (spine === 'left') g.fillRect(0, 0, s.spine, h);
  if (spine === 'right') g.fillRect(w - s.spine, 0, s.spine, h);
}
