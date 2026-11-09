import { requireEnv, revokeToken } from '@/lib/auth/oauth';
import { getSession } from '@/lib/auth/session';

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(requireEnv('APP_URL')).origin) {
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
