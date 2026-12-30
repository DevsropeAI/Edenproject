import Link from 'next/link';
import { type Idea, type Professional, type Service, serviceImage, servicePreviewImage, serviceUrl } from '@/lib/discovery';
import { Icon } from './icons';
import {contractorServiceUrl} from '@/lib/service-seo';

export function SearchBox({ action = '/search', query = '', label = 'Search services, ideas or professionals' }: { action?: string; query?: string; label?: string }) {
  return <form className="discovery-search" action={action} role="search">
    <input type="search" name="q" aria-label={label} placeholder={label} defaultValue={query} maxLength={150} />
    <button className="btn dark" type="submit">Search</button>
  </form>;
}

export function DiscoverySection({ title, href, linkText, children }: { title: string; href?: string; linkText?: string; children: React.ReactNode }) {
  return <section className="discovery-section">
    <div className="discovery-heading"><h2>{title}</h2>{href && <Link href={href}>{linkText} <span aria-hidden="true">↗</span></Link>}</div>
    {children}
  </section>;
}

export function ServiceCards({ services, compact = false, preview = false }: { services: Service[]; compact?: boolean; preview?: boolean }) {
  return <div className={compact ? 'discovery-services discovery-services-rail' : 'discovery-services'}>
    {services.map(service => {
      const image = preview ? servicePreviewImage(service) : serviceImage(service);
      return <Link className="discovery-service" key={service.id} href={serviceUrl(service.id)}>
        {image ? <img src={image} alt="" loading="lazy" /> : preview ? <span className="service-preview-placeholder"><Icon name="tools" /></span> : null}
        <div>{service.categoryName && <small>{service.categoryName}</small>}<h3>{service.title}</h3></div>
        <span aria-hidden="true">↗</span>
      </Link>;
    })}
  </div>;
}

export function ProfessionalCards({ professionals, ideas, services, selectedService }: { professionals: Professional[]; ideas: Idea[]; services: Service[]; selectedService?:Service }) {
  const covers = new Map<string, string>();
  for (const idea of ideas) {
    const slug = idea.professional?.slug;
    if (slug && !covers.has(slug)) covers.set(slug, idea.image);
  }
  const titles = new Map(services.map(service => [service.id, service.title]));
  return <div className="discovery-professionals">{professionals.map(pro => {
    const cover = covers.get(pro.slug);
    const offerings = pro.serviceIds.map(id => titles.get(id)).filter(Boolean);
    return <article className="discovery-pro" key={pro.slug}>
      {cover && <Link href={`/${pro.slug}`} aria-label={pro.name}><img className="discovery-pro-cover" src={cover} alt="" loading="lazy" /></Link>}
      <div className="discovery-pro-body">
        <div className="discovery-pro-name">
          {pro.hasLogo && <img src={`/${pro.slug}/logo`} alt="" loading="lazy" />}
          <div><h3><Link href={`/${pro.slug}`}>{pro.name}</Link></h3>{pro.category && <p>{pro.category}</p>}</div>
        </div>
        {pro.areas.length > 0 && <p>Serves {pro.areas.slice(0, 3).join(', ')}</p>}
        {offerings.length > 0 && <p>{offerings.slice(0, 4).join(' · ')}</p>}
        <Link className="btn outline" href={selectedService?contractorServiceUrl(pro.slug,selectedService):`/${pro.slug}`}>{selectedService?'View service & portfolio':'View profile'}</Link>
      </div>
    </article>;
  })}</div>;
}
