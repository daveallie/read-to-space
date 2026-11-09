'use client';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Raycaster, Vector2, Vector3 } from 'three';
import { useUI } from '@/lib/client/store';
import { todayLocal } from '@/lib/domain/dates';
import { formatHeight } from '@/lib/domain/format';
import type { View } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { CAMERA_DIR, CameraRig, FOV, frameStack, takePendingFly, useCameraTween } from './cameraRig';
import { checkpointLabels, CheckpointLines } from './CheckpointLines';
import { DetailedBooks } from './DetailedBooks';
import { InstancedBooks, useBooks } from './InstancedBooks';
import { PERSON_OFFSET, sceneLayout, viewFraming, type SceneLayout } from './layout';
import { Person } from './Person';
import { SameDateMarkers } from './SameDateMarkers';
import { LabelLayer, LabelProjector, type SceneLabel } from './SceneLabels';
import { exposeTestHooks } from './testHooks';

const SKY = '#a9d4f5';

function Ground() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[1000, 64]} />
        <meshStandardMaterial color="#5f8a4f" roughness={1} />
      </mesh>
      <gridHelper args={[20, 40, '#86b06f', '#6f9a5b']} position-y={0.001} />
    </>
  );
}

function stackLabels(layout: SceneLayout): SceneLabel[] {
  return layout.stacks.flatMap((s): SceneLabel[] => [
    { key: `stack-${s.key}`, kind: 'stack', position: [s.x, 0, 0.32], text: s.label },
    { key: `height-${s.key}`, kind: 'height', position: [s.x, s.height, 0], text: formatHeight(s.height) },
  ]);
}

function ViewFramer({ layout, view }: { layout: SceneLayout; view: View }) {
  const { tweenTo } = useCameraTween();
  const framed = useRef(view);

  useEffect(() => {
    if (framed.current === view) return;
    framed.current = view;
    const f = viewFraming(layout, view);
    tweenTo(takePendingFly() ?? frameStack(f.x, f.height, f.minDist));
  }, [layout, view, tweenTo]);

  return null;
}

function TestHooks() {
  const { camera, gl, scene } = useThree();
  const { meshRef, books, layout } = useBooks();
  const { tweenTo } = useCameraTween();

  useEffect(() => {
    const raycaster = new Raycaster();
    exposeTestHooks({
      screenToBook(x, y) {
        const mesh = meshRef.current;
        if (!mesh) return null;
        const r = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
        const detailed = scene.getObjectByName('detailed-books');
        const hit = raycaster.intersectObjects(detailed ? [mesh, detailed] : [mesh])[0];
        if (!hit) return null;
        if (hit.object === mesh) return hit.instanceId === undefined ? null : books[hit.instanceId].id;
        return (hit.object.userData.bookId as string | undefined) ?? null;
      },
      flyToStack(index) {
        const s = layout.stacks.at(index);
        if (!s) return;
        const target = new Vector3(s.x, Math.max(s.height - 0.2, 0.2), 0);
        tweenTo({ target, position: target.clone().addScaledVector(CAMERA_DIR, 0.9) });
      },
    });
  }, [camera, gl, scene, meshRef, books, layout, tweenTo]);

  return null;
}

export function SceneRoot({ library }: { library: Library }) {
  const view = useUI((s) => s.view);
  const colourMode = useUI((s) => s.colourMode);
  const [today] = useState(todayLocal);
  const layout = useMemo(() => sceneLayout(library.books, view, today), [library.books, view, today]);
  const labels = useMemo(() => [...checkpointLabels(layout), ...stackLabels(layout)], [layout]);
  const labelRegistry = useRef(new Map<string, HTMLDivElement>());
  const [initial] = useState(() => {
    const f = viewFraming(layout, view);
    return frameStack(f.x, f.height, f.minDist);
  });

  useEffect(() => exposeTestHooks({ ready: false }), []);
  const onSettled = useCallback(() => exposeTestHooks({ ready: true }), []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, logarithmicDepthBuffer: true }}
        camera={{ fov: FOV, near: 0.01, far: 500000, position: initial.position.toArray() }}
      >
        <color attach="background" args={[SKY]} />
        <hemisphereLight args={['#dbe8ff', '#46603a', 1.1]} />
        <directionalLight
          position={[3, 6, 4]}
          intensity={2}
          color="#fff2dd"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-1}
          shadow-camera-near={0.5}
          shadow-camera-far={20}
        />
        <Ground />
        <Person x={layout.minX - PERSON_OFFSET} />
        <CheckpointLines layout={layout} />
        <SameDateMarkers layout={layout} books={library.books} view={view} today={today} />
        <InstancedBooks books={library.books} layout={layout} colourMode={colourMode} onSettled={onSettled}>
          <TestHooks />
          <DetailedBooks />
        </InstancedBooks>
        <LabelProjector labels={labels} registry={labelRegistry} />
        <OrbitControls
          makeDefault
          target={initial.target}
          enableDamping
          minDistance={0.25}
          maxDistance={250000}
          maxPolarAngle={Math.PI * 0.495}
        />
        <CameraRig />
        <ViewFramer layout={layout} view={view} />
      </Canvas>
      <LabelLayer labels={labels} registry={labelRegistry} />
    </div>
  );
}
