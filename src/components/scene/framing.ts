import { MathUtils, Vector3 } from 'three';

export interface CameraPose { position: Vector3; target: Vector3 }

export const FOV = 40;
export const CAMERA_DIR = new Vector3(0.28, 0.3, 1).normalize();

export function frameStack(x: number, height: number, minDist: number): CameraPose {
  const target = new Vector3(x, Math.max(height * 0.5, 0.35), 0);
  const dist = Math.max(minDist, ((height / 2) / Math.tan(MathUtils.degToRad(FOV / 2))) * 1.35);
  return { position: target.clone().addScaledVector(CAMERA_DIR, dist), target };
}
