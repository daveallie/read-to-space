import { describe, expect, test } from 'vitest';
import { hardcoverQuery } from '@/lib/hardcover/client';

function fakeFetch(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return Object.assign(impl, { calls });
}

describe('hardcoverQuery', () => {
  test('401 → unauthorized', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(401))).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  test('invalid-jwt GraphQL error → unauthorized', async () => {
    const f = fakeFetch(200, { errors: [{ message: 'x', extensions: { code: 'invalid-jwt' } }] });
    await expect(hardcoverQuery('t', 'q', {}, f)).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  test('429 → rate_limited with retryAfter', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(429, {}, { 'retry-after': '7' }))).rejects.toMatchObject({
      kind: 'rate_limited',
      retryAfter: 7,
    });
  });

  test('429 without header defaults retryAfter to 5', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(429))).rejects.toMatchObject({
      kind: 'rate_limited',
      retryAfter: 5,
    });
  });

  test('403 request_exceeds_capacity → upstream (never retryable)', async () => {
    const f = fakeFetch(403, { errors: ['request_exceeds_capacity'], message: 'too many fields' });
    await expect(hardcoverQuery('t', 'q', {}, f)).rejects.toMatchObject({
      kind: 'upstream',
      message: 'request_exceeds_capacity',
    });
  });

  test('other non-2xx and GraphQL errors → upstream', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(500))).rejects.toMatchObject({ kind: 'upstream' });
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(200, { errors: [{ message: 'bad' }] }))).rejects.toMatchObject({
      kind: 'upstream',
      message: 'bad',
    });
  });

  test('null entry in errors → upstream, not TypeError', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(200, { errors: [null] }))).rejects.toMatchObject({
      kind: 'upstream',
    });
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(401, { errors: [null] }))).rejects.toMatchObject({
      kind: 'unauthorized',
    });
  });

  test('times out a hung request → upstream', async () => {
    const hang = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
      })) as unknown as typeof fetch;
    await expect(hardcoverQuery('t', 'q', {}, hang, 20)).rejects.toMatchObject({ kind: 'upstream' });
  });

  test('passes a 25s abort signal by default', async () => {
    const f = fakeFetch(200, { data: {} });
    await hardcoverQuery('t', 'q', {}, f);
    expect(f.calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  test('returns data on success', async () => {
    await expect(hardcoverQuery('t', 'q', {}, fakeFetch(200, { data: { a: 1 } }))).resolves.toEqual({ a: 1 });
  });

  test('sends bearer and user agent', async () => {
    const f = fakeFetch(200, { data: {} });
    await hardcoverQuery('tok', 'query { me { id } }', { x: 1 }, f);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe('https://api.hardcover.app/v1/graphql');
    const headers = f.calls[0].init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer tok');
    expect(headers['user-agent']).toBe('ReadToSpace/1.0');
    expect(JSON.parse(f.calls[0].init.body as string)).toEqual({ query: 'query { me { id } }', variables: { x: 1 } });
  });
});
