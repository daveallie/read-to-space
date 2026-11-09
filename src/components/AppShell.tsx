'use client';

import dynamic from 'next/dynamic';
import { useLibrary } from '@/lib/client/useLibrary';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

export function AppShell({ source }: { source: 'api' | 'demo' }) {
  const { library } = useLibrary(source);
  return <main style={{ position: 'fixed', inset: 0 }}>{library && <SceneRoot library={library} />}</main>;
}
