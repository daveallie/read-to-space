import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { CameraWatch } from './bookPointer';

/** Re-runs the last pointer move when the camera moves under a still pointer, so the hover (and tooltip) stays on the book a click would pop. */
export function useHoverFollowsCamera(): void {
  const canvas = useThree((s) => s.gl.domElement);
  const [watch] = useState(() => new CameraWatch());
  const inside = useRef(false);

  useEffect(() => {
    const enter = () => {
      inside.current = true;
    };
    const leave = () => {
      inside.current = false;
    };
    canvas.addEventListener('pointerenter', enter);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      canvas.removeEventListener('pointerenter', enter);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [canvas]);

  useFrame(({ camera, events }) => {
    if (watch.changed(camera) && inside.current) events.update?.();
  });
}
