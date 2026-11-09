import { HardcoverError } from '@/lib/hardcover/client';
import { refreshTokens, type TokenRequestOptions, type TokenSet } from './oauth';
import type { SessionData } from './session';

export interface TokenSession extends SessionData {
  save(): Promise<void>;
  destroy(): void;
}

export interface TokenDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
  env?: Record<string, string | undefined>;
}

const REFRESH_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REFRESH_GRACE_MS = 5 * 60 * 1000;

// Refresh tokens rotate and a reused one revokes the whole chain, so each is spent once per process;
// successful results linger so late requests still holding the old cookie get the rotated pair.
const refreshes = new Map<string, Promise<TokenSet>>();

function refreshOnce(refreshToken: string, fetchImpl: typeof fetch, opts: TokenRequestOptions) {
  const existing = refreshes.get(refreshToken);
  if (existing) return existing;
  const pending = refreshTokens(refreshToken, fetchImpl, opts);
  refreshes.set(refreshToken, pending);
  pending.then(
    () => {
      const timer = setTimeout(() => refreshes.delete(refreshToken), REFRESH_GRACE_MS);
      timer.unref?.();
    },
    () => refreshes.delete(refreshToken),
  );
  return pending;
}

function signedOut(session: TokenSession): never {
  session.destroy();
  throw new HardcoverError('unauthorized', 'Not signed in');
}

/** May set cookies (save/destroy): call only from Route Handlers or Server Actions. */
export async function getAccessToken(session: TokenSession, deps: TokenDeps = {}): Promise<string> {
  const { fetchImpl = fetch, now = Date.now, env = process.env } = deps;

  if (!session.accessToken && env.NODE_ENV === 'development' && env.HARDCOVER_DEV_TOKEN) {
    return env.HARDCOVER_DEV_TOKEN;
  }
  if (session.accessToken && session.expiresAt !== undefined && session.expiresAt - now() > REFRESH_WINDOW_MS) {
    return session.accessToken;
  }
  if (!session.refreshToken) signedOut(session);

  let tokens: TokenSet;
  try {
    tokens = await refreshOnce(session.refreshToken, fetchImpl, { now, env });
  } catch (e) {
    if (e instanceof HardcoverError && e.kind === 'unauthorized') signedOut(session);
    if (
      e instanceof HardcoverError &&
      e.kind === 'upstream' &&
      session.accessToken &&
      session.expiresAt !== undefined &&
      session.expiresAt > now()
    ) {
      return session.accessToken;
    }
    throw e;
  }
  session.accessToken = tokens.accessToken;
  session.refreshToken = tokens.refreshToken;
  session.expiresAt = tokens.expiresAt;
  await session.save();
  return tokens.accessToken;
}
