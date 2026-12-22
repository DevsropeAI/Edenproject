import { DiscoverySection, ProfessionalCards, SearchBox, ServiceCards } from '@/components/discovery';
import { IdeaGrid } from '@/components/idea-grid';
import { PageHead } from '@/components/shared';
import { getDirectory, getIdeas, getServices, matches, param } from '@/lib/discovery';

export const metadata = { title: 'Search' };
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [params, catalog, directory, ideas] = await Promise.all([searchParams, getServices(), getDirectory(), getIdeas()]);
  const query = param(params.q);
  const services = catalog ?? [];
  const titles = new Map(services.map(service => [service.id, service.title]));
  const relevantServices = services.filter(service => matches(query, service.title, service.description ?? '', service.categoryName ?? ''));
  const relevantPros = directory?.professionals.filter(pro => matches(query, pro.name, pro.category, ...pro.areas, ...pro.serviceIds.map(id => titles.get(id) ?? ''))) ?? [];
  const relevantIdeas = ideas.filter(idea => matches(query, idea.title, idea.professional?.name ?? '', ...idea.topics));
  const suffix = query ? `?q=${encodeURIComponent(query)}` : '';
  return <div className="discovery compact-discovery">
    <PageHead title={query ? `Results for “${query}”` : 'Search QualityCopilot'} description="Find services, project ideas and professionals." />
    <SearchBox query={query} />
    {relevantServices.length > 0 && <DiscoverySection title="Services" href={`/services${suffix}`} linkText="View services"><ServiceCards services={relevantServices.slice(0, 8)} /></DiscoverySection>}
    {relevantPros.length > 0 && <DiscoverySection title="Professionals" href={`/professionals${suffix}`} linkText="View professionals"><ProfessionalCards professionals={relevantPros.slice(0, 4)} ideas={ideas} services={services} /></DiscoverySection>}
    {relevantIdeas.length > 0 && <DiscoverySection title="Ideas" href={`/ideas${suffix}`} linkText="View ideas"><IdeaGrid ideas={relevantIdeas.slice(0, 12)} /></DiscoverySection>}
    {!relevantServices.length && !relevantPros.length && !relevantIdeas.length && <p className="discovery-empty">No results found. Try a service, a project type, or a business name.</p>}
    {(!catalog || !directory) && <p className="discovery-empty">Some search results are temporarily unavailable.</p>}
  </div>;
}
