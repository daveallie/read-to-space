export const COVER_HOSTS: string[] = ['assets.hardcover.app'];

export function coverSrc(url: string | null): string | null {
  return url ? `/api/cover?u=${encodeURIComponent(url)}` : null;
}
