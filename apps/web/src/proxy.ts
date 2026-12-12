import { NextResponse, type NextRequest } from 'next/server';

/**
 * Cheap gate for signed-in pages: no session cookie → /login. The API still validates the
 * session; an expired cookie is caught client-side when /me returns 401.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.has('hl_session')) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  // Keep the query (e.g. /upgrade?trigger=pricing_page) so the user lands where they meant to.
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/insights/:path*',
    '/upgrade/:path*',
    '/settings/:path*',
    '/onboarding/:path*',
    '/admin/:path*',
  ],
};
