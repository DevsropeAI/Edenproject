import { notFound } from 'next/navigation';
import { data } from '@/lib/data';
import { getProjects } from '@/lib/project-source';
import { ProjectListing, Search } from '@/components/projects';
import { PageHead, QuickCategories } from '@/components/shared';

export function generateStaticParams() { return data.categories.map(c => ({ slug: c.id })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: `${data.categories.find(c => c.id === slug)?.name || 'Category'} Design Ideas` };
}
export default async function CategoryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string | string[] }> }) {
  const { slug } = await params;
  const category = data.categories.find(c => c.id === slug);
  if (!category) notFound();
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q : '';
  const projects = await getProjects();
  return <><PageHead title={`${category.name} Design Ideas`} description="Browse inspiration and project portfolios in this category." /><Search query={query} category={slug} /><QuickCategories /><section className="section" style={{ marginTop: 28 }}><ProjectListing projects={projects} key={`${slug}:${query}`} category={slug} query={query} /></section></>;
}
