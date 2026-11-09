export interface RtsHooks {
  ready: boolean;
  screenToBook?(x: number, y: number): string | null;
}

declare global {
  interface Window { __rts?: RtsHooks }
}

export function exposeTestHooks(patch: Partial<RtsHooks>): void {
  if (process.env.NODE_ENV === 'production') return;
  window.__rts = { ready: false, ...window.__rts, ...patch };
}
