'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Library } from '@/lib/domain/types';
import { todayLocal } from '@/lib/domain/dates';
import { sampleLibrary, scaleLibrary, withThickBook } from '@/lib/demo/sampleLibrary';
import { JUST_LOGGED_IN } from '@/lib/auth/loginMarker';
import { getCachedLibrary, setCachedLibrary } from './libraryCache';

export type LibraryError = 'unauthorized' | 'rate_limited' | 'upstream' | 'offline';
export type LibraryState = {
  library: Library | null;
  status: 'loading' | 'ready' | 'refreshing' | 'error';
  error: null | LibraryError;
};

export class ApiError extends Error {
  constructor(readonly code: Exclude<LibraryError, 'offline'>) {
    super(code);
  }
}

export interface LoadDeps {
  fetchJson: () => Promise<Library>;
  now: () => number;
  cache: {
    get: () => Promise<Library | null>;
    set: (l: Library) => Promise<void>;
  };
}

const STALE_MS = 3_600_000;

export interface LoadOptions {
  force?: boolean;
  /** Straight after a login the signed-in user may differ from the cached one, so the cache waits for the fetch. */
  verifyUser?: boolean;
}

function isStale(l: Library, now: number): boolean {
  const fetchedAt = Date.parse(l.fetchedAt);
  return !Number.isFinite(fetchedAt) || now - fetchedAt > STALE_MS;
}

export async function loadLibrary(
  onState: (s: LibraryState) => void,
  deps: LoadDeps,
  { force = false, verifyUser = false }: LoadOptions = {},
): Promise<void> {
  const cached = verifyUser ? null : await deps.cache.get().catch(() => null);
  if (cached) onState({ library: cached, status: 'ready', error: null });
  if (!force && cached && !isStale(cached, deps.now())) return;

  onState({ library: cached, status: cached ? 'refreshing' : 'loading', error: null });
  try {
    const fresh = await deps.fetchJson();
    await deps.cache.set(fresh).catch(() => {});
    onState({ library: fresh, status: 'ready', error: null });
  } catch (e) {
    const error: LibraryError = e instanceof ApiError ? e.code : 'offline';
    onState({ library: cached, status: 'error', error });
  }
}

async function fetchLibrary(): Promise<Library> {
  let res: Response;
  try {
    res = await fetch('/api/library');
  } catch {
    throw new Error('offline');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    const code = body?.error;
    throw new ApiError(code === 'unauthorized' || code === 'rate_limited' ? code : 'upstream');
  }
  return (await res.json()) as Library;
}

const apiDeps: LoadDeps = {
  fetchJson: fetchLibrary,
  now: () => Date.now(),
  cache: { get: getCachedLibrary, set: setCachedLibrary },
};

const noSubscribe = () => () => {};

const search = () => (process.env.NODE_ENV === 'production' ? '' : window.location.search);

// Dev-only: `/demo?scale=N` multiplies the sample library; `/demo?thick` adds a 4000-page book.
function demoVariant(library: Library, query: string): Library {
  const params = new URLSearchParams(query);
  const factor = Math.floor(Number(params.get('scale')));
  const scaled = factor > 1 ? scaleLibrary(library, factor) : library;
  return params.has('thick') ? withThickBook(scaled) : scaled;
}

function takeLoginFlag(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(JUST_LOGGED_IN)) return false;
  url.searchParams.delete(JUST_LOGGED_IN);
  window.history.replaceState(window.history.state, '', url);
  return true;
}

export function useLibrary(source: 'api' | 'demo'): LibraryState & { refresh(): void } {
  const [state, setState] = useState<LibraryState>({ library: null, status: 'loading', error: null });
  const [sample] = useState(() => (source === 'demo' ? sampleLibrary(todayLocal()) : null));
  const query = useSyncExternalStore(noSubscribe, search, () => '');
  const demo = useMemo(() => sample && demoVariant(sample, query), [sample, query]);
  const justLoggedIn = useRef<boolean | null>(null);

  useEffect(() => {
    if (source === 'demo') return;
    let live = true;
    // A ref, so Strict Mode's second effect run still sees the flag the first run stripped from the URL.
    justLoggedIn.current ??= takeLoginFlag();
    void loadLibrary((s) => live && setState(s), apiDeps, { verifyUser: justLoggedIn.current });
    return () => {
      live = false;
    };
  }, [source]);

  const refresh = useCallback(() => {
    if (source === 'demo') return;
    void loadLibrary(setState, apiDeps, { force: true });
  }, [source]);

  if (demo) return { library: demo, status: 'ready', error: null, refresh };
  return { ...state, refresh };
}
