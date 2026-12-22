import { notFound } from 'next/navigation';
import { ContractorCollectionHeader, ContractorMobileContact, ideabookPhotos } from '@/components/contractor-collections';
import { ProjectMediaGrid } from '@/components/contractor-profile';
import { getContractor, mediaIdPattern, mediaUrl, redirectContractorSlug, type ContractorQuery } from '@/lib/contractor-source';

export default async function IdeabookPage({ params, searchParams }: { params: Promise<{ slug: string; bookId: string }>; searchParams: ContractorQuery }) {
  const { slug, bookId } = await params;
  if (!mediaIdPattern.test(bookId)) notFound();
  const contractor = await getContractor(slug);
  const book = contractor?.ideabooks.find(item => item.id === bookId);
  if (!contractor || !book) notFound();
  await redirectContractorSlug(slug, contractor.slug, `/ideabooks/${bookId}`, searchParams);
  return <div className="cp-mobile-page cp-collection">
    <ContractorCollectionHeader contractor={contractor} title={book.name} backHref={`/${slug}/ideabooks`} backLabel="Back to ideabooks"/>
    <ProjectMediaGrid title={book.name} items={ideabookPhotos(book).map(id => ({ src: mediaUrl(slug, id), kind: 'image' }))}/>
    <ContractorMobileContact contractor={contractor}/>
  </div>;
}
