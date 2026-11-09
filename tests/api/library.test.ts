import { beforeEach, expect, test, vi } from 'vitest';
import { HardcoverError } from '@/lib/hardcover/client';

const getSession = vi.fn();
const getAccessToken = vi.fn();
const fetchLibrary = vi.fn();
const normaliseLibrary = vi.fn();

vi.mock('@/lib/auth/session', () => ({ getSession }));
vi.mock('@/lib/auth/token', () => ({ getAccessToken }));
vi.mock('@/lib/hardcover/fetchLibrary', () => ({ fetchLibrary }));
vi.mock('@/lib/hardcover/normalise', () => ({ normaliseLibrary }));

const { GET, maxDuration } = await import('@/app/api/library/route');

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({});
  getAccessToken.mockResolvedValue('tok');
  fetchLibrary.mockResolvedValue({ raw: true });
});

test('library returns normalised JSON', async () => {
  normaliseLibrary.mockReturnValue({ userId: 1, username: 'u', fetchedAt: 'x', books: [{ id: 'a' }, { id: 'b' }] });
  const res = await GET();
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  expect((await res.json()).books).toHaveLength(2);
  expect(fetchLibrary).toHaveBeenCalledWith('tok');
  expect(normaliseLibrary).toHaveBeenCalledWith({ raw: true }, expect.any(String));
});

test('library maps unauthorized to 401', async () => {
  getAccessToken.mockRejectedValue(new HardcoverError('unauthorized'));
  const res = await GET();
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'unauthorized' });
  expect(res.headers.get('cache-control')).toBe('private, no-store');
});

test('library maps rate_limited to 503 with retryAfter', async () => {
  fetchLibrary.mockRejectedValue(new HardcoverError('rate_limited', undefined, 7));
  const res = await GET();
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ error: 'rate_limited', retryAfter: 7 });
});

test('library maps upstream to 502', async () => {
  fetchLibrary.mockRejectedValue(new HardcoverError('upstream'));
  const res = await GET();
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'upstream' });
});

test('library maps unexpected errors to 502 and logs them', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  normaliseLibrary.mockImplementation(() => {
    throw new TypeError('boom');
  });
  const res = await GET();
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'upstream' });
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test('library allows 60s', () => {
  expect(maxDuration).toBe(60);
});
