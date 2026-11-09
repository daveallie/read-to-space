'use client';

import { Stars } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import {
  Color,
  type DirectionalLight,
  type Group,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type Points,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { atmosphereAt, EARTH_RADIUS, farPlane } from './altitude';
import { shadowExtent, type SceneLayout } from './layout';
import { exposeTestHooks } from './testHooks';

const SKY_LOW = new Color('#a9d4f5');
const GROUND = new Color('#5f8a4f');
const OCEAN = new Color('#3d6d8c');
const SKY_SPACE = new Color('#03040c');
const SUN_DIR = new Vector3(3, 6, 4).normalize();
const STAR_RADIUS = 1000;

function Sun({ layout }: { layout: SceneLayout }) {
  const extent = shadowExtent(layout);
  const ref = useRef<DirectionalLight>(null);

  useLayoutEffect(() => {
    const light = ref.current;
    if (!light) return;
    const e = extent ?? 6;
    light.position.copy(SUN_DIR).multiplyScalar(e * 2);
    const cam = light.shadow.camera;
    Object.assign(cam, { left: -e, right: e, top: e, bottom: -e, near: 0.5, far: e * 4 });
    cam.updateProjectionMatrix();
  }, [extent]);

  return <directionalLight ref={ref} intensity={2} color="#fff2dd" castShadow={extent !== null} shadow-mapSize={[2048, 2048]} />;
}

/** drei's starfield has no opacity, so scale its alpha (additive blending makes that a fade). */
function fadeableStars(points: Points) {
  const m = points.material as ShaderMaterial;
  if (m.uniforms.uAlpha) return;
  m.uniforms.uAlpha = { value: 0 };
  m.fragmentShader = m.fragmentShader
    .replace('uniform float fade;', 'uniform float fade;\nuniform float uAlpha;')
    .replace('gl_FragColor = vec4(vColor, opacity);', 'gl_FragColor = vec4(vColor, opacity * uAlpha);');
  if (process.env.NODE_ENV !== 'production' && !m.fragmentShader.includes('opacity * uAlpha')) {
    console.error('drei <Stars> shader changed: the star fade patch did not apply');
  }
  // Opaque list (blending stays additive) so the stars draw before the depthless Earth instead of over it.
  m.transparent = false;
  m.needsUpdate = true;
}

function setOpacity(o: Object3D, opacity: number) {
  const m = (o as Mesh).material as Material | undefined;
  if (!m) return;
  const transparent = opacity < 1;
  if (m.transparent !== transparent) {
    m.transparent = transparent;
    m.needsUpdate = true;
  }
  m.opacity = opacity;
}

export function Atmosphere({ layout }: { layout: SceneLayout }) {
  const background = useRef<Color>(null);
  const ground = useRef<Group>(null);
  const earth = useRef<Mesh>(null);
  const starGroup = useRef<Group>(null);
  const stars = useRef<Points>(null);
  const lastAltitude = useRef(NaN);

  useLayoutEffect(() => {
    if (stars.current) fadeableStars(stars.current);
  }, []);

  useFrame(({ camera }) => {
    starGroup.current?.position.copy(camera.position);
    const alt = camera.position.y;
    if (alt === lastAltitude.current) return;
    lastAltitude.current = alt;
    const a = atmosphereAt(alt);

    background.current?.lerpColors(SKY_LOW, SKY_SPACE, a.sky);

    const far = farPlane(alt);
    const cam = camera as PerspectiveCamera;
    if (Math.abs(cam.far - far) > far * 0.1) {
      cam.far = far;
      cam.updateProjectionMatrix();
    }

    if (ground.current) {
      ground.current.visible = a.ground > 0;
      ground.current.traverse((o) => setOpacity(o, a.ground));
    }
    if (earth.current) {
      earth.current.visible = a.earth;
      (earth.current.material as MeshStandardMaterial).color.lerpColors(GROUND, OCEAN, a.ocean);
    }
    if (starGroup.current && stars.current) {
      starGroup.current.visible = a.stars > 0;
      const u = (stars.current.material as ShaderMaterial).uniforms.uAlpha;
      if (u) u.value = a.stars;
    }

    exposeTestHooks({ cameraAltitude: alt });
  });

  return (
    <>
      <color ref={background} attach="background" args={[SKY_LOW]} />
      <hemisphereLight args={['#dbe8ff', '#46603a', 1.1]} />
      <Sun layout={layout} />
      <directionalLight position={[-6, 2, 1]} intensity={1.3} color="#fff0dc" />
      <group ref={ground}>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[1000, 64]} />
          <meshStandardMaterial color={GROUND} roughness={1} />
        </mesh>
        <gridHelper args={[20, 40, '#86b06f', '#6f9a5b']} position-y={0.001} />
      </group>
      {/* Opaque but depthless and drawn first: at this radius float precision is ~0.5 m, so it must never fight y = 0. */}
      <mesh ref={earth} position={[0, -EARTH_RADIUS, 0]} renderOrder={-1} visible={false}>
        <sphereGeometry args={[EARTH_RADIUS, 256, 160, 0, Math.PI * 2, 0, 0.6]} />
        <meshStandardMaterial color={GROUND} roughness={1} depthWrite={false} />
      </mesh>
      {/* Starfield shaders skip log depth, so drawing them first lets the Earth and stacks cover them. */}
      <group ref={starGroup} visible={false} renderOrder={-2}>
        <Stars ref={stars} radius={STAR_RADIUS} depth={STAR_RADIUS / 2} count={5000} factor={40} fade />
      </group>
    </>
  );
}
