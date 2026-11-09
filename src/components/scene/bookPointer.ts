import type { ThreeEvent } from '@react-three/fiber';
import { useUI } from '@/lib/client/store';

const CLICK_SLOP_PX = 5;

type BookEvent = ThreeEvent<PointerEvent> | ThreeEvent<MouseEvent>;

/** Pointer handlers shared by instanced and detailed books; `idOf` maps the event to a book id. */
export function bookPointerHandlers(idOf: (e: BookEvent) => string | null) {
  return {
    onPointerMove(e: ThreeEvent<PointerEvent>) {
      const id = idOf(e);
      if (!id) return;
      e.stopPropagation();
      const ui = useUI.getState();
      if (!ui.poppedId && ui.hoveredId !== id) ui.hover(id);
    },
    onPointerOut(e: ThreeEvent<PointerEvent>) {
      const ui = useUI.getState();
      if (ui.hoveredId !== null && ui.hoveredId === idOf(e)) ui.hover(null);
    },
    onClick(e: ThreeEvent<MouseEvent>) {
      if (e.delta >= CLICK_SLOP_PX) return;
      const id = idOf(e);
      if (!id) return;
      e.stopPropagation();
      const ui = useUI.getState();
      if (ui.poppedId) {
        ui.pop(null);
        return;
      }
      ui.hover(null);
      ui.pop(id);
    },
  };
}
