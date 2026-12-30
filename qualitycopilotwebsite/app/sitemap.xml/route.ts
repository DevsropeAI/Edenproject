import {sitemapUrls,sitemapPageSize,xmlEscape} from '@/lib/sitemap-source';
import {absoluteUrl,sitemapEnabled} from '@/lib/service-seo';
export const dynamic='force-dynamic';
export async function GET(){
  if(!sitemapEnabled())return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
  try{
    const urls=await sitemapUrls(),count=Math.ceil(urls.length/sitemapPageSize);
    return new Response('<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Array.from({length:count},(_,i)=>'<sitemap><loc>'+xmlEscape(absoluteUrl('/sitemaps/'+i))+'</loc></sitemap>').join('')+'</sitemapindex>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300'}});
  }catch{return new Response('Sitemap temporarily unavailable',{status:503,headers:{'Retry-After':'300','Cache-Control':'no-store'}});}
}
