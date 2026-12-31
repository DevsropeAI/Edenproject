import type {Service} from './discovery';
import type {ContractorProfile,ContractorProject} from './contractor-source';

export function siteOrigin(){
  const url=new URL(process.env.SITE_URL||'https://qualitymaterials.ca');
  if(!['http:','https:'].includes(url.protocol))throw Error('SITE_URL must be an HTTP(S) URL.');
  return url.origin;
}
export const absoluteUrl=(path:string)=>new URL(path,siteOrigin()).href;
export const searchIndexingEnabled=()=>process.env.SEARCH_INDEXING_ENABLED==='true';
export const sitemapEnabled=()=>searchIndexingEnabled()&&process.env.SITEMAP_ENABLED==='true';
export const contractorServiceUrl=(slug:string,service:Pick<Service,'id'|'title'>)=>`/${encodeURIComponent(slug)}#service-${encodeURIComponent(service.id)}`;
export const jsonLd=(value:unknown)=>JSON.stringify(value).replace(/</g,'\\u003c');
const words=(value:string)=>value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function relevantProjects(contractor:ContractorProfile,service:Service):ContractorProject[]{
  const title=words(service.title),tokens=title.split(' ').filter(word=>!['service','services','and','the','for'].includes(word));
  const lists=contractor.listCategories.filter(list=>words(list.name)===title);
  const linked=new Set(lists.flatMap(list=>list.projectIds));
  return contractor.projects.filter(project=>linked.has(project.id)||[project.name,...project.tags].some(value=>{
    const normalized=' '+words(value)+' ';
    return tokens.length>0&&tokens.every(token=>normalized.includes(' '+token+' '));
  }));
}
