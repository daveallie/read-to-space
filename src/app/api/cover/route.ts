import { COVER_HOSTS } from '@/lib/hardcover/coverHosts';

const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

const bad = (status: number) => new Response(null, { status });

function parseCoverUrl(raw: string | null): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const plain = url.port === '' && url.username === '' && url.password === '';
    return plain && url.protocol === 'https:' && COVER_HOSTS.includes(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

async function readCapped(res: Response): Promise<Uint8Array | null> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export async function GET(request: Request) {
  const url = parseCoverUrl(new URL(request.url).searchParams.get('u'));
  if (!url) return bad(400);

  // Manual so a redirect can't carry the fetch off the allowlisted host.
  let upstream: Response;
  try {
    upstream = await fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  } catch {
    return bad(502);
  }
  if (upstream.status >= 300 && upstream.status < 400) return bad(502);
  if (!upstream.ok) return bad(upstream.status);

  const type = upstream.headers.get('content-type') ?? '';
  if (!IMAGE_TYPES.has(type.split(';')[0].trim().toLowerCase())) return bad(415);
  if (Number(upstream.headers.get('content-length')) > MAX_BYTES) return bad(413);

  const body = await readCapped(upstream);
  if (!body) return bad(413);

  return new Response(body as BodyInit, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
