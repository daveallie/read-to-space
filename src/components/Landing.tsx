'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { sampleLibrary } from '@/lib/demo/sampleLibrary';
import { todayLocal } from '@/lib/domain/dates';
import { usePhone } from '@/lib/client/usePhone';
import s from './landing.module.css';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

export function Landing({ denied }: { denied: boolean }) {
  const [library] = useState(() => sampleLibrary(todayLocal()));
  const phone = usePhone();
  return (
    <main className={s.landing}>
      <div className={s.backdrop} inert>
        <SceneRoot library={library} autoRotate dpr={phone ? [1, 1.5] : [1, 2]} />
      </div>
      <section className={s.hero}>
        {denied && (
          <p className={s.notice} role="status">
            Login cancelled — no worries, the demo&apos;s still here.
          </p>
        )}
        <h1>Read to Space</h1>
        <p className={s.pitch}>See how high your books would stack — and how far you are from space.</p>
        <a className={s.login} href="/api/auth/login">
          Log in with Hardcover
        </a>
        <a className={s.demo} href="/demo">
          or explore the demo stack
        </a>
      </section>
    </main>
  );
}
