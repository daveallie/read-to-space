'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { usePhone } from '@/lib/client/usePhone';
import { sampleLibrary } from '@/lib/demo/sampleLibrary';
import { todayLocal } from '@/lib/domain/dates';
import { Footer } from './Footer';
import s from './landing.module.css';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

function DemoScene() {
  const [library] = useState(() => sampleLibrary(todayLocal()));
  const phone = usePhone();
  return <SceneRoot library={library} autoRotate dpr={phone ? [1, 1.5] : [1, 2]} />;
}

// Client-only: the demo library is built from today's date, which can't go into the static shell.
const Backdrop = dynamic(() => Promise.resolve(DemoScene), { ssr: false });

function DeniedNotice() {
  if (useSearchParams().get('login') !== 'denied') return null;
  return (
    <p className={s.notice} role="status">
      Login cancelled — no worries, the demo&apos;s still here.
    </p>
  );
}

export function Landing() {
  return (
    <main className={s.landing}>
      <div className={s.backdrop} inert>
        <Backdrop />
      </div>
      <section className={s.hero}>
        <Suspense fallback={null}>
          <DeniedNotice />
        </Suspense>
        <h1>Read to Space</h1>
        <p className={s.pitch}>See how high your books would stack — and how far you are from space.</p>
        <a className={s.login} href="/api/auth/login">
          Log in with Hardcover
        </a>
        <a className={s.demo} href="/demo">
          or explore the demo stack
        </a>
      </section>
      <Footer className={s.footer} />
    </main>
  );
}
