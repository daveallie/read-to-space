import { MathUtils, Vector3 } from 'three';

export interface CameraPose { position: Vector3; target: Vector3 }

export const FOV = 40;
export const CAMERA_DIR = new Vector3(0.28, 0.3, 1).normalize();

// minDist values are widths tuned for a landscape canvas of this aspect.
const REF_ASPECT = 1.3;
let viewAspect = REF_ASPECT;

export const setViewAspect = (aspect: number) => {
  viewAspect = aspect;
};

export function frameStack(x: number, height: number, minDist: number): CameraPose {
  const target = new Vector3(x, Math.max(height * 0.5, 0.35), 0);
  const widthDist = minDist * Math.max(1, REF_ASPECT / viewAspect);
  const dist = Math.max(widthDist, ((height / 2) / Math.tan(MathUtils.degToRad(FOV / 2))) * 1.35);
  return { position: target.clone().addScaledVector(CAMERA_DIR, dist), target };
}
