export interface AtlasProfile {
  /** Full-resolution slot sizes in px, gutter included. */
  spine: { w: number; h: number };
  cover: { w: number; h: number };
  gutter: number;
  pageSize: number;
  /** GPU bytes the two atlases may use, mipmaps included. */
  budget: number;
  /** Slot scales tried in order until the atlases fit the budget. */
  scales: number[];
}

const SCALES = [1, 0.75, 0.5, 0.375, 0.25];
const MB = 1024 * 1024;

export const DESKTOP_ATLAS: AtlasProfile = {
  spine: { w: 256, h: 32 },
  cover: { w: 96, h: 64 },
  gutter: 2,
  pageSize: 2048,
  budget: 64 * MB,
  scales: SCALES,
};

export const COARSE_ATLAS: AtlasProfile = {
  spine: { w: 128, h: 16 },
  cover: { w: 48, h: 32 },
  gutter: 1,
  pageSize: 2048,
  budget: 24 * MB,
  scales: SCALES,
};

export interface SheetLayout {
  slotW: number;
  slotH: number;
  gutter: number;
  cols: number;
  perPage: number;
  pages: number;
  /** Page size in px; every page (array layer) shares it. */
  width: number;
  height: number;
}

export interface AtlasPlan {
  scale: number;
  spine: SheetLayout;
  cover: SheetLayout;
  bytes: number;
}

export interface CellRect {
  page: number;
  /** Content area in px, inside the gutter. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Content area in normalised page coordinates; v runs down from the first texel row. */
  u: number;
  v: number;
  du: number;
  dv: number;
}

function sheet(count: number, slotW: number, slotH: number, gutter: number, pageSize: number): SheetLayout {
  const cols = Math.max(1, Math.floor(pageSize / slotW));
  const rowsPerPage = Math.max(1, Math.floor(pageSize / slotH));
  const perPage = cols * rowsPerPage;
  const pages = Math.max(1, Math.ceil(count / perPage));
  const rows = pages > 1 ? rowsPerPage : Math.max(1, Math.ceil(count / cols));
  return { slotW, slotH, gutter, cols, perPage, pages, width: cols * slotW, height: rows * slotH };
}

// RGBA8, plus a third again for the mip chain.
const sheetBytes = (s: SheetLayout) => (s.width * s.height * s.pages * 4 * 4) / 3;

/** Lays out one spine cell and one cover cell per book, at the largest scale that fits the profile's GPU budget. */
export function planAtlas(count: number, profile: AtlasProfile): AtlasPlan {
  let plan: AtlasPlan | null = null;
  for (const scale of profile.scales) {
    const gutter = Math.max(1, Math.round(profile.gutter * scale));
    const slot = (d: number) => Math.max(2 * gutter + 1, Math.round(d * scale));
    const spine = sheet(count, slot(profile.spine.w), slot(profile.spine.h), gutter, profile.pageSize);
    const cover = sheet(count, slot(profile.cover.w), slot(profile.cover.h), gutter, profile.pageSize);
    plan = { scale, spine, cover, bytes: sheetBytes(spine) + sheetBytes(cover) };
    if (plan.bytes <= profile.budget) break;
  }
  return plan!;
}

export function cellRect(s: SheetLayout, index: number): CellRect {
  if (index < 0 || index >= s.pages * s.perPage) throw new RangeError(`atlas cell ${index} out of range`);
  const page = Math.floor(index / s.perPage);
  const k = index % s.perPage;
  const x = (k % s.cols) * s.slotW + s.gutter;
  const y = Math.floor(k / s.cols) * s.slotH + s.gutter;
  const w = s.slotW - 2 * s.gutter;
  const h = s.slotH - 2 * s.gutter;
  return { page, x, y, w, h, u: x / s.width, v: y / s.height, du: w / s.width, dv: h / s.height };
}
