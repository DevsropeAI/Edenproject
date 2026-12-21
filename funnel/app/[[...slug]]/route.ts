import {backendUrl,funnelConfig,funnelPrefix} from '@/lib/sales-funnel/source';
import {funnelPageResponse} from '@/lib/sales-funnel/site';

type Context = {params: Promise<{slug?: string[]}>};
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

export async function GET(request: Request,context: Context) {
  const parts = (await context.params).slug ?? [];
  if (parts.length && (parts[0] !== 'sales-funnel' || parts.length > 2)) {
    return new Response('Page unavailable.',{status:404,headers});
  }
  const slug = parts[1] ?? '';
  const config = await funnelConfig();
  if (!config) return new Response('The sales funnel is currently unavailable.',{status:slug?404:503,headers});
  if (slug==='sitemap.xml') {
    const origin = new URL(process.env.SALES_FUNNEL_PUBLIC_URL || request.url).origin;
    const urls = [origin+'/',...Object.keys(config.services).map(key=>origin+funnelPrefix+'/'+key)];
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
      urls.map(item=>'<url><loc>'+item+'</loc></url>').join('')+'</urlset>',
    {headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
  }
  if (slug && !Object.hasOwn(config.services,slug)) return new Response('Page unavailable.',{status:404,headers});
  return funnelPageResponse(request,config,slug);
}

export async function POST(request: Request,context: Context) {
  if ((await context.params).slug?.join('/') !== 'sales-funnel/submit') return new Response('Page unavailable.',{status:404,headers});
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
