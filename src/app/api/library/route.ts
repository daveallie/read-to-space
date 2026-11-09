import { unstable_rethrow } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { getAccessToken } from '@/lib/auth/token';
import { HardcoverError } from '@/lib/hardcover/client';
import { fetchLibrary } from '@/lib/hardcover/fetchLibrary';
import { normaliseLibrary } from '@/lib/hardcover/normalise';

export const maxDuration = 60;

const headers = { 'Cache-Control': 'private, no-store' };

// Always return a Response: a thrown error drops cookie writes, losing a just-rotated refresh token.
export async function GET() {
  try {
    const session = await getSession();
    const token = await getAccessToken(session);
    const raw = await fetchLibrary(token);
    return Response.json(normaliseLibrary(raw, new Date().toISOString()), { headers });
  } catch (e) {
    unstable_rethrow(e);
    if (!(e instanceof HardcoverError)) {
      console.error('library route failed', e);
      return Response.json({ error: 'upstream' }, { status: 502, headers });
    }
    switch (e.kind) {
      case 'unauthorized':
        return Response.json({ error: 'unauthorized' }, { status: 401, headers });
      case 'rate_limited':
        return Response.json({ error: 'rate_limited', retryAfter: e.retryAfter }, { status: 503, headers });
      case 'upstream':
        return Response.json({ error: 'upstream' }, { status: 502, headers });
    }
  }
}
