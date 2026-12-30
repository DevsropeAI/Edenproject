import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DiscoverySection, ProfessionalCards } from '@/components/discovery';
import { IdeaGrid } from '@/components/idea-grid';
import { getDirectory, getIdeas, getServices, requestUrl, serviceImage } from '@/lib/discovery';
import {absoluteUrl} from '@/lib/service-seo';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, services] = await Promise.all([params, getServices()]);
  const service=services?.find(service=>service.id===id);
  return { title: service?.title ?? 'Services',description:service?.description||`Find ${service?.title||'service'} professionals and browse their profiles and portfolios on QualityCopilot.`,alternates:{canonical:absoluteUrl('/services/'+encodeURIComponent(id))} };
}

export default async function ServiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, services, directory, ideas] = await Promise.all([params, getServices(), getDirectory(), getIdeas()]);
  if (!services) return <p className="discovery-empty">Services could not load. Please try again shortly.</p>;
  const service = services.find(item => item.id === id);
  if (!service) notFound();
  const professionals = directory?.professionals.filter(pro => pro.serviceIds.includes(service.id)) ?? [];
  const work = ideas.filter(idea => idea.professional?.serviceIds.includes(service.id));
  const image = serviceImage(service);
  return <div className="discovery">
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
