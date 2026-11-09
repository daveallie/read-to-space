import { NextResponse } from 'next/server';
import { buildAuthorizeUrl, callbackUrl, createPkce, randomToken } from '@/lib/auth/oauth';
import { getOAuthFlow } from '@/lib/auth/session';

export async function GET() {
  // cookies() before any randomness keeps this handler request-time under Cache Components.
  const flow = await getOAuthFlow();
  const { verifier, challenge } = await createPkce();
  const state = randomToken();
  flow.verifier = verifier;
  flow.state = state;
  await flow.save();
  return NextResponse.redirect(
    buildAuthorizeUrl({
      clientId: process.env.HARDCOVER_CLIENT_ID as string,
      redirectUri: callbackUrl(),
      state,
      challenge,
    }),
  );
}
