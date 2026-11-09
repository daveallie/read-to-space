'use client';

import dynamic from 'next/dynamic';
import { useUI } from '@/lib/client/store';
import { useLibrary } from '@/lib/client/useLibrary';
import { Altimeter } from './Altimeter';
import { BookCard, BookTooltip } from './panel/BookCard';
import cardStyles from './panel/bookCard.module.css';
import { StatsPanel } from './panel/StatsPanel';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

export function AppShell({ source }: { source: 'api' | 'demo' }) {
  const { library, status, refresh } = useLibrary(source);
  const pointing = useUI((s) => s.hoveredId !== null && s.poppedId === null);
  const popped = useUI((s) => s.poppedId !== null);
  return (
    <main style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateColumns: '1fr 340px' }}>
      <div
        className={popped ? cardStyles.popped : undefined}
        style={{ position: 'relative', minWidth: 0, cursor: pointing ? 'pointer' : undefined }}
      >
        {library && (
          <>
            <SceneRoot library={library} />
            <Altimeter books={library.books} />
            <BookTooltip books={library.books} />
            <BookCard books={library.books} />
          </>
        )}
      </div>
      {library && <StatsPanel library={library} status={status} onRefresh={refresh} />}
    </main>
  );
}
