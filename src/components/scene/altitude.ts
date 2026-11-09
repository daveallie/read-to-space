export const EARTH_RADIUS = 6_371_000;
export const EARTH_FROM = 100;

const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** Atmosphere state at a camera altitude; numbers are 0..1. */
export function atmosphereAt(altitude: number): {
  sky: number;
  stars: number;
  earth: boolean;
  ground: number;
  ocean: number;
} {
  return {
    sky: Math.min(1, Math.log10(Math.max(altitude, 1)) / 5),
    stars: ramp(altitude, 20_000, 40_000),
    earth: altitude > EARTH_FROM,
    ground: 1 - ramp(altitude, EARTH_FROM, 1_000),
    ocean: ramp(altitude, 2_000, 20_000),
  };
}

/** Far plane that reaches past the horizon of the curved Earth. */
export function farPlane(altitude: number): number {
  const h = Math.max(altitude, 0);
  return Math.max(500_000, 1.5 * Math.sqrt(2 * EARTH_RADIUS * h + h * h));
}
