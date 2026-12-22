import Link from 'next/link';
import { SearchBox, ServiceCards } from '@/components/discovery';
import { PageHead } from '@/components/shared';
import { getServices, matches, param } from '@/lib/discovery';

export const metadata = { title: 'Browse services' };
export default async function Services({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [params, services] = await Promise.all([searchParams, getServices()]);
  const query = param(params.q);
  const results = services?.filter(service => matches(query, service.title, service.categoryName ?? '', service.description ?? ''));
  return <div className="discovery compact-discovery compact-shop">
    <PageHead title="Find a service" description="Choose the work you need and discover professionals who offer it." />
    <SearchBox action="/services" label="Search services" query={query} />
    <Link className="discovery-back" href="/shop">Shop materials ↗</Link>
    <div className="discovery-section">
      {results?.length ? <ServiceCards services={results} /> : <p className="discovery-empty">{services ? 'No matching services found.' : 'Services could not load. Please try again shortly.'}</p>}
    </div>
  </div>;
}
