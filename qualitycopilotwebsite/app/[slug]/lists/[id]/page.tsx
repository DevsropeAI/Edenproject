import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContractorCollectionHeader, ContractorMobileContact, contractorListMedia } from '@/components/contractor-collections';
import { ProjectMediaGrid } from '@/components/contractor-profile';
import { contractorProjectUrl, getContractor, mediaIdPattern, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';

type Props = {
  params: Promise<{ slug: string; id: string }>;
  searchParams: ContractorQuery;
};

async function findList({ slug, id }: Awaited<Props['params']>) {
  if (!mediaIdPattern.test(id)) return null;
  const contractor = await getContractor(slug);
  const category = contractor?.listCategories.find(item => item.id === id);
  return contractor && category ? { contractor, category } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const list = await findList(await params);
  return { title: list ? `${list.category.name} · ${list.contractor.businessName}` : 'List unavailable' };
}

export default async function ContractorListPage({ params, searchParams }: Props) {
  const [list, query] = await Promise.all([params.then(findList), searchParams]);
  if (!list) notFound();
  const { contractor, category } = list;
  await redirectContractorSlug((await params).slug, contractor.slug, `/lists/${category.id}`, searchParams);
  const { projects, items } = contractorListMedia(contractor, category);
  const index = typeof query.media === 'string' ? Number(query.media) - 1 : -1;
  const initialIndex = Number.isInteger(index) && index >= 0 && index < items.length ? index : null;

  return <div className="cp-mobile-page cp-collection">
    <ContractorCollectionHeader contractor={contractor} title={category.name}
      backHref={`/${contractor.slug}#list-${category.id}`} backLabel="Back to profile"/>
    <ProjectMediaGrid key={query.media?.toString() ?? 'gallery'} title={category.name} items={items} initialIndex={initialIndex}/>
    {!!projects.length && <nav className="cp-list-projects" aria-label="Projects in this list">
      <h2>Projects in this list</h2>
      {projects.map(project => <Link key={project.id} href={contractorProjectUrl(contractor.slug, project.id)}>{project.name}</Link>)}
    </nav>}
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
