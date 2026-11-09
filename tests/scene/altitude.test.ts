import { describe, expect, test } from 'vitest';
import { atmosphereAt, farPlane } from '@/components/scene/altitude';

describe('atmosphereAt', () => {
  test('sky darkens by log10(max(alt, 1)) / 5, reaching black at 100 km', () => {
    expect(atmosphereAt(0).sky).toBe(0);
    expect(atmosphereAt(1000).sky).toBeCloseTo(0.6, 6);
    expect(atmosphereAt(100_000).sky).toBe(1);
    expect(atmosphereAt(1e7).sky).toBe(1);
  });

  test('stars only above 20 km', () => {
    expect(atmosphereAt(20_000).stars).toBe(0);
    expect(atmosphereAt(30_000).stars).toBeGreaterThan(0);
    expect(atmosphereAt(100_000).stars).toBe(1);
  });

  test('the opaque Earth appears above 100 m and the flat ground fades out over it by 1 km', () => {
    expect(atmosphereAt(50)).toMatchObject({ earth: false, ground: 1 });
    expect(atmosphereAt(550)).toMatchObject({ earth: true, ground: 0.5 });
    expect(atmosphereAt(1_000).ground).toBe(0);
  });

  test('the Earth turns from ground green to ocean blue between 2 and 20 km', () => {
    expect(atmosphereAt(2_000).ocean).toBe(0);
    expect(atmosphereAt(11_000).ocean).toBeCloseTo(0.5, 6);
    expect(atmosphereAt(20_000).ocean).toBe(1);
  });
});

test('far plane stays at 500 km near the ground and reaches past the horizon from space', () => {
  expect(farPlane(2)).toBe(500_000);
  expect(farPlane(110_000)).toBeGreaterThan(Math.sqrt(2 * 6_371_000 * 110_000));
});
