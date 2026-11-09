import { afterEach, expect, test, vi } from 'vitest';
import { GET } from '@/app/api/cover/route';
import { coverSrc } from '@/lib/hardcover/coverHosts';

const GOOD = 'https://assets.hardcover.app/books/1/x.jpg';
const req = (u: string) => new Request('http://localhost/api/cover?u=' + encodeURIComponent(u));

function upstream(body: BodyInit | null, init: ResponseInit = {}) {
  const fetchMock = vi.fn(async () => new Response(body, init));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

test('cover rejects other hosts', async () => {
  const f = upstream('x');
  expect((await GET(req('https://evil.example/x.jpg'))).status).toBe(400);
  expect(f).not.toHaveBeenCalled();
});

test('cover rejects lookalike hosts', async () => {
  expect((await GET(req('https://assets.hardcover.app.evil.example/x.jpg'))).status).toBe(400);
});

test('cover rejects http', async () => {
  expect((await GET(req('http://assets.hardcover.app/x.jpg'))).status).toBe(400);
});

test('cover rejects ports and credentials', async () => {
  const f = upstream('x');
  for (const u of [
    'https://assets.hardcover.app:8443/x.jpg',
    'https://u:p@assets.hardcover.app/x.jpg',
    'https://assets.hardcover.app@evil.example/x.jpg',
  ]) {
    expect((await GET(req(u))).status).toBe(400);
  }
  expect(f).not.toHaveBeenCalled();
});

test('cover rejects svg', async () => {
  upstream('<svg/>', { headers: { 'content-type': 'image/svg+xml' } });
  expect((await GET(req(GOOD))).status).toBe(415);
});

test('cover accepts raster types with params in any case', async () => {
  upstream(new Uint8Array([1]), { headers: { 'content-type': 'Image/PNG; charset=binary' } });
  expect((await GET(req(GOOD))).status).toBe(200);
});

test('cover maps fetch failure to 502 and sets a timeout', async () => {
  const f = vi.fn(async () => {
    throw new Error('boom');
  });
  vi.stubGlobal('fetch', f);
  expect((await GET(req(GOOD))).status).toBe(502);
  expect(f).toHaveBeenCalledWith(GOOD, expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

test('cover rejects missing or malformed u', async () => {
  expect((await GET(new Request('http://localhost/api/cover'))).status).toBe(400);
  expect((await GET(req('not a url'))).status).toBe(400);
});

test('cover passes through upstream 404', async () => {
  upstream('nope', { status: 404, headers: { 'content-type': 'text/plain' } });
  expect((await GET(req(GOOD))).status).toBe(404);
});

test('cover rejects non-images', async () => {
  upstream('<html>', { headers: { 'content-type': 'text/html' } });
  expect((await GET(req(GOOD))).status).toBe(415);
});

test('cover rejects oversized declared bodies', async () => {
  upstream('x', { headers: { 'content-type': 'image/jpeg', 'content-length': String(6 * 1024 * 1024) } });
  expect((await GET(req(GOOD))).status).toBe(413);
});

test('cover rejects oversized streamed bodies', async () => {
  upstream(new Uint8Array(5 * 1024 * 1024 + 1), { headers: { 'content-type': 'image/jpeg' } });
  expect((await GET(req(GOOD))).status).toBe(413);
});

test('cover does not follow redirects off-host', async () => {
  const f = upstream(null, { status: 302, headers: { location: 'https://evil.example/x.jpg' } });
  const res = await GET(req(GOOD));
  expect(res.status).toBe(502);
  expect(f).toHaveBeenCalledWith(GOOD, expect.objectContaining({ redirect: 'manual' }));
});

test('cover sets immutable cache headers', async () => {
  upstream(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
  const res = await GET(req(GOOD));
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/jpeg');
  expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, s-maxage=31536000, immutable');
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
});

test('coverSrc encodes the url or returns null', () => {
  expect(coverSrc(null)).toBeNull();
  expect(coverSrc(GOOD)).toBe('/api/cover?u=' + encodeURIComponent(GOOD));
});
