export const EARTH_RADIUS = 6_371_000;

const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** How far each atmosphere effect has progressed at a camera altitude, each 0..1. */
export function atmosphereAt(altitude: number): { sky: number; stars: number; earth: number } {
  return {
    sky: Math.min(1, Math.log10(Math.max(altitude, 1)) / 5),
    stars: ramp(altitude, 20_000, 40_000),
    earth: ramp(altitude, 2_000, 8_000),
  };
}

/** Far plane that reaches past the horizon of the curved Earth. */
export function farPlane(altitude: number): number {
  const h = Math.max(altitude, 0);
  return Math.max(500_000, 1.5 * Math.sqrt(2 * EARTH_RADIUS * h + h * h));
}
