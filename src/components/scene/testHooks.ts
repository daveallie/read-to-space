import type { AtlasStatus } from './bookAtlas';

export interface RtsHooks {
  ready: boolean;
  /** Frames rendered so far; a sample taken without frames in between can't show movement. */
  frames?(): number;
  screenToBook?(x: number, y: number): string | null;
  /** Close-up of the top of a stack (negative index counts from the end). */
  flyToStack?(index: number): void;
  cameraAltitude?: number;
  /** Books in view drawn without a texture, and visible detailed meshes lacking a live spine map. */
  detailStatus?(): { detailed: number; onScreen: number; onScreenInstanced: number; untextured: number };
  popBook?(id: string): void;
  atlasStatus?(): AtlasStatus;
}

declare global {
  interface Window { __rts?: RtsHooks }
}

export function exposeTestHooks(patch: Partial<RtsHooks>): void {
  if (process.env.NODE_ENV === 'production') return;
  window.__rts = { ready: false, ...window.__rts, ...patch };
}
