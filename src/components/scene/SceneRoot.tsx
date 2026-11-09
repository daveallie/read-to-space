'use client';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frustum, Matrix4, Raycaster, Vector2, Vector3, type Material, type Mesh, type MeshStandardMaterial } from 'three';
import { useUI } from '@/lib/client/store';
import { todayLocal } from '@/lib/domain/dates';
import { formatHeight } from '@/lib/domain/format';
import type { View } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { Atmosphere } from './Atmosphere';
import { CAMERA_DIR, CameraRig, flyHome, FOV, takePendingFly, useCameraTween, viewPose } from './cameraRig';
import { checkpointLabels, CheckpointLines } from './CheckpointLines';
import { DetailedBooks } from './DetailedBooks';
import { InstancedBooks, useBooks } from './InstancedBooks';
import { Landmarks } from './Landmarks';
import { PERSON_OFFSET, sceneLayout, type SceneLayout } from './layout';
import { Person } from './Person';
import { PoppedBook } from './PoppedBook';
import { SameDateMarkers } from './SameDateMarkers';
import { LabelLayer, LabelProjector, type SceneLabel } from './SceneLabels';
import { StackPin, StackPinProjector } from './StackPin';
import { exposeTestHooks } from './testHooks';

function stackLabels(layout: SceneLayout): SceneLabel[] {
  return layout.stacks.flatMap((s): SceneLabel[] => [
    { key: `stack-${s.key}`, kind: 'stack', position: [s.x, 0, 0.32], text: s.label },
    { key: `height-${s.key}`, kind: 'height', position: [s.x, s.height, 0], text: formatHeight(s.height) },
  ]);
}

function ViewFramer({ layout, view }: { layout: SceneLayout; view: View }) {
  const { tweenTo } = useCameraTween();
  const framed = useRef(view);

  // The initial pose is computed before the canvas is measured; refit once its aspect is known.
  useEffect(() => tweenTo(viewPose(layout, framed.current), 0), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (framed.current === view) return;
    framed.current = view;
    tweenTo(takePendingFly() ?? viewPose(layout, view));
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
      detailStatus() {
        camera.updateMatrixWorld();
        const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const detailed = (scene.getObjectByName('detailed-books')?.children ?? []) as Mesh[];
        const ids = new Set(detailed.map((m) => m.userData.bookId as string));
        const p = new Vector3();
        let onScreen = 0;
        let onScreenInstanced = 0;
        for (const [id, at] of layout.placements) {
          if (!frustum.containsPoint(p.set(at.x, at.y, at.z))) continue;
          onScreen++;
          if (!ids.has(id)) onScreenInstanced++;
        }
        const untextured = detailed.filter((m) => {
          const spine = (m.material as Material[])[4] as MeshStandardMaterial | undefined;
          return m.visible && (!spine?.map || (m.userData.tex as { disposed: boolean } | undefined)?.disposed !== false);
        }).length;
        return { detailed: detailed.length, onScreen, onScreenInstanced, untextured };
      },
    });
  }, [camera, gl, scene, meshRef, books, layout, tweenTo]);

  return null;
}

interface Props {
  library: Library;
  autoRotate?: boolean;
  dpr?: [number, number];
}

export function SceneRoot({ library, autoRotate = false, dpr = [1, 2] }: Props) {
  const view = useUI((s) => s.view);
  const colourMode = useUI((s) => s.colourMode);
  const [today] = useState(todayLocal);
  const layout = useMemo(() => sceneLayout(library.books, view, today), [library.books, view, today]);
  const labels = useMemo(() => [...checkpointLabels(layout), ...stackLabels(layout)], [layout]);
  const labelRegistry = useRef(new Map<string, HTMLDivElement>());
  const labelsWrap = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const flyTo = useUI((s) => s.flyTo);
  const goHome = useCallback(() => {
    flyTo(null);
    flyHome(layout, view);
  }, [flyTo, layout, view]);
  const [initial] = useState(() => viewPose(layout, view));

  useEffect(() => exposeTestHooks({ ready: false }), []);
  const onSettled = useCallback(() => exposeTestHooks({ ready: true }), []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        shadows="percentage"
        dpr={dpr}
        gl={{ antialias: true, logarithmicDepthBuffer: true }}
        camera={{ fov: FOV, near: 0.01, far: 500000, position: initial.position.toArray() }}
        onPointerMissed={() => useUI.getState().pop(null)}
      >
        <Atmosphere layout={layout} />
        <Person x={layout.minX - PERSON_OFFSET} />
        <CheckpointLines layout={layout} />
        <SameDateMarkers layout={layout} books={library.books} view={view} today={today} />
        <InstancedBooks books={library.books} layout={layout} colourMode={colourMode} onSettled={onSettled}>
          <TestHooks />
          <DetailedBooks />
          <PoppedBook />
        </InstancedBooks>
        <LabelProjector labels={labels} registry={labelRegistry} />
        <StackPinProjector layout={layout} pin={pin} labels={labelsWrap} />
        <OrbitControls
          makeDefault
          target={initial.target}
          enableDamping
          zoomToCursor
          autoRotate={autoRotate}
          autoRotateSpeed={0.6}
          minDistance={0.25}
          maxDistance={250000}
          maxPolarAngle={Math.PI * 0.495}
        />
        <CameraRig />
        <ViewFramer layout={layout} view={view} />
        <Landmarks layout={layout} view={view} />
      </Canvas>
      <div ref={labelsWrap}>
        <LabelLayer labels={labels} registry={labelRegistry} />
      </div>
      <StackPin pinRef={pin} height={layout.maxHeight} onClick={goHome} />
    </div>
  );
}
