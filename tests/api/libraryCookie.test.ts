import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const jar = vi.hoisted(() => new Map<string, string>());
const normaliseLibrary = vi.hoisted(() => vi.fn());
const fetchLibrary = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
  }),
}));
vi.mock('@/lib/hardcover/fetchLibrary', () => ({ fetchLibrary }));
vi.mock('@/lib/hardcover/normalise', () => ({ normaliseLibrary }));

const { getSession } = await import('@/lib/auth/session');
const { GET } = await import('@/app/api/library/route');

beforeEach(async () => {
  jar.clear();
  vi.stubEnv('SESSION_SECRET', 'x'.repeat(40));
  vi.stubEnv('HARDCOVER_CLIENT_ID', 'cid');
  vi.stubEnv('HARDCOVER_CLIENT_SECRET', 'sec');
  const s = await getSession();
  s.refreshToken = 'rt-old';
  await s.save();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 3600 })),
  );
  fetchLibrary.mockResolvedValue({ raw: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('an unexpected error after a token rotation still responds (502) with the rotated cookie', async () => {
  const before = jar.get('rts_session');
  normaliseLibrary.mockImplementation(() => {
    throw new TypeError('boom');
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await GET();
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'upstream' });
  expect(jar.get('rts_session')).not.toBe(before);
  expect((await getSession()).refreshToken).toBe('rt-new');
});
