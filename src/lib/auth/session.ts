import { getIronSession, type IronSession, type SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';

export interface SessionData {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

export interface OAuthFlowData {
  verifier?: string;
  state?: string;
}

const SESSION_MAX_AGE = 180 * 24 * 60 * 60;
const OAUTH_MAX_AGE = 600;

function options(cookieName: string, maxAge: number): SessionOptions {
  return {
    cookieName,
    password: process.env.SESSION_SECRET as string,
    ttl: maxAge,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    },
  };
}

export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), options('rts_session', SESSION_MAX_AGE));
}

export async function getOAuthFlow(): Promise<IronSession<OAuthFlowData>> {
  return getIronSession<OAuthFlowData>(await cookies(), options('rts_oauth', OAUTH_MAX_AGE));
}
