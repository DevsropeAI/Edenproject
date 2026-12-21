import {NextResponse,type NextRequest} from 'next/server';
import {funnelConfig,funnelPrefix} from './lib/sales-funnel/source';

export async function proxy(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next();
  if (!(await funnelConfig())) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = funnelPrefix;
  return NextResponse.rewrite(url);
}

export const config = {matcher:['/']};
