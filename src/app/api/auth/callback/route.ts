import { NextResponse, type NextRequest } from 'next/server';
import { HardcoverError } from '@/lib/hardcover/client';
import { exchangeCode, ISSUER, requireEnv } from '@/lib/auth/oauth';
import { JUST_LOGGED_IN } from '@/lib/auth/loginMarker';
import { getOAuthFlow, getSession } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const flow = await getOAuthFlow();
  const { verifier, state: expectedState } = flow;
  flow.destroy();

  const appUrl = requireEnv('APP_URL');
  const params = request.nextUrl.searchParams;
  if (params.has('error')) {
    return NextResponse.redirect(new URL('/?login=denied', appUrl));
  }
  const code = params.get('code');
  if (!verifier || !expectedState || params.get('state') !== expectedState || !code) {
    return new Response('Sign-in failed: invalid or expired state. Please try again.', { status: 400 });
  }
  // RFC 9207 mix-up defence; Hardcover always sends iss.
  if (params.get('iss') !== ISSUER) {
    return new Response('Sign-in failed: unexpected issuer.', { status: 400 });
  }

  try {
    const tokens = await exchangeCode(code, verifier);
    const session = await getSession();
    session.accessToken = tokens.accessToken;
    session.refreshToken = tokens.refreshToken;
    session.expiresAt = tokens.expiresAt;
    await session.save();
  } catch (e) {
    if (!(e instanceof HardcoverError)) throw e;
    if (e.kind === 'unauthorized') {
      return new Response('Sign-in failed: the authorization code was rejected. Please try again.', { status: 400 });
    }
    return new Response('Sign-in failed: Hardcover is unavailable. Please try again.', { status: 502 });
  }
  return NextResponse.redirect(new URL(`/stack?${JUST_LOGGED_IN}`, appUrl));
}
