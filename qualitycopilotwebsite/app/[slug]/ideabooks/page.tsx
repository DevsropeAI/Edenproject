import { notFound } from 'next/navigation';
import { ContractorCollectionHeader, ContractorMobileContact, contractorIdeabookCards } from '@/components/contractor-collections';
import { Cards } from '@/components/contractor-profile';
import { getContractor } from '@/lib/contractor-source';

export default async function ContractorIdeabooks({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const contractor = await getContractor(slug);
  if (!contractor) notFound();
  return <div className="cp-mobile-page cp-collection">
    <ContractorCollectionHeader contractor={contractor} title="Ideabooks" backHref={`/${slug}#ideabooks`} backLabel="Back to profile"/>
    <Cards cards={contractorIdeabookCards(contractor)} columns={3} pageSize={12} emptyLabel="No ideabooks yet." noun="Ideabooks"/>
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
