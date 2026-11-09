import { requireEnv, revokeToken } from '@/lib/auth/oauth';
import { getSession } from '@/lib/auth/session';

function appOrigin(): string | null {
  try {
    return new URL(requireEnv('APP_URL')).origin;
  } catch (e) {
    console.error('logout: APP_URL is missing or invalid', e);
    return null;
  }
}

export async function POST(request: Request) {
  const origin = appOrigin();
  if (!origin) return Response.json({ error: 'misconfigured' }, { status: 500 });
  if (request.headers.get('origin') !== origin) {
    return new Response('Forbidden', { status: 403 });
  }
  const session = await getSession();
  if (session.refreshToken) {
    // Best effort: the cookie is destroyed regardless.
    await revokeToken(session.refreshToken).catch(() => {});
  }
  session.destroy();
  return new Response(null, { status: 204 });
}
