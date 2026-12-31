import { ProfessionalCards } from '@/components/discovery';
import { PageHead } from '@/components/shared';
import { getDirectory, getIdeas, getServices, matches, param } from '@/lib/discovery';
export const metadata = { title: 'Find Professionals',alternates:{canonical:'/professionals'},robots:{index:false,follow:true} };
export default async function Professionals({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, directory, ideas, catalog] = await Promise.all([searchParams, getDirectory(), getIdeas(), getServices()]);
  const services = catalog ?? [];
  const titles = new Map(services.map(service => [service.id, service.title]));
  const query = param(params.q);
  const area = param(params.area);
  const serviceId = param(params.service);
  const results = directory?.professionals.filter(pro =>
    (!serviceId || pro.serviceIds.includes(serviceId)) && matches(query, pro.name, pro.category, ...pro.areas, ...pro.serviceIds.map(id => titles.get(id) ?? '')) &&
    (!area || pro.areas.some(name => matches(area, name)))
  );
  return <div className="discovery">
    <PageHead title="Find a professional" description="Search by service and area to find people who can help with your project." />
    <form className="discovery-search discovery-pro-filter" action="/professionals" role="search">
      <input type="search" name="q" aria-label="Name or specialty" placeholder="Name or specialty" defaultValue={query} maxLength={150} />
      <input type="search" name="area" aria-label="City or service area" placeholder="City or service area" defaultValue={area} maxLength={150} />
      <select name="service" aria-label="Service" defaultValue={serviceId}><option value="">All services</option>{services.map(service => <option key={service.id} value={service.id}>{service.title}</option>)}</select>
      <button type="submit" className="btn dark">Search</button>
    </form>
    <div className="discovery-section">
      {results?.length ? <ProfessionalCards professionals={results} services={services} ideas={ideas} selectedService={services.find(s=>s.id===serviceId)} /> : <p className="discovery-empty">{directory ? 'No matching professionals found.' : 'Professionals could not load. Please try again shortly.'}</p>}
    </div>
  </div>;
}
