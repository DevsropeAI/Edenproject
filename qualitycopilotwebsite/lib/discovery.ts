import { cache } from 'react';
import {canonicalServices,serviceKey,projectMatchesService} from '../../shared/service-taxonomy.mjs';
import { apiBase, contractorProjectUrl, mediaUrl } from './contractor-source';
import { getProjects } from './project-source';

export type Service = {
  id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  categoryName?: string;
};
export type Professional = {
  slug: string;
  name: string;
  category: string;
  hasLogo: boolean;
  serviceIds: string[];
  areas: string[];
  cover?: string;
  rating?: number;
  reviewCount?: number;
  description?: string;
};
type Directory = {
  professionals: Professional[];
  projects: { id: string; slug: string; name: string; image: string; tags: string[] }[];
};
export type Idea = {
  id: string;
  title: string;
  image: string;
  href: string;
  topics: string[];
  professional?: Professional;
};

async function read<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiBase()}/${path}`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as T;
  } catch (error) {
    console.error(`[discovery] ${path}`, error);
    return null;
  }
}

export const getServices = cache(async () => {const services=await read<Service[]>('services');return services?canonicalServices(services):null;});
export const resolveService = cache(async (id:string) => {
  const raw=await read<Service[]>('services');const original=raw?.find(s=>s.id===id);
  return original?canonicalServices(raw??[]).find(s=>serviceKey(s.title)===serviceKey(original.title)):undefined;
});
export const getDirectory = cache(async () => {
  const [directory,raw]=await Promise.all([read<Directory>('public-contractors'),read<Service[]>('services')]);
  if(!directory||!raw)return directory;
  const canonical=canonicalServices(raw),byId=new Map(raw.map(s=>[s.id,s]));
  for(const pro of directory.professionals){
    const work=directory.projects.filter(p=>p.slug===pro.slug);
    pro.serviceIds=canonical.filter(service=>pro.serviceIds.some(id=>serviceKey(byId.get(id)?.title)===serviceKey(service.title))||work.some(project=>projectMatchesService(project,service,{supplier:pro.slug==='quality-material',junk:pro.slug==='qualityjunkdisposal'}))).map(s=>s.id);
  }
  return directory;
});
export const getIdeas = cache(async (): Promise<Idea[]> => {
  const [directory, projects] = await Promise.all([getDirectory(), getProjects()]);
  const professionals = new Map(directory?.professionals.map(pro => [pro.slug, pro]));
  return [
    ...(directory?.projects ?? []).map(project => ({
      id: `contractor:${project.slug}:${project.id}`,
      title: project.name,
      href: contractorProjectUrl(project.slug, project.id),
      image: mediaUrl(project.slug, project.image),
      topics: project.tags,
      professional: professionals.get(project.slug),
    })),
    ...projects.map(project => ({
      id: project.id,
      title: project.title,
      href: `/projects/${encodeURIComponent(project.id)}`,
      image: project.image,
      topics: [project.type, project.category, project.description, project.style ?? '', project.designer ?? '', ...project.gallery.map(photo => photo.caption ?? '')],
    })),
  ];
});

export function serviceImage(service: Service) {
  const url = service.imageUrl || '';
  if (/^\/api\/service-images\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(url)) return url.slice(4);
  if (/^https?:\/\//i.test(url)) return url;
  return null;
}

export function servicePreviewImage(service: Service) {
  const image = serviceImage(service);
  if (image) return image;
  const subject = `${service.title} ${service.categoryName ?? ''}`.toLowerCase();
  if (/\b(kitchen|cabinet|appliance)/.test(subject)) return '/images/kitchen.webp';
  if (/\b(bath|plumb)/.test(subject)) return '/images/bathroom.webp';
  if (/\b(landscap|garden|lawn|patio|deck)/.test(subject)) return '/images/garden.webp';
  if (/\b(interior|paint|floor|architect)/.test(subject)) return '/images/living.webp';
  if (/\b(roof|exterior|siding|renovat|build|construct)/.test(subject)) return '/images/modern-home.webp';
  return null;
}

export const customerApp = (process.env.CUSTOMER_APP_URL || 'https://customer.qualitycopilot.ca').replace(/\/$/, '');
export const requestUrl = (id: string) => `${customerApp}/request-service/${encodeURIComponent(id)}`;
export const serviceUrl = (id: string) => `/services/${encodeURIComponent(id)}`;
export const param = (value?: string | string[]) => typeof value === 'string' ? value.trim().slice(0, 150) : '';

export function matches(query: string, ...values: string[]) {
  const haystack = values.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every(word => haystack.includes(word));
}
