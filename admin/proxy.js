import { NextResponse } from 'next/server';
import { sessionCookie, validSession } from './admin-auth';

export function proxy(request) {
  if(
    request.nextUrl.pathname==='/project-management'||
    request.nextUrl.pathname.startsWith('/team-board/')
  ){
    const response=NextResponse.next();

    response.headers.set('Cache-Control','private, no-store');
    response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
    response.headers.set('Referrer-Policy','no-referrer');
    response.headers.set('X-Frame-Options','DENY');

    return response;
  }
  if (validSession(request.cookies.get(sessionCookie)?.value)) return NextResponse.next();
  if (request.method !== 'GET') {
    return new NextResponse('Admin sign-in required.', { status: 401 });
  }
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: [
    '/',
    '/operations/:path*',
    '/security',
    '/sales-funnel/:path*',
    '/contractors/:path*',
    '/website-projects/:path*',
    '/team/:path*',
    '/subcontractor-applications/:path*',
    '/team-board/:path*',
    '/project-management'
  ]
};
