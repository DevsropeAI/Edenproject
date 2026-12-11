import type { Metadata } from 'next';
import { ProjectListing, Search } from '@/components/projects';
import { PageHead, QuickCategories } from '@/components/shared';
import { data } from '@/lib/data';
import { getProjects } from '@/lib/project-source';

export const metadata: Metadata = { title: 'Explore Projects' };
export default async function Projects({ searchParams }: { searchParams: Promise<{ q?: string | string[]; category?: string | string[] }> }) {
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q : '';
  const category = typeof params.category === 'string' ? params.category : '';
  const selected = data.categories.find(c => c.id === category);
  const projects = await getProjects();
  return <><PageHead title={selected ? `${selected.name} Design Ideas` : 'Explore Projects'} description={selected ? 'Browse inspiration and project portfolios in this category.' : 'Discover beautiful spaces, designs and transformations.'} /><Search key={`${category}:${query}`} query={query} category={category} /><QuickCategories /><section className="section" style={{ marginTop: 28 }}><ProjectListing projects={projects} key={`${category}:${query}`} category={category} query={query} /></section></>;
}
