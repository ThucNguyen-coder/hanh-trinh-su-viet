import { NextResponse, type NextRequest } from 'next/server';

/**
 * Sends guests to the login page before a private page is shown at all. This is
 * only for comfort: the API checks the session and role of every request.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has('svh_session')) {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
  const url = new URL('/dang-nhap', request.url);
  url.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/choi/:path*', '/quan-tri/:path*', '/xem-truoc/:path*', '/ho-so', '/bo-suu-tap'],
};
