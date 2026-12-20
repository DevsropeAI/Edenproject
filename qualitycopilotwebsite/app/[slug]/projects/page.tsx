import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContractorCollectionHeader, ContractorMobileContact, contractorProjectCards, contractorVideoCards } from '@/components/contractor-collections';
import { ProjectsAndVideos } from '@/components/contractor-profile';
import { getContractor } from '@/lib/contractor-source';

export default async function ContractorProjects({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const contractor = await getContractor(slug);
  if (!contractor) notFound();
  return <div className="cp-mobile-page cp-collection">
    <ContractorCollectionHeader contractor={contractor} title="Projects" backHref={`/${slug}#projects`} backLabel="Back to profile"/>
    <ProjectsAndVideos projects={contractorProjectCards(contractor)} videos={contractorVideoCards(contractor)} projectPageSize={contractor.projects.length}/>
    {!!contractor.ideabooks.length && <Link className="cp-collection-next" href={`/${slug}/ideabooks`}>Browse ideabooks →</Link>}
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
