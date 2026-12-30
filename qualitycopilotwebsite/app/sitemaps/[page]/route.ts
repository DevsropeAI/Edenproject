import {sitemapUrls,sitemapPageSize,xmlEscape} from '@/lib/sitemap-source';
import {sitemapEnabled} from '@/lib/service-seo';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{page:string}>}){
  if(!sitemapEnabled())return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
  const {page}=await params;
  if(!/^(0|[1-9]\d{0,6})$/.test(page))return new Response('Not found',{status:404});
  try{
    const urls=(await sitemapUrls()).slice(Number(page)*sitemapPageSize,(Number(page)+1)*sitemapPageSize);
    if(!urls.length)return new Response('Not found',{status:404});
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>'<url><loc>'+xmlEscape(url)+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300'}});
  }catch{return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'300','Cache-Control':'no-store'}});}
}
