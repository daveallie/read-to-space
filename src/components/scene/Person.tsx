'use client';

const GREY = '#9aa3b5';

/** 1.75 m tall: the head's crown sits at 1.62 + 0.13. */
export function Person({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.1]}>
      <mesh position={[0, 0.75, 0]} castShadow>
        <capsuleGeometry args={[0.17, 1.1, 6, 16]} />
        <meshStandardMaterial color={GREY} roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.62, 0]} castShadow>
        <sphereGeometry args={[0.13, 24, 16]} />
        <meshStandardMaterial color={GREY} roughness={0.8} />
      </mesh>
    </group>
  );
}
