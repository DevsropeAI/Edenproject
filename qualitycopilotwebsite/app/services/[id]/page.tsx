import Link from 'next/link';
import {projectMatchesService} from '../../../../shared/service-taxonomy.mjs';
import { notFound, permanentRedirect } from 'next/navigation';
import { DiscoverySection, ProfessionalCards } from '@/components/discovery';
import { IdeaGrid } from '@/components/idea-grid';
import { getDirectory, getIdeas, getServices, resolveService, requestUrl, serviceImage } from '@/lib/discovery';
import {absoluteUrl,jsonLd} from '@/lib/service-seo';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, services] = await Promise.all([params, getServices()]);
  const service=await resolveService(id);
  const directory=await getDirectory();const hasProviders=directory?.professionals.some(p=>p.serviceIds.includes(service?.id??''));
  return { title: service?.title ?? 'Services',description:service?.description||`Find ${service?.title||'service'} professionals and browse their profiles and portfolios on Quality Materials.`,alternates:{canonical:absoluteUrl('/services/'+encodeURIComponent(service?.id??id))},...(!hasProviders?{robots:{index:false,follow:true}}:{}) };
}

export default async function ServiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, services, directory, ideas] = await Promise.all([params, getServices(), getDirectory(), getIdeas()]);
  if (!services) return <p className="discovery-empty">Services could not load. Please try again shortly.</p>;
  const service = await resolveService(id);
  if (!service) notFound();
  if(service.id!==id)permanentRedirect('/services/'+encodeURIComponent(service.id));
  const professionals = directory?.professionals.filter(pro => pro.serviceIds.includes(service.id)) ?? [];
  const work = ideas.filter(idea => idea.professional && projectMatchesService({name:idea.title,tags:idea.topics},service,{supplier:idea.professional.slug==='quality-material',junk:idea.professional.slug==='qualityjunkdisposal'}));
  const image = serviceImage(service);
  return <div className="discovery">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:absoluteUrl('/')},{'@type':'ListItem',position:2,name:'Services',item:absoluteUrl('/services')},{'@type':'ListItem',position:3,name:service.title,item:absoluteUrl('/services/'+encodeURIComponent(service.id))}]})}}/>
    <Link className="discovery-back" href="/services">← All services</Link>
    <section className={image ? 'discovery-service-detail with-image' : 'discovery-service-detail'}>
      <div>
        {service.categoryName && <p>{service.categoryName}</p>}<h1>{service.title}</h1>
        {service.description && <p>{service.description}</p>}
        <a className="btn dark" href={requestUrl(service.id)}>Request this service <span aria-hidden="true">↗</span></a>
      </div>
      {image && <img src={image} alt="" />}
    </section>
    <DiscoverySection title="Professionals offering this service">
      {professionals.length ? <ProfessionalCards professionals={professionals} services={services} ideas={ideas} selectedService={service} /> : <p className="discovery-empty">{directory ? 'No published professionals offer this service yet. You can still submit a request.' : 'Professionals could not load. Please try again shortly.'}</p>}
    </DiscoverySection>
    {work.length > 0 && <DiscoverySection title="Projects by these professionals"><IdeaGrid ideas={work} /></DiscoverySection>}
  </div>;
}
