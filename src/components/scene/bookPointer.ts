import type { ThreeEvent } from '@react-three/fiber';
import { Matrix4, type Camera, type Object3D } from 'three';
import { useUI } from '@/lib/client/store';

const CLICK_SLOP_PX = 5;

/** The book a ray hit: detailed meshes carry `userData.bookId`, the instanced mesh `userData.bookIds` by instance. */
export function bookIdAt(hit: { object: Object3D; instanceId?: number }): string | null {
  const { bookId, bookIds } = hit.object.userData as { bookId?: string; bookIds?: readonly string[] };
  if (bookId) return bookId;
  return hit.instanceId === undefined ? null : (bookIds?.[hit.instanceId] ?? null);
}

// Module-level: a press can start on a book's instance and end on its detailed mesh.
let press: { pointerId: number; x: number; y: number } | null = null;
let pressListeners: AbortController | null = null;

/** Pointer handlers shared by instanced and detailed books; a press and release pops the nearest book under the pointer. */
export function bookPointerHandlers() {
  // Not onClick: R3F only clicks objects hit at pointer-down, so a book that went detailed mid-press passed the click behind it.
  return {
    onPointerDown(e: ThreeEvent<PointerEvent>) {
      const { button, isPrimary, offsetX, offsetY } = e.nativeEvent;
      if (button !== 0 || !isPrimary) return;
      const p = { pointerId: e.pointerId, x: offsetX, y: offsetY };
      press = p;
      // A release off the books never reaches onPointerUp; window sees it after R3F has handled it.
      pressListeners?.abort();
      if (typeof window === 'undefined') return;
      const listeners = new AbortController();
      pressListeners = listeners;
      const clear = () => {
        if (press === p) press = null;
        listeners.abort();
      };
      window.addEventListener('pointerup', clear, { signal: listeners.signal });
      window.addEventListener('pointercancel', clear, { signal: listeners.signal });
    },
    onPointerUp(e: ThreeEvent<PointerEvent>) {
      const p = press;
      press = null;
      if (!p || p.pointerId !== e.pointerId || Math.hypot(e.nativeEvent.offsetX - p.x, e.nativeEvent.offsetY - p.y) >= CLICK_SLOP_PX) return;
      const id = bookIdAt(e.intersections[0] ?? e);
      if (!id) return;
      e.stopPropagation();
      const ui = useUI.getState();
      if (ui.poppedId) {
        ui.pop(null);
        ui.hover(id);
        return;
      }
      ui.hover(null);
      ui.pop(id);
    },
    onPointerMove(e: ThreeEvent<PointerEvent>) {
      const id = bookIdAt(e);
      if (!id) return;
      e.stopPropagation();
      const ui = useUI.getState();
      if (!ui.poppedId && ui.hoveredId !== id) ui.hover(id);
    },
    onPointerOut(e: ThreeEvent<PointerEvent>) {
      const ui = useUI.getState();
      if (ui.hoveredId !== null && ui.hoveredId === bookIdAt(e)) ui.hover(null);
    },
  };
}

/** Tells whether the camera's rendered view changed since the last call. */
export class CameraWatch {
  private readonly world = new Matrix4();
  private readonly projection = new Matrix4();

  changed(camera: Camera): boolean {
    if (this.world.equals(camera.matrixWorld) && this.projection.equals(camera.projectionMatrix)) return false;
    this.world.copy(camera.matrixWorld);
    this.projection.copy(camera.projectionMatrix);
    return true;
  }
}
