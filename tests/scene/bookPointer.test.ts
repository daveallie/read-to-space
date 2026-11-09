import type { ThreeEvent } from '@react-three/fiber';
import { Object3D, PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookIdAt, bookPointerHandlers, CameraWatch } from '@/components/scene/bookPointer';
import { useUI } from '@/lib/client/store';

const detailed = (id: string) => Object.assign(new Object3D(), { userData: { bookId: id } });
const instanced = Object.assign(new Object3D(), { userData: { bookIds: ['a', 'b', 'c'] } });

interface Hit {
  object: Object3D;
  instanceId?: number;
  distance: number;
}

const event = (delivered: Hit, intersections: Hit[], x = 100, y = 100, pointerId = 1, button = 0, isPrimary = true) =>
  ({
    ...delivered,
    eventObject: delivered.object,
    pointerId,
    nativeEvent: { offsetX: x, offsetY: y, button, isPrimary },
    intersections,
    stopPropagation() {},
  }) as unknown as ThreeEvent<PointerEvent>;

beforeEach(() => useUI.setState({ poppedId: null, hoveredId: null }));
afterEach(() => vi.unstubAllGlobals());

describe('bookIdAt', () => {
  it('reads detailed meshes and instances', () => {
    expect(bookIdAt({ object: detailed('x') })).toBe('x');
    expect(bookIdAt({ object: instanced, instanceId: 2 })).toBe('c');
    expect(bookIdAt({ object: instanced })).toBeNull();
    expect(bookIdAt({ object: new Object3D() })).toBeNull();
  });
});

describe('book click', () => {
  it('pops the nearest book under the pointer', () => {
    const h = bookPointerHandlers();
    const near = { object: instanced, instanceId: 1, distance: 1 };
    const hits = [near, { object: detailed('x'), distance: 2 }];
    h.onPointerDown(event(near, hits));
    h.onPointerUp(event(near, hits));
    expect(useUI.getState().poppedId).toBe('b');
  });

  it('pops the book pressed as an instance and released as a detailed mesh', () => {
    // R3F's onClick would skip the new detailed mesh (not hit at pointer-down) and click the book behind it.
    const instance = { object: instanced, instanceId: 1, distance: 1.02 };
    const behind = { object: detailed('x'), distance: 1.05 };
    bookPointerHandlers().onPointerDown(event(instance, [instance, behind]));
    const swapped = { object: detailed('b'), distance: 1.02 };
    bookPointerHandlers().onPointerUp(event(behind, [swapped, behind]));
    expect(useUI.getState().poppedId).toBe('b');
  });

  it('ignores drags, other pointers and releases without a press on a book', () => {
    const h = bookPointerHandlers();
    const hit = { object: detailed('x'), distance: 1 };
    h.onPointerDown(event(hit, [hit]));
    h.onPointerUp(event(hit, [hit], 110, 100));
    h.onPointerDown(event(hit, [hit]));
    h.onPointerUp(event(hit, [hit], 100, 100, 2));
    h.onPointerUp(event(hit, [hit]));
    expect(useUI.getState().poppedId).toBeNull();
  });

  it('forgets a press released off the books', () => {
    vi.stubGlobal('window', new EventTarget());
    const h = bookPointerHandlers();
    const hit = { object: detailed('x'), distance: 1 };
    h.onPointerDown(event(hit, [hit]));
    window.dispatchEvent(new Event('pointerup'));
    h.onPointerUp(event(hit, [hit]));
    expect(useUI.getState().poppedId).toBeNull();
  });

  it('leaves no window listeners behind after presses', () => {
    class CountingWindow extends EventTarget {
      live = new Set<object>();
      addEventListener(type: string, fn: EventListener, opts?: AddEventListenerOptions | boolean) {
        const entry = {};
        this.live.add(entry);
        const o = typeof opts === 'object' ? opts : {};
        o.signal?.addEventListener('abort', () => this.live.delete(entry));
        super.addEventListener(
          type,
          (e) => {
            if (o.once) this.live.delete(entry);
            fn(e);
          },
          opts,
        );
      }
    }
    const win = new CountingWindow();
    vi.stubGlobal('window', win);
    const h = bookPointerHandlers();
    const hit = { object: detailed('x'), distance: 1 };
    for (let i = 0; i < 5; i++) {
      h.onPointerDown(event(hit, [hit]));
      h.onPointerDown(event(hit, [hit]));
      win.dispatchEvent(new Event('pointerup'));
    }
    expect(win.live.size).toBe(0);
  });

  it('ignores right and middle buttons and second touches', () => {
    const h = bookPointerHandlers();
    const hit = { object: detailed('x'), distance: 1 };
    for (const [button, primary] of [[2, true], [1, true], [0, false]] as const) {
      h.onPointerDown(event(hit, [hit], 100, 100, 1, button, primary));
      h.onPointerUp(event(hit, [hit], 100, 100, 1, button, primary));
    }
    expect(useUI.getState().poppedId).toBeNull();
    useUI.setState({ poppedId: 'b' });
    h.onPointerDown(event(hit, [hit], 100, 100, 1, 2));
    h.onPointerUp(event(hit, [hit], 100, 100, 1, 2));
    expect(useUI.getState().poppedId).toBe('b');
  });

  it('puts a popped book back on a click on any book, hovering it', () => {
    useUI.setState({ poppedId: 'b' });
    const h = bookPointerHandlers();
    const hit = { object: detailed('x'), distance: 1 };
    h.onPointerDown(event(hit, [hit]));
    h.onPointerUp(event(hit, [hit]));
    expect(useUI.getState().poppedId).toBeNull();
    expect(useUI.getState().hoveredId).toBe('x');
  });
});

describe('CameraWatch', () => {
  it('reports a change only when the rendered camera moves', () => {
    const camera = new PerspectiveCamera(45, 1.5, 0.1, 100);
    camera.updateMatrixWorld();
    const watch = new CameraWatch();
    watch.changed(camera);
    expect(watch.changed(camera)).toBe(false);
    camera.position.x = 1;
    camera.updateMatrixWorld();
    expect(watch.changed(camera)).toBe(true);
    expect(watch.changed(camera)).toBe(false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    expect(watch.changed(camera)).toBe(true);
  });
});
