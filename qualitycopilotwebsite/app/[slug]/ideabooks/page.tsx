import { notFound } from 'next/navigation';
import { ContractorCollectionHeader, ContractorMobileContact, contractorIdeabookCards } from '@/components/contractor-collections';
import { Cards } from '@/components/contractor-profile';
import { getContractor, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';

export default async function ContractorIdeabooks({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: ContractorQuery }) {
  const { slug } = await params;
  const contractor = await getContractor(slug);
  if (!contractor) notFound();
  await redirectContractorSlug(slug, contractor.slug, '/ideabooks', searchParams);
  return <div className="cp-mobile-page cp-collection">
    <ContractorCollectionHeader contractor={contractor} title="Ideabooks" backHref={`/${slug}#ideabooks`} backLabel="Back to profile"/>
    <Cards cards={contractorIdeabookCards(contractor)} columns={3} pageSize={12} emptyLabel="No ideabooks yet." noun="Ideabooks"/>
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
