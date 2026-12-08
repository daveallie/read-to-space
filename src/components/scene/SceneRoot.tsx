'use client';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frustum, Matrix4, Raycaster, Vector2, Vector3, type Material, type Mesh, type MeshStandardMaterial, type Vector3Tuple } from 'three';
import { useUI } from '@/lib/client/store';
import { useVisibleYears } from '@/lib/client/yearSelection';
import { todayLocal } from '@/lib/domain/dates';
import { formatHeight } from '@/lib/domain/format';
import type { View } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { Atmosphere } from './Atmosphere';
import { CAMERA_DIR, CameraRig, canvasAspect, flyHome, flySeq, FOV, takePendingFly, TWEEN_MS, useCameraTween, viewPose } from './cameraRig';
import { checkpointLabels, CheckpointLines } from './CheckpointLines';
import { bookIdAt } from './bookPointer';
import { DetailedBooks } from './DetailedBooks';
import { InstancedBooks, useBooks } from './InstancedBooks';
import { Landmarks } from './Landmarks';
import { PERSON_OFFSET, sceneLayout, type SceneLayout } from './layout';
import { Person } from './Person';
import { PoppedBook } from './PoppedBook';
import { SameDateMarkers } from './SameDateMarkers';
import { LabelLayer, LabelProjector, type SceneLabel } from './SceneLabels';
import { StackPin, StackPinProjector, tallest } from './StackPin';
import { exposeTestHooks } from './testHooks';

function stackLabels(layout: SceneLayout): SceneLabel[] {
  if (layout.maxHeight === 0) return [];
  return layout.stacks.flatMap((s): SceneLabel[] => [
    { key: `stack-${s.key}`, kind: 'stack', position: [s.x, 0, 0.32], text: s.label },
    ...(s.height > 0 ? [{ key: `height-${s.key}`, kind: 'height' as const, position: [s.x, s.height, 0] as Vector3Tuple, text: formatHeight(s.height) }] : []),
  ]);
}

const ASPECT_TOLERANCE = 0.05;

function ViewFramer({ layout, view }: { layout: SceneLayout; view: View }) {
  const { tweenTo } = useCameraTween();
  const size = useThree((s) => s.size);
  const aspect = size.width / size.height;
  const framed = useRef(view);
  const fitted = useRef<number | null>(null);
  const ownFly = useRef(-1);

  // The initial pose is guessed before the canvas is measured; refit then, and when the aspect really changes (phone rotate, sheet).
  useEffect(() => {
    const prev = fitted.current;
    if (prev !== null && Math.abs(aspect / prev - 1) < ASPECT_TOLERANCE) return;
    fitted.current = aspect;
    // Leave the camera alone once something else has flown it (a fly-to, a popped book).
    if (prev !== null && (flySeq() !== ownFly.current || useUI.getState().poppedId)) return;
    tweenTo(viewPose(layout, framed.current, aspect), prev === null ? 0 : TWEEN_MS);
    ownFly.current = flySeq();
  }, [aspect]); // eslint-disable-line react-hooks/exhaustive-deps -- layout/view changes are framed below

  const stackSig = view.kind === 'years' || view.kind === 'series' ? layout.stacks.map((st) => st.key).join() : '';
  const framedSig = useRef(stackSig);

  useEffect(() => {
    if (framed.current === view && framedSig.current === stackSig) return;
    framed.current = view;
    framedSig.current = stackSig;
    const pending = takePendingFly();
    tweenTo(pending ?? viewPose(layout, view, aspect));
    ownFly.current = pending ? -1 : flySeq();
  }, [layout, view, stackSig, aspect, tweenTo]);

  return null;
}

function TestHooks() {
  const { camera, gl, scene } = useThree();
  const { meshRef, layout } = useBooks();
  const { tweenTo } = useCameraTween();
  const frames = useRef(0);
  useFrame(() => {
    if (process.env.NODE_ENV !== 'production') frames.current++;
  });

  useEffect(() => {
    const raycaster = new Raycaster();
    exposeTestHooks({
      frames: () => frames.current,
      screenToBook(x, y) {
        const mesh = meshRef.current;
        if (!mesh) return null;
        const r = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
        const detailed = scene.getObjectByName('detailed-books');
        const hit = raycaster.intersectObjects(detailed ? [mesh, detailed] : [mesh])[0];
        return hit ? bookIdAt(hit) : null;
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
  }, [camera, gl, scene, meshRef, layout, tweenTo]);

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
  const { visible } = useVisibleYears(library.books);
  const layout = useMemo(() => sceneLayout(library.books, view, today, visible), [library.books, view, today, visible]);
  const pinned = tallest(layout);
  const labels = useMemo(() => [...checkpointLabels(layout), ...stackLabels(layout)], [layout]);
  const labelRegistry = useRef(new Map<string, HTMLDivElement>());
  const labelsWrap = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const flyTo = useUI((s) => s.flyTo);
  const goHome = useCallback(() => {
    flyTo(null);
    flyHome(layout, view, canvasAspect());
  }, [flyTo, layout, view]);
  const [initial] = useState(() => viewPose(layout, view, canvasAspect()));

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
        <LabelProjector labels={labels} registry={labelRegistry} obstacles={layout.stacks} />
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
      <StackPin pinRef={pin} label={view.kind === 'years' || view.kind === 'series' ? pinned.label : 'Your stack'} height={layout.maxHeight} onClick={goHome} />
    </div>
  );
}
