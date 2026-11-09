'use client';

import dynamic from 'next/dynamic';
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { clearCachedLibrary } from '@/lib/client/libraryCache';
import { usePhone } from '@/lib/client/usePhone';
import { useUI } from '@/lib/client/store';
import { loadYears, saveYears, useVisibleYears } from '@/lib/client/yearSelection';
import { useLibrary, type LibraryError } from '@/lib/client/useLibrary';
import { formatHeight } from '@/lib/domain/format';
import { computeStats } from '@/lib/domain/stacks';
import type { Library } from '@/lib/domain/types';
import { Altimeter } from './Altimeter';
import s from './appShell.module.css';
import { BookCard, BookTooltip } from './panel/BookCard';
import cardStyles from './panel/bookCard.module.css';
import { StatsPanel } from './panel/StatsPanel';

const SceneRoot = dynamic(() => import('./scene/SceneRoot').then((m) => m.SceneRoot), { ssr: false });

const EMPTY: Library = { userId: 0, username: '', fetchedAt: new Date(0).toISOString(), books: [] };
const LOGIN = '/api/auth/login';
const DRAG_PX = 24;

function Header({ source, username }: { source: 'api' | 'demo'; username: string | null }) {
  const [failed, setFailed] = useState(false);
  const logOut = async () => {
    setFailed(false);
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    await clearCachedLibrary().catch(() => {});
    // A full load drops the in-memory library and store, and lets the proxy see the cleared cookie.
    window.location.replace('/');
  };
  return (
    <header className={s.header}>
      {source === 'demo' ? (
        <>
          <span>Demo</span>
          <a href={LOGIN}>Log in with Hardcover</a>
        </>
      ) : (
        <>
          {username && <span>{username}</span>}
          <button type="button" onClick={() => void logOut()}>
            Log out
          </button>
          {failed && (
            <span className={s.headerError} role="alert">
              Couldn&apos;t log out — try again
            </span>
          )}
        </>
      )}
    </header>
  );
}

function Banner({ error, hasLibrary, onRetry }: { error: LibraryError; hasLibrary: boolean; onRetry(): void }) {
  if (error === 'unauthorized') {
    return (
      <div className={s.banner} role="alert">
        Your Hardcover login expired
        <a className={s.action} href={LOGIN}>
          Log in again
        </a>
      </div>
    );
  }
  return (
    <div className={`${s.banner} ${s.warn}`} role="alert">
      {hasLibrary ? "Couldn't reach Hardcover — showing your last saved stack" : "Couldn't reach Hardcover"}
      <button type="button" className={s.action} onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function Footer() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <footer className={s.footer}>
      Data from{' '}
      <a href="https://hardcover.app" target="_blank" rel="noopener">
        Hardcover
      </a>
      {contact && (
        <>
          {' · '}Takedown requests: <a href={`mailto:${contact}`}>{contact}</a>
        </>
      )}
      {' · '}We don&apos;t store your reading data.
    </footer>
  );
}

/** Tap toggles; a vertical drag past DRAG_PX opens or closes. */
function useSheet(popped: boolean) {
  const [want, setExpanded] = useState(false);
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  // A popped book's card needs the scene column, so the sheet steps aside.
  const expanded = want && !popped;

  return {
    expanded,
    handle: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = e.clientY;
        dragged.current = false;
      },
      onPointerUp(e: PointerEvent) {
        if (start.current === null) return;
        const dy = e.clientY - start.current;
        start.current = null;
        if (Math.abs(dy) < DRAG_PX) return;
        dragged.current = true;
        setExpanded(dy < 0);
      },
      onClick() {
        if (dragged.current) dragged.current = false;
        else setExpanded(!expanded);
      },
    },
  };
}

export function AppShell({ source }: { source: 'api' | 'demo' }) {
  const { library, status, error, refresh } = useLibrary(source);
  const pointing = useUI((st) => st.hoveredId !== null && st.poppedId === null);
  const popped = useUI((st) => st.poppedId !== null);
  const phone = usePhone();
  const sheet = useSheet(popped);
  const loading = !library && status === 'loading';
  const username = library?.username;
  const view = useUI((st) => st.view);
  const { all, visible } = useVisibleYears(library?.books ?? []);
  const selectedYears = useUI((st) => st.selectedYears);
  const saved = useMemo(() => (username === undefined ? null : loadYears(username)), [username]);
  const loadedFor = useUI((st) => st.yearsLoadedFor);
  // Hold the scene back until the saved selection is in the store, so it frames once, correctly.
  const selectionReady = username !== undefined && (loadedFor === username || JSON.stringify(saved) === JSON.stringify(selectedYears));

  useLayoutEffect(() => {
    if (username === undefined) return;
    useUI.getState().loadSelectedYears(username, saved);
    return useUI.subscribe((st, prev) => {
      if (st.selectedYears !== prev.selectedYears) saveYears(username, st.selectedYears);
    });
  }, [username, saved]);

  return (
    <main className={s.shell}>
      <div
        className={`${s.scene} ${popped ? cardStyles.popped : ''}`}
        style={{ cursor: pointing ? 'pointer' : undefined }}
      >
        <SceneRoot
          key={library && selectionReady ? 'library' : 'empty'}
          library={library && selectionReady ? library : EMPTY}
          autoRotate={loading}
          dpr={phone ? [1, 1.5] : [1, 2]}
        />
        {library && (
          <>
            <Altimeter books={library.books} compact={phone} />
            <BookTooltip books={library.books} />
            <BookCard books={library.books} />
          </>
        )}
        <Header source={source} username={library?.username ?? null} />
        {error && <Banner error={error} hasLibrary={!!library} onRetry={refresh} />}
        {loading && <div className={`${s.notice} ${s.loading}`}>Fetching your library from Hardcover…</div>}
        {view.kind === 'years' && all.length > 0 && visible.length === 0 && <div className={s.notice}>Tick some years to compare</div>}
        {library && library.books.length === 0 && <div className={s.notice}>Your stack starts with your first finished book.</div>}
      </div>
      <div className={s.side} data-testid="bottom-sheet" data-expanded={sheet.expanded}>
        <button type="button" className={s.handle} aria-expanded={sheet.expanded} {...sheet.handle}>
          {!sheet.expanded && (
            <b>
              🚀 Read to Space{library && library.books.length > 0 && ` · ${formatHeight(computeStats(library.books).height)}`}
            </b>
          )}
          {sheet.expanded ? 'Hide stats' : 'Show stats'}
        </button>
        {library ? (
          <StatsPanel library={library} status={status} onRefresh={refresh} />
        ) : (
          <aside className={s.placeholder}>
            <h1>🚀 Read to Space</h1>
            {loading ? 'Your stats will appear once your library arrives.' : 'No stack to show yet.'}
          </aside>
        )}
        <Footer />
      </div>
    </main>
  );
}
