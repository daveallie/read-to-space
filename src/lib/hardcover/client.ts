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

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message?: string; extensions?: { code?: string } }[];
  error?: string;
}

export async function hardcoverQuery<T>(
  token: string,
  query: string,
  variables: object = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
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
    });
  } catch (e) {
    throw new HardcoverError('upstream', e instanceof Error ? e.message : 'network error');
  }

  const body = (await res.json().catch(() => ({}))) as GraphQLResponse<T>;
  const code = body.errors?.[0]?.extensions?.code;
  const message = body.errors?.[0]?.message ?? body.error;

  if (res.status === 401 || code === 'invalid-jwt') throw new HardcoverError('unauthorized', message);
  if (res.status === 429 || (res.status === 403 && message?.includes('request_exceeds_capacity'))) {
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
