import type {Service} from './discovery';
import {projectMatchesService,serviceKey} from '../../shared/service-taxonomy.mjs';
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
export function relevantProjects(contractor:ContractorProfile,service:Service):ContractorProject[]{
  const lists=contractor.listCategories.filter(list=>serviceKey(list.name)===serviceKey(service.title));
  const linked=new Set(lists.flatMap(list=>list.projectIds));
  return contractor.projects.filter(project=>linked.has(project.id)||projectMatchesService(project,service,{supplier:contractor.slug==='quality-material',junk:contractor.slug==='qualityjunkdisposal'}));
}
