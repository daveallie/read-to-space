'use client';

import dynamic from 'next/dynamic';
import { useLibrary } from '@/lib/client/useLibrary';
import { Altimeter } from './Altimeter';
import { StatsPanel } from './panel/StatsPanel';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

export function AppShell({ source }: { source: 'api' | 'demo' }) {
  const { library, status, refresh } = useLibrary(source);
  return (
    <main style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateColumns: '1fr 340px' }}>
      <div style={{ position: 'relative', minWidth: 0 }}>
        {library && <SceneRoot library={library} />}
        {library && <Altimeter books={library.books} />}
      </div>
      {library && <StatsPanel library={library} status={status} onRefresh={refresh} />}
    </main>
  );
}
