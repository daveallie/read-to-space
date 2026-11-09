import { HardcoverError } from '@/lib/hardcover/client';

export const AUTHORIZE_URL = 'https://hardcover.app/oauth2/authorize';
export const TOKEN_URL = 'https://api.hardcover.app/oauth2/token';
export const REVOKE_URL = 'https://api.hardcover.app/oauth2/revoke';
export const ISSUER = 'https://api.hardcover.app';
export const SCOPES = 'read:me read:library read:catalog';
const USER_AGENT = 'ReadToSpace/1.0';
const TOKEN_TIMEOUT_MS = 10_000;

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

type Env = Record<string, string | undefined>;
export interface TokenRequestOptions {
  env?: Env;
  now?: () => number;
}

export function requireEnv(name: string, env: Env = process.env): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

function base64url(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('base64url');
}

export function randomToken(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function createPkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken(32);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(digest) };
}

export function callbackUrl(env: Env = process.env): string {
  return `${requireEnv('APP_URL', env)}/api/auth/callback`;
}

export function buildAuthorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    scope: SCOPES,
  });
  return `${AUTHORIZE_URL}?${params}`;
}

function clientHeaders(env: Env): Record<string, string> {
  const id = requireEnv('HARDCOVER_CLIENT_ID', env);
  const secret = requireEnv('HARDCOVER_CLIENT_SECRET', env);
  return {
    'Content-Type': 'application/x-www-form-urlencoded',
    Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
    'User-Agent': USER_AGENT,
  };
}

async function requestTokens(
  form: Record<string, string>,
  fetchImpl: typeof fetch,
  { env = process.env, now = Date.now }: TokenRequestOptions,
): Promise<TokenSet> {
  const headers = clientHeaders(env);
  let res: Response;
  try {
    res = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers,
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
  } catch (e) {
    throw new HardcoverError('upstream', `Token request failed: ${(e as Error).message}`);
  }
  const body = (await res.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  } | null;
  if (!res.ok || !body?.access_token || !body.refresh_token || typeof body.expires_in !== 'number') {
    if (body?.error === 'invalid_grant') throw new HardcoverError('unauthorized', 'invalid_grant');
    throw new HardcoverError('upstream', `Token endpoint returned ${res.status}${body?.error ? ` (${body.error})` : ''}`);
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: now() + body.expires_in * 1000,
  };
}

export function exchangeCode(
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch,
  opts: TokenRequestOptions = {},
): Promise<TokenSet> {
  return requestTokens(
    { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: callbackUrl(opts.env) },
    fetchImpl,
    opts,
  );
}

export function refreshTokens(
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
  opts: TokenRequestOptions = {},
): Promise<TokenSet> {
  return requestTokens({ grant_type: 'refresh_token', refresh_token: refreshToken }, fetchImpl, opts);
}

export async function revokeToken(refreshToken: string, fetchImpl: typeof fetch = fetch, env: Env = process.env) {
  const res = await fetchImpl(REVOKE_URL, {
    method: 'POST',
    headers: clientHeaders(env),
    body: new URLSearchParams({ token: refreshToken, token_type_hint: 'refresh_token' }).toString(),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new HardcoverError('upstream', `Revoke returned ${res.status}`);
}
