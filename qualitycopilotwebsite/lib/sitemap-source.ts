import {getDirectory,getServices} from './discovery';
import {absoluteUrl} from './service-seo';
import {mediaIdPattern,contractorSlugPattern,contractorProjectUrl} from './contractor-source';
export const sitemapPageSize=5000;
export async function sitemapUrls(){
  const [directory,services]=await Promise.all([getDirectory(),getServices()]);
  // A failed backend read must not silently publish an empty sitemap.
  if(!directory||!services)throw Error('Public catalogue temporarily unavailable.');
  const profiles=directory.professionals.filter(p=>contractorSlugPattern.test(p.slug));
  const slugs=new Set(profiles.map(p=>p.slug));
  const paths=['/','/services','/ideas','/shop','/projects',...services.filter(s=>profiles.some(p=>p.serviceIds.includes(s.id))).map(s=>'/services/'+encodeURIComponent(s.id)),...profiles.map(p=>'/'+p.slug),...directory.projects.filter(p=>slugs.has(p.slug)&&mediaIdPattern.test(p.id)).map(p=>contractorProjectUrl(p.slug,p.id))];
  return [...new Set(paths)].sort().map(absoluteUrl);
}
export const xmlEscape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
