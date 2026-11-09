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
