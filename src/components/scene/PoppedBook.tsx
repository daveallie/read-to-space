'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Quaternion, Vector3, type Camera } from 'three';
import { useUI } from '@/lib/client/store';
import type { StackBook } from '@/lib/domain/types';
import { easeInOutCubic } from './animation';
import { onCameraFly } from './cameraRig';
import { createTextures, paintCover, repaintSpine, type BookTextures } from './DetailedBooks';
import { useBooks } from './InstancedBooks';
import { exposeTestHooks } from './testHooks';
import { averageColour, SPINE_WIDTH } from './textures';

const POP_MS = 650;
const FRONT_DIST = 0.62;
const RIGHT_OFFSET = -0.12;
const SWAY_RAD = 0.25;
// The approved prototype's gentle sway: sin(t / 900 ms).
const SWAY_MS = 900;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
// Camera-relative: cover (+y) faces the camera, long axis (x) vertical with the cover's top up.
const FACE_CAMERA = new Quaternion()
  .setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)
  .multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2));

interface Pose {
  p: Vector3;
  q: Quaternion;
}

interface Popped {
  id: string;
  mesh: Mesh;
  tex: BookTextures;
  from: Pose;
  to: Pose;
  t0: number;
  closing: boolean;
}

interface Controls {
  enabled: boolean;
}

function frontPose(camera: Camera): Pose {
  const fwd = camera.getWorldDirection(new Vector3());
  const right = new Vector3().crossVectors(fwd, camera.up).normalize();
  const up = new Vector3().crossVectors(right, fwd).normalize();
  // Portrait canvases put the card under the book, so centre it higher and further back to fit the width.
  const portrait = camera instanceof PerspectiveCamera && camera.aspect < 1 ? camera.aspect : null;
  const dist = portrait ? FRONT_DIST / portrait : FRONT_DIST;
  return {
    p: camera.position
      .clone()
      .addScaledVector(fwd, dist)
      .addScaledVector(right, portrait ? 0 : RIGHT_OFFSET)
      .addScaledVector(up, portrait ? dist * 0.17 : 0.01),
    q: camera.quaternion.clone().multiply(FACE_CAMERA),
  };
}

const restingPose = (pose: { x: number; y: number; z: number; rotY: number }): Pose => ({
  p: new Vector3(pose.x, pose.y, pose.z),
  q: new Quaternion().setFromAxisAngle(Y, pose.rotY),
});

/** Flies the popped book (useUI().poppedId) out in front of the camera, sways it, and puts it back. */
export function PoppedBook() {
  const { books, bookIndex, displayPoseOf, targetFor, setPoppedOut, colourOf, setCoverColour } = useBooks();
  const camera = useThree((s) => s.camera);
  const get = useThree((s) => s.get);
  const anisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const group = useRef<Group>(null);
  const popped = useRef<Popped | null>(null);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);

  const enableControls = (on: boolean) => {
    const controls = get().controls as unknown as Controls | null;
    if (controls) controls.enabled = on;
  };

  const finish = () => {
    const s = popped.current;
    if (!s) return;
    group.current?.remove(s.mesh);
    s.tex.dispose();
    popped.current = null;
    setPoppedOut(null);
    enableControls(true);
  };
  const finishRef = useRef(finish);
  useLayoutEffect(() => {
    finishRef.current = finish;
  });

  const latest = useRef({ colourOf, setCoverColour });
  useLayoutEffect(() => {
    latest.current = { colourOf, setCoverColour };
  }, [colourOf, setCoverColour]);

  useEffect(() => exposeTestHooks({ popBook: (id) => useUI.getState().pop(id) }), []);

  // Orbit is disabled while popped, so any camera fly (view change, year click, altitude) would strand the book.
  useEffect(() => {
    const putBack = () => {
      if (useUI.getState().poppedId) useUI.getState().pop(null);
    };
    const offFly = onCameraFly(putBack);
    const offView = useUI.subscribe((st, prev) => {
      if (st.view !== prev.view) putBack();
    });
    return () => {
      offFly();
      offView();
    };
  }, []);

  useEffect(
    () => () => {
      finishRef.current();
      geometry.dispose();
    },
    [geometry],
  );

  const open = (book: StackBook, now: number) => {
    const to = frontPose(camera);
    const pose = displayPoseOf(book.id);
    const from = pose ? restingPose(pose) : { p: to.p.clone(), q: to.q.clone() };
    const tex = createTextures(book, colourOf(book.id), anisotropy, SPINE_WIDTH);
    paintCover(tex, book).then((img) => {
      if (!img) return;
      let avg: string;
      try {
        avg = averageColour(img);
      } catch {
        return; // tainted canvas: keep the palette colour
      }
      latest.current.setCoverColour(book.id, avg);
      repaintSpine(book, tex, latest.current.colourOf(book.id));
    });
    const mesh = new Mesh(geometry, [tex.ends[0], tex.ends[1], tex.cover, tex.back, tex.spine, tex.ends[2]]);
    mesh.scale.set(book.dims.length, book.dims.thickness, book.dims.width);
    mesh.position.copy(from.p);
    mesh.quaternion.copy(from.q);
    mesh.raycast = () => {};
    group.current?.add(mesh);
    popped.current = { id: book.id, mesh, tex, from, to, t0: now, closing: false };
    setPoppedOut(book.id);
    enableControls(false);
  };

  const close = (s: Popped, now: number) => {
    const target = targetFor(s.id);
    s.to = { p: s.mesh.position.clone(), q: s.mesh.quaternion.clone() };
    if (target) s.from = restingPose(target);
    s.t0 = now;
    s.closing = true;
  };

  // Runs before DetailedBooks' frame so the resting copy reappears on the landing frame, without a blink.
  useFrame(() => {
    const now = performance.now();
    const ui = useUI.getState();
    const want = ui.poppedId;
    if (want && !bookIndex.has(want)) {
      ui.pop(null);
      return;
    }
    let s = popped.current;
    if (!s && want) {
      open(books[bookIndex.get(want)!], now);
      s = popped.current;
    } else if (s && !s.closing && want !== s.id) {
      close(s, now);
    }
    if (!s) return;

    const elapsed = now - s.t0;
    const e = easeInOutCubic(Math.min(1, elapsed / POP_MS));
    const [a, b] = s.closing ? [s.to, s.from] : [s.from, s.to];
    s.mesh.position.lerpVectors(a.p, b.p, e);
    s.mesh.quaternion.slerpQuaternions(a.q, b.q, e);
    if (elapsed < POP_MS) return;
    if (s.closing) finish();
    else s.mesh.quaternion.copy(s.to.q).multiply(new Quaternion().setFromAxisAngle(X, SWAY_RAD * Math.sin((elapsed - POP_MS) / SWAY_MS)));
  }, -1);

  return <group ref={group} name="popped-book" />;
}
