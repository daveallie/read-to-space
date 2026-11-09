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

// Refresh tokens rotate and a reused one revokes the whole chain, so one refresh per token per process.
const inflight = new Map<string, Promise<TokenSet>>();

function refreshOnce(refreshToken: string, fetchImpl: typeof fetch, opts: TokenRequestOptions) {
  let pending = inflight.get(refreshToken);
  if (!pending) {
    pending = refreshTokens(refreshToken, fetchImpl, opts).finally(() => inflight.delete(refreshToken));
    inflight.set(refreshToken, pending);
  }
  return pending;
}

function signedOut(session: TokenSession): never {
  session.destroy();
  throw new HardcoverError('unauthorized', 'Not signed in');
}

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
    throw e;
  }
  session.accessToken = tokens.accessToken;
  session.refreshToken = tokens.refreshToken;
  session.expiresAt = tokens.expiresAt;
  await session.save();
  return tokens.accessToken;
}
