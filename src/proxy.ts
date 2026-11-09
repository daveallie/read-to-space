import { NextResponse, type NextRequest } from 'next/server';

// Optimistic: only checks the cookie exists. /api/library still validates it, and a stale one shows the "login expired" banner.
export function proxy(request: NextRequest) {
  const devToken = process.env.NODE_ENV === 'development' && !!process.env.HARDCOVER_DEV_TOKEN;
  const signedIn = devToken || request.cookies.has('rts_session');
  const { pathname } = request.nextUrl;
  if (pathname === '/' && signedIn) return NextResponse.redirect(new URL('/stack', request.url));
  if (pathname === '/stack' && !signedIn) return NextResponse.redirect(new URL('/', request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/stack'],
};
