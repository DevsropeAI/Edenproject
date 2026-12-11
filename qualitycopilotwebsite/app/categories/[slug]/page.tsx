import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCategories, getProjects } from '@/lib/project-source';
import { inCategory } from '@/lib/project-types';
import { ProjectListing, Search } from '@/components/projects';
import { CategoryCard, QuickCategories, SectionHead } from '@/components/shared';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: `${(await getCategories()).find(c => c.id === slug)?.name || 'Category'} Design Ideas` };
}
export default async function CategoryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string | string[] }> }) {
  const { slug } = await params;
  const categories = await getCategories();
  const category = categories.find(c => c.id === slug);
  if (!category) notFound();
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q : '';
  const projects = await getProjects();
  const parent = category.parent ? categories.find(c => c.id === category.parent) : undefined;
  const subcategories = categories.filter(c => c.parent === category.id);
  const count = projects.filter(p => inCategory(p, slug)).length;
  return <>
    <div className="category-hero">
      <img src={category.image} alt={category.name} />
      <div>
        <div className="crumb"><Link href="/">Home</Link> / <Link href="/categories">Categories</Link>{parent && <> / <Link href={`/categories/${parent.id}`}>{parent.name}</Link></>} / {category.name}</div>
        <h1>{category.name} Design Ideas</h1>
        <p>{count} project{count === 1 ? '' : 's'}{subcategories.length > 0 && ` · ${subcategories.length} subcategories`}</p>
      </div>
    </div>
    <Search query={query} category={slug} />
    <QuickCategories />
    {subcategories.length > 0 && <section className="section" style={{ marginTop: 28 }}>
      <SectionHead title={`Explore ${category.name}`} />
      <div className="category-grid">{subcategories.map(c => <CategoryCard key={c.id} c={c} />)}</div>
    </section>}
    <section className="section" style={{ marginTop: 28 }}>
      <SectionHead title={`${category.name} Projects`} />
      <ProjectListing projects={projects} key={`${slug}:${query}`} category={slug} query={query} />
    </section>
  </>;
}
