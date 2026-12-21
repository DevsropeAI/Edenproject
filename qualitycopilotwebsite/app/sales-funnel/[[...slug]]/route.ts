import {backendUrl,funnelConfig,funnelPrefix} from '@/lib/sales-funnel/source';
import {renderFunnel} from '@/lib/sales-funnel/site';

type Context = {params: Promise<{slug?: string[]}>};
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

export async function GET(request: Request,context: Context) {
  const parts = (await context.params).slug ?? [];
  const slug = parts[0] ?? '';
  const config = await funnelConfig();
  if (!config || parts.length>1) return new Response('Page unavailable.',{status:404,headers});
  const url = new URL(request.url);
  const origin = new URL(process.env.SALES_FUNNEL_PUBLIC_URL || url.origin).origin;
  if (slug==='sitemap.xml') {
    const urls = [origin+'/',...Object.keys(config.services).map(key=>origin+funnelPrefix+'/'+key)];
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
      urls.map(item=>'<url><loc>'+item+'</loc></url>').join('')+'</urlset>',
    {headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
  }
  if (slug && !Object.hasOwn(config.services,slug)) return new Response('Page unavailable.',{status:404,headers});
  return new Response(renderFunnel(config,slug,url.searchParams,origin),{headers:{
    ...headers,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'strict-origin-when-cross-origin',
    'Content-Security-Policy':"default-src 'self'; img-src 'self' https:; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  }});
}

export async function POST(request: Request,context: Context) {
  if ((await context.params).slug?.join('/') !== 'submit') return new Response('Page unavailable.',{status:404,headers});
  if (request.headers.get('sec-fetch-site')==='cross-site' || !request.headers.get('content-type')?.startsWith('application/json')) {
    return Response.json({message:'Invalid request.'},{status:403,headers});
  }
  const max=2_850_000;
  const reader=request.body?.getReader();
  if (!reader) return Response.json({message:'Enter your project details.'},{status:400,headers});
  try {
    const decoder=new TextDecoder();
    let body='',length=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      length+=value.byteLength;
      if (length>max) {
        await reader.cancel();
        return Response.json({message:'Choose a smaller photo.'},{status:413,headers});
      }
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
    const upstream=await fetch(backendUrl()+'/sales-funnel/leads',{method:'POST',body,
      headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(10_000)});
    const result=await upstream.json();
    return Response.json(upstream.status>=500?{message:'The request service is temporarily unavailable.'}:result,{status:upstream.status,headers});
  } catch {
    return Response.json({message:'The request service is temporarily unavailable. Try again shortly.'},{status:503,headers});
  }
}
