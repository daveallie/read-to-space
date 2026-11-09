export class HardcoverError extends Error {
  name = 'HardcoverError';

  constructor(
    public kind: 'unauthorized' | 'rate_limited' | 'upstream',
    message?: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

const ENDPOINT = 'https://api.hardcover.app/v1/graphql';
const DEFAULT_RETRY_AFTER_S = 5;
export const REQUEST_TIMEOUT_MS = 25_000;

interface GraphQLResponse<T> {
  data?: T;
  errors?: (string | { message?: string; extensions?: { code?: string } } | null)[];
  error?: string;
  message?: string;
}

export async function hardcoverQuery<T>(
  token: string,
  query: string,
  variables: object = {},
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const signal = AbortSignal.timeout(timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        'user-agent': 'ReadToSpace/1.0',
      },
      body: JSON.stringify({ query, variables }),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw new HardcoverError('upstream', `timed out after ${timeoutMs} ms`);
    throw new HardcoverError('upstream', e instanceof Error ? e.message : 'network error');
  }

  const body = (await res.json().catch(() => ({}))) as GraphQLResponse<T>;
  if (signal.aborted) throw new HardcoverError('upstream', `timed out after ${timeoutMs} ms`);
  const first = body.errors?.[0];
  const code = first && typeof first === 'object' ? first.extensions?.code : undefined;
  const message = (typeof first === 'string' ? first : first?.message) ?? body.error ?? body.message;

  if (res.status === 401 || code === 'invalid-jwt') throw new HardcoverError('unauthorized', message);
  // 403 request_exceeds_capacity is deliberately 'upstream': the request can never fit, so retrying is futile.
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after'));
    throw new HardcoverError(
      'rate_limited',
      message,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : DEFAULT_RETRY_AFTER_S,
    );
  }
  if (!res.ok) throw new HardcoverError('upstream', message ?? `HTTP ${res.status}`);
  if (body.errors?.length || !body.data) throw new HardcoverError('upstream', message ?? 'empty response');
  return body.data;
}
